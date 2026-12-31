import { getMessages, type Messages } from '../../i18n/messages';
import { TITLE_HEIGHT } from '../constants';
import { normalizeColor, readHtmlFontSize, readHtmlRuns } from '../htmlText';
import {
    DEFAULT_LINE_SPACING,
    DEFAULT_TEXT_COLOR,
    joinTextRuns,
    TEXT_ALIGNS,
    VERTICAL_ALIGNS,
    type StyledText,
} from '../richText';
import type { GridCell, Point, TextAlign, TextRun, TextStyle, VerticalAlign } from '../types';
import { numberAttribute } from './xml';

/** Header height of draw.io's default swimlane style, used when a style does not set `startSize`. */
const DEFAULT_START_SIZE = 23;
/** Text size of a shape whose style has no `fontSize`. */
export const DRAWIO_FONT_SIZE = 12;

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

/** What an import replaced or left out, which the import dialog lists in the editor's language. */
export type DrawioChange = keyof Messages['drawioChanges'];

/** Counts a change of the import. */
export type Report = (change: DrawioChange) => void;

/** Normalize both plain cells and cells wrapped by an object carrying custom properties. */
export function readCells(model: Element) {
    const cells = new Map<string, Cell>();
    const root = model.querySelector(':scope > root');

    if (!root)
        throw new Error(getMessages().drawio.noCells);

    for (const data of root.children) {
        const cell = data.tagName === 'mxCell' ? data : data.querySelector(':scope > mxCell');
        const id = data.getAttribute('id') ?? cell?.getAttribute('id');

        if (!cell || !id || cells.has(id))
            throw new Error(getMessages().drawio.invalidCellIds);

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
        throw new Error(getMessages().drawio.invalidRoot);

    return { cells, root: roots[0] };
}

/** Walk each layer in stacking order. Every cell must be reachable from the unique root. */
export function resolveCells(cells: Map<string, Cell>, root: Cell, origin: Point, report: Report) {
    const children = new Map<string, Cell[]>();

    for (const item of cells.values()) {
        if (item === root)
            continue;

        if (item.parent === null || !cells.has(item.parent))
            throw new Error(getMessages().drawio.noParent);

        const siblings = children.get(item.parent) ?? [];
        siblings.push(item);
        children.set(item.parent, siblings);
    }

    const vertices: { cell: Cell; position: Point; parentId: string | null }[] = [];
    const edges: { cell: Cell; position: Point; labels: Cell[] }[] = [];
    let count = 0;

    const visit = (parent: Cell, base: Point, hidden: boolean): void => {
        count++;

        for (const cell of children.get(parent.id) ?? []) {
            if (hidden || cell.cell.getAttribute('visible') === '0') {
                // A table hides the cells that a merged cell covers.
                if (!hidden && parent.style.shape !== 'tableRow')
                    report('hiddenLayers');

                visit(cell, base, true);
                continue;
            }

            if (cell.kind === 'edge') {
                const inside = children.get(cell.id) ?? [];
                const attached = inside.filter((child) => child.cell.getAttribute('visible') !== '0');
                const labels = attached.filter((child) => isEdgeLabel(child) && !children.has(child.id));

                if (attached.length < inside.length)
                    report('hiddenLayers');

                if (labels.length < attached.length)
                    report('lineShapes');

                edges.push({ cell, position: base, labels });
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
        throw new Error(getMessages().drawio.containmentCycle);

    return { vertices, edges };
}

/** Whether a cell inside an edge is a label of the edge, rather than a shape attached to it. */
function isEdgeLabel({ kind, style }: Cell): boolean {
    return kind === 'vertex' && (style.shape === undefined || ['edgeLabel', 'text'].includes(style.shape));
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

export type Label = StyledText & Pick<GridCell, 'align' | 'verticalAlign' | 'fontSize' | 'lineSpacing' | 'paddingX' | 'paddingY'>;

/** Padding of a cell that the editor noted as `x,y`, as draw.io has none. A side without one is empty. */
export function readPadding(data: Element, name: string): Pick<GridCell, 'paddingX' | 'paddingY'> {
    const [paddingX, paddingY] = (data.getAttribute(name) ?? '').split(',').map((text) => {
        const padding = text === '' ? NaN : Number(text);
        return Number.isFinite(padding) && padding >= 0 ? padding : undefined;
    });
    return {
        ...(paddingX === undefined ? {} : { paddingX }),
        ...(paddingY === undefined ? {} : { paddingY }),
    };
}

/**
 * Styled text and layout of a label. HTML is read from inert template content and never inserted into the editor.
 * `fontStyle` and `fontColor` give the styles of the whole label, and the tags of an HTML label change them. draw.io
 * centers a label without an alignment, and draws it at `fontSize`, which headings and inline sizes of an HTML label
 * change. Line spacing has no draw.io style, so an exported copy keeps it aside.
 */
export function readLabel({ label, style, data }: Cell, report: Report): Label {
    const flags = Number(style.fontStyle);
    const fontColor = style.fontColor === undefined || ['default', 'none'].includes(style.fontColor)
        ? null
        : normalizeColor(style.fontColor);
    const base: TextStyle = {
        bold: (flags & 1) !== 0,
        italic: (flags & 2) !== 0,
        underline: (flags & 4) !== 0,
        color: fontColor ?? DEFAULT_TEXT_COLOR,
    };
    const align = TEXT_ALIGNS.includes(style.align as TextAlign) ? style.align as TextAlign : 'center';
    const verticalAlign = VERTICAL_ALIGNS.includes(style.verticalAlign as VerticalAlign)
        ? style.verticalAlign as VerticalAlign
        : 'middle';
    const size = Number(style.fontSize);
    let fontSize = Number.isFinite(size) && size > 0 ? size : DRAWIO_FONT_SIZE;
    const spacing = Number(data.getAttribute('ttdLineSpacing'));
    const lineSpacing = Number.isFinite(spacing) && spacing > 0 ? spacing : DEFAULT_LINE_SPACING;
    let runs: TextRun[] = [{ text: label, ...base }];

    if (style.html === '1' && label) {
        const template = document.createElement('template');
        template.innerHTML = label;
        const content = template.content;

        const embedded = content.querySelectorAll('script,style,iframe,object,svg,img');

        if (embedded.length)
            report('embeddedObjects');

        for (const item of embedded)
            item.remove();

        runs = readHtmlRuns(content, base);
        const sizes = readHtmlFontSize(content, fontSize);

        if (sizes.sizeCount > 1)
            report('mixedFontSizes');

        fontSize = sizes.size;
    }

    return {
        ...joinTextRuns(runs, base), align, verticalAlign, fontSize, lineSpacing,
        ...readPadding(data, 'ttdPadding'),
    };
}
