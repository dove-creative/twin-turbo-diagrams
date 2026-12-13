import { FONT_SIZE, TITLE_HEIGHT } from '../constants';
import { buildNodeMap } from '../diagram';
import { distanceToPolyline, getBottom, getRight } from '../geometry';
import { getManualRoute, getSideAnchor, routeLine } from '../routing';
import type { Diagram, DiagramLine, DiagramNode, LineEnd, LineMarker, LineSide, Point } from '../types';
import { getTitleShift, isTitledBox, readCells, readLabel, resolveCells, type Cell, type Report } from './cells';
import { restoreTtc } from './restoreTtc';
import { A4, numberAttribute } from './xml';

export interface DrawioImport {
    diagram: Diagram;
    changes: Map<string, number>;
}

export function importDrawio(model: Element, recoverTtc: boolean): DrawioImport {
    const changes = new Map<string, number>();
    const report: Report = (message) => changes.set(message, (changes.get(message) ?? 0) + 1);
    const { cells, root } = readCells(model);
    const data = root.data;
    const origin = { x: numberAttribute(data, 'ttdOriginX'), y: numberAttribute(data, 'ttdOriginY') };
    const { vertices, edges } = resolveCells(cells, root, origin, report);
    const layers = Array.from(cells.values()).filter((item) => item.kind === 'layer' && item.parent === root.id
        && item.cell.getAttribute('visible') !== '0');

    if (layers.length > 1)
        report('표시된 레이어를 한 캔버스에 합칩니다.');

    const rectangles = new Set<string>();
    const diagram: Diagram = {
        nodes: vertices.map(({ cell, position, parentId }) => readNode(cell, position, parentId, rectangles, report)),
        lines: [],
    };
    const width = numberAttribute(model, 'pageWidth', A4.width);
    const height = numberAttribute(model, 'pageHeight', A4.height);
    const scale = numberAttribute(model, 'pageScale', 1);
    const visible = model.getAttribute('page') !== '0';
    const hasPaper = ['page', 'pageWidth', 'pageHeight', 'pageScale'].some((key) => model.hasAttribute(key));
    const autoFit = width === numberAttribute(data, 'ttdFitWidth') && height === numberAttribute(data, 'ttdFitHeight')
        && scale === 1 && visible;

    if (width <= 0 || height <= 0 || scale <= 0)
        throw new Error('페이지 크기와 배율은 양수여야 합니다.');

    if (hasPaper && !autoFit)
        diagram.page = { width, height, scale, visible };

    const nodes = buildNodeMap(diagram);

    for (const node of nodes.values()) {
        if (node.link.startsWith('#') && !nodes.has(node.link.slice(1)))
            report('내부 링크의 대상이 없습니다.');
    }

    for (const { cell: item, position: base } of edges) {
        const parent = item.parent === null ? undefined : nodes.get(item.parent);

        if (item.data.getAttribute('ttdDivider') === '1' && parent?.type === 'titled-box') {
            const point = item.geometry?.querySelector('mxPoint[as="sourcePoint"]') ?? null;
            const offset = numberAttribute(point, 'x');

            if (offset > 0 && offset < parent.width)
                parent.dividerOffset = offset;
            else
                report('본문 밖의 세로 구분선을 생략합니다.');

            continue;
        }

        const endPoint = (key: 'source' | 'target'): LineEnd | null => {
            const id = item.cell.getAttribute(key);
            const point = item.geometry?.querySelector(`mxPoint[as="${key}Point"]`) ?? null;
            const node = id === null ? undefined : nodes.get(id);

            if (node) {
                const side = readSide(item.style, key === 'source' ? 'exit' : 'entry', node, report);
                return side ? { nodeId: node.id, x: 0, y: 0, side } : { nodeId: node.id, x: 0, y: 0 };
            }

            if (!point)
                return null;

            if (id)
                report('연결 대상이 없는 선 끝을 자유 끝점으로 변환합니다.');

            return { nodeId: null, ...readPoint(point, base) };
        };

        const start = endPoint('source');
        const end = endPoint('target');

        if (!start || !end || (start.nodeId !== null && start.nodeId === end.nodeId)) {
            report(!start || !end ? '끝점을 찾을 수 없는 선을 생략합니다.' : '자기 자신을 잇는 선을 생략합니다.');
            continue;
        }

        const { style } = item;
        const startMarker = marker(style.startArrow ?? 'none', style.startFill, report);
        const endMarker = marker(style.endArrow ?? 'classic', style.endFill, report);
        const size = Number(endMarker === 'none' ? style.startSize ?? style.endSize : style.endSize);
        const line: DiagramLine = {
            id: item.id, start, end, startMarker, endMarker, dashed: style.dashed === '1',
            markerSize: Number.isFinite(size) && size > 0 ? size * 10 : 100,
        };
        const points = Array.from(item.geometry?.querySelectorAll('Array[as="points"] > mxPoint') ?? []);
        const route = routeLine(line, nodes).slice(1, -1);
        const changedPath = points.length > 0 && (points.length !== route.length || points.some((point, i) => {
            const { x, y } = readPoint(point, base);
            return Math.abs(route[i].x - x) > 0.01 || Math.abs(route[i].y - y) > 0.01;
        }));

        const manualRoute = changedPath && style.curved !== '1'
            ? readManualRoute(style, line, nodes, points.map((point) => readPoint(point, base)))
            : null;

        if (manualRoute !== null)
            line.manualRoute = manualRoute;
        else if (style.curved === '1' || changedPath)
            report('곡선 또는 수동 경로를 편집기의 자동 경로로 변환합니다.');

        if (hasCustomStroke(style))
            report('선의 색상과 두께를 기본값으로 바꿉니다.');

        diagram.lines.push(line);
    }

    return { diagram: recoverTtc ? restoreTtc(diagram, rectangles, cells, report) : diagram, changes };
}

