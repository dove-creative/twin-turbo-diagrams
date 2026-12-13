import { TITLE_HEIGHT } from '../constants';
import type { Point } from '../types';
import { numberAttribute } from './xml';

/** Header height of draw.io's default swimlane style, used when a style does not set `startSize`. */
const DEFAULT_START_SIZE = 23;

export interface Cell {
    id: string;
    parent: string | null;
    kind: 'vertex' | 'edge' | 'layer' | 'root';
    cell: Element;
    data: Element;
    geometry: Element | null;
    style: Record<string, string>;
    label: string;
}

export type Report = (message: string) => void;

/** Normalize both plain cells and cells wrapped by an object carrying custom properties. */
export function readCells(model: Element) {
    const cells = new Map<string, Cell>();
    const root = model.querySelector(':scope > root');

    if (!root)
        throw new Error('페이지의 셀 목록을 찾을 수 없습니다.');

    for (const data of root.children) {
        const cell = data.tagName === 'mxCell' ? data : data.querySelector(':scope > mxCell');
        const id = data.getAttribute('id') ?? cell?.getAttribute('id');

        if (!cell || !id || cells.has(id))
            throw new Error('도형 ID가 없거나 중복됩니다.');

        const parent = cell.getAttribute('parent');
        const kind = cell.getAttribute('vertex') === '1' ? 'vertex'
            : cell.getAttribute('edge') === '1' ? 'edge' : parent === null ? 'root' : 'layer';
        const entries = (cell.getAttribute('style') ?? '').split(';').filter(Boolean);
        const style = Object.fromEntries(entries.map((entry) => {
            const index = entry.indexOf('=');
            return index < 0 ? ['shape', entry] : [entry.slice(0, index), entry.slice(index + 1)];
        }));
        cells.set(id, {
            id, parent, kind, cell, data, style,
            geometry: cell.querySelector(':scope > mxGeometry'),
            label: data.getAttribute('label') ?? cell.getAttribute('value') ?? '',
        });
    }

    const roots = Array.from(cells.values()).filter((cell) => cell.kind === 'root');

    if (roots.length !== 1)
        throw new Error('페이지의 루트 셀이 올바르지 않습니다.');

    return { cells, root: roots[0] };
}

/** Walk each layer in stacking order. Every cell must be reachable from the unique root. */
export function resolveCells(cells: Map<string, Cell>, root: Cell, origin: Point, report: Report) {
    const children = new Map<string, Cell[]>();

    for (const item of cells.values()) {
        if (item === root)
            continue;

        if (item.parent === null || !cells.has(item.parent))
            throw new Error('도형의 부모 셀을 찾을 수 없습니다.');

        const siblings = children.get(item.parent) ?? [];
        siblings.push(item);
        children.set(item.parent, siblings);
    }

    const vertices: { cell: Cell; position: Point; parentId: string | null }[] = [];
    const edges: { cell: Cell; position: Point }[] = [];
    let count = 0;

    const visit = (parent: Cell, base: Point, hidden: boolean): void => {
        count++;

        for (const cell of children.get(parent.id) ?? []) {
            if (hidden || cell.cell.getAttribute('visible') === '0') {
                // A table hides the cells that a merged cell covers.
                if (!hidden && parent.style.shape !== 'tableRow')
                    report('숨겨진 레이어 또는 도형과 그 내용을 생략합니다.');

                visit(cell, base, true);
                continue;
            }

            if (cell.kind === 'edge') {
                if (cell.label || children.has(cell.id))
                    report('선에 붙은 글자나 하위 도형을 생략합니다.');

                edges.push({ cell, position: base });
                visit(cell, base, true);
                continue;
            }

            let position = base;

            if (cell.kind === 'vertex') {
                const { geometry } = cell;
                let x = numberAttribute(geometry, 'x');
                let y = numberAttribute(geometry, 'y');

                if (geometry?.getAttribute('relative') === '1' && parent.geometry) {
                    const offset = geometry.querySelector('mxPoint[as="offset"]');
                    x = x * numberAttribute(parent.geometry, 'width') + numberAttribute(offset, 'x');
                    y = y * numberAttribute(parent.geometry, 'height') + numberAttribute(offset, 'y');
                }

                position = { x: base.x + x, y: base.y + y };
                vertices.push({ cell, position, parentId: parent.kind === 'vertex' ? parent.id : null });
            }

            visit(cell, { x: position.x, y: position.y + getTitleShift(cell) }, false);
        }
    };

    visit(root, origin, false);

    if (count !== cells.size)
        throw new Error('상자의 포함관계가 순환합니다.');

    return { vertices, edges };
}

export function isTitledBox({ style }: Cell): boolean {
    return style.shape === 'swimlane' && style.horizontal !== '0';
}

/**
 * A header lower than the editor's title row would cover the first child, so the content moves down by the
 * difference. A higher header leaves the content in place.
 */
export function getTitleShift(cell: Cell): number {
    if (cell.kind !== 'vertex' || !isTitledBox(cell))
        return 0;

    return Math.max(0, TITLE_HEIGHT - getStartSize(cell));
}

/** Header height of a swimlane. */
export function getStartSize({ style }: Cell): number {
    const size = Number(style.startSize ?? DEFAULT_START_SIZE);
    return Number.isFinite(size) ? Math.max(0, size) : DEFAULT_START_SIZE;
}

/** Read text from inert template content. Never insert the source HTML into the editor. */
export function readLabel({ label, style }: Cell, report: Report) {
    const flags = Number(style.fontStyle);
    let bold = (flags & 1) !== 0;
    let underline = (flags & 4) !== 0;
    let text = label;

    if (style.html === '1' && label) {
        const template = document.createElement('template');
        template.innerHTML = label;
        const content = template.content;

        const embedded = content.querySelectorAll('script,style,iframe,object,svg,img');

        if (embedded.length)
            report('글자에 포함된 이미지나 HTML 개체를 생략합니다.');

        for (const item of embedded)
            item.remove();

        const runs: { bold: boolean; underline: boolean }[] = [];
        const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);

        while (walker.nextNode()) {
            if (!walker.currentNode.textContent?.trim())
                continue;

            let weight: boolean | undefined;
            let underlined = underline;

            for (let parent = walker.currentNode.parentElement; parent; parent = parent.parentElement) {
                const fontWeight = parent.style.fontWeight;

                if (fontWeight)
                    weight ??= fontWeight === 'bold' || Number(fontWeight) >= 600;

                if (parent.matches('b,strong'))
                    weight ??= true;

                underlined ||= parent.tagName === 'U' || parent.style.textDecoration.includes('underline');
            }

            runs.push({ bold: weight ?? bold, underline: underlined });
        }

        if (runs.length) {
            bold = runs.every((run) => run.bold);
            underline = runs.every((run) => run.underline);

            if (runs.some((run) => run.bold !== bold || run.underline !== underline))
                report('일부 글자에만 적용된 서식을 생략합니다.');
        }

        for (const br of content.querySelectorAll('br'))
            br.replaceWith('\n');

        for (const block of content.querySelectorAll('div,p,li')) {
            if (block.previousSibling && !block.previousSibling.textContent?.endsWith('\n'))
                block.before('\n');
        }

        text = content.textContent.replaceAll('\u00a0', ' ');
    }

    return { text, bold, underline };
}