function readNode(
    item: Cell,
    position: Point,
    parentId: string | null,
    rectangles: Set<string>,
    report: Report,
): DiagramNode {
    const { id, geometry, data, style } = item;
    const shape = style.shape ?? (style.strokeColor === 'none' && style.fillColor === 'none' ? 'text' : 'rectangle');
    const type = shape === 'text' ? 'text' : isTitledBox(item) ? 'titled-box' : 'box';
    const shift = getTitleShift(item);

    if (type === 'box') {
        if (shape === 'rectangle' && !style.image)
            rectangles.add(id);
        else
            report('지원하지 않는 도형을 사각형으로 변환합니다.');
    }

    if (style.rounded === '1' || Number(style.rotation) || style.gradientColor || style.shadow === '1')
        report('둥근 모서리·회전·그라데이션·그림자 효과를 생략합니다.');

    if (hasCustomStroke(style) || (type !== 'text' && style.strokeColor === 'none'))
        report('테두리의 색상과 두께를 기본값으로 바꿉니다.');

    if ((style.fontSize && Number(style.fontSize) !== FONT_SIZE) || (style.align && style.align !== 'center')
        || (style.fontColor && !['default', '#111111', '#000000', 'none'].includes(style.fontColor))
        || (Number(style.fontStyle) & 2) !== 0)
        report('지원하지 않는 글자 크기·색·정렬·기울임을 기본 서식으로 바꿉니다.');

    if (shift > 0)
        report('낮은 제목 영역을 30px로 늘리고 내부 도형을 그만큼 내립니다.');
    else if (type === 'titled-box' && Number(style.startSize) !== TITLE_HEIGHT)
        report('제목 영역을 30px 높이로 맞춥니다.');

    const title = color(style.fillColor, type === 'text' || shape === 'group' ? 'none' : '#ffffff', report);
    const fill = type === 'titled-box' ? color(style.swimlaneFillColor, 'none', report) : title;
    const width = numberAttribute(geometry, 'width', 120);
    const height = numberAttribute(geometry, 'height', 40);
    let link = data.getAttribute('link') ?? data.getAttribute('ttdLink') ?? '';

    if (/^(javascript|data|vbscript):/i.test(link.trim())) {
        link = '';
        report('지원하지 않는 동작 또는 페이지 링크를 생략합니다.');
    }

    return {
        id, type, parentId, ...position,
        width: Math.max(1, width), height: Math.max(type === 'titled-box' ? TITLE_HEIGHT : 1, height + shift),
        ...readLabel(item, report),
        dashed: style.dashed === '1',
        dividerOffset: null,
        fill,
        titleFill: title,
        memo: data.getAttribute('ttdMemo') ?? data.getAttribute('tooltip') ?? '',
        link,
    };
}

function hasCustomStroke(style: Cell['style']): boolean {
    return (style.strokeWidth !== undefined && Number(style.strokeWidth) !== 1)
        || (style.strokeColor !== undefined && !['default', '#111111', '#000000', 'none'].includes(style.strokeColor));
}

/** draw.io fixes an end that has a connection point. A point on a side keeps the end on that side. */
function readSide(style: Cell['style'], prefix: 'exit' | 'entry', node: DiagramNode, report: Report) {
    const xText = style[`${prefix}X`];
    const yText = style[`${prefix}Y`];
    const x = Number(xText);
    const y = Number(yText);

    if (xText === undefined || yText === undefined || style[`${prefix}Perimeter`] === '0'
        || !Number.isFinite(x) || !Number.isFinite(y))
        return undefined;

    // Distance from each side and position along it, both relative to the box size.
    const sides: [LineSide, number, number][] = [
        ['top', y, x],
        ['right', 1 - x, y],
        ['bottom', 1 - y, x],
        ['left', x, y],
    ];
    const side = sides.find(([, distance, along]) => {
        return Math.abs(distance) < 0.000001 && along > 0.000001 && along < 0.999999;
    })?.[0];

    if (!side) {
        report('변 위에 있지 않은 연결점을 자동 연결로 바꿉니다.');
        return undefined;
    }

    const anchor = getSideAnchor(node, side);

    if (Math.abs(node.x + x * node.width - anchor.x) > 0.01 || Math.abs(node.y + y * node.height - anchor.y) > 0.01)
        report('변 위의 연결점을 변의 가운데로 옮깁니다.');

    return side;
}

/**
 * Waypoints that run only horizontally and vertically and leave each box head-on become a route the user shaped.
 * draw.io draws such a path through its waypoints with or without an orthogonal edge style.
 */
function readManualRoute(
    style: Cell['style'],
    line: DiagramLine,
    nodes: ReadonlyMap<string, DiagramNode>,
    waypoints: Point[],
): Point[] | null {
    const getTerminal = (end: LineEnd, prefix: 'exit' | 'entry', next: Point): Point | null => {
        const node = end.nodeId === null ? undefined : nodes.get(end.nodeId);

        if (!node)
            return { x: end.x, y: end.y };

        const x = Number(style[`${prefix}X`] ?? NaN);
        const y = Number(style[`${prefix}Y`] ?? NaN);

        if (Number.isFinite(x) && Number.isFinite(y))
            return { x: node.x + x * node.width, y: node.y + y * node.height };

        // A floating end meets the outline where a horizontal or vertical segment from the next point does.
        const isWithinX = next.x >= node.x && next.x <= getRight(node);
        const isWithinY = next.y >= node.y && next.y <= getBottom(node);

        if (isWithinX && !isWithinY)
            return { x: next.x, y: next.y > getBottom(node) ? getBottom(node) : node.y };

        if (isWithinY && !isWithinX)
            return { x: next.x > getRight(node) ? getRight(node) : node.x, y: next.y };

        return null;
    };

    const start = getTerminal(line.start, 'exit', waypoints[0]);
    const end = getTerminal(line.end, 'entry', waypoints[waypoints.length - 1]);

    if (start === null || end === null)
        return null;

    const path = [start, ...waypoints, end];
    const fitted = getManualRoute({ ...line, manualRoute: path }, nodes);
    const isSamePath = fitted !== null
        && path.every((point) => distanceToPolyline(point, fitted) < 0.01)
        && fitted.every((point) => path.some((other) => Math.hypot(other.x - point.x, other.y - point.y) < 0.01));
    return isSamePath ? fitted : null;
}

function readPoint(point: Element, base: Point): Point {
    return { x: base.x + numberAttribute(point, 'x'), y: base.y + numberAttribute(point, 'y') };
}

function color(value: string | undefined, fallback: string, report: Report): string {
    if (!value || value === 'default')
        return fallback;

    if (/^(none|#[0-9a-f]{6})$/i.test(value))
        return value.toLowerCase();

    report('지원하지 않는 배경색을 기본색으로 바꿉니다.');
    return fallback;
}

function marker(arrow: string, fill: string | undefined, report: Report): LineMarker {
    switch (arrow) {
        case 'none':
            return 'none';
        case 'open':
        case 'openThin':
            return 'arrow';
        case 'block':
        case 'blockThin':
        case 'classic':
        case 'classicThin':
            return fill === '0' ? 'hollow-triangle' : 'triangle';
        case 'diamond':
        case 'diamondThin':
            return fill === '0' ? 'hollow-diamond' : 'diamond';
        case 'oval':
            return fill === '0' ? 'hollow-circle' : 'circle';
        default:
            report('지원하지 않는 선 끝 모양을 열린 화살표로 바꿉니다.');
            return 'arrow';
    }
}
