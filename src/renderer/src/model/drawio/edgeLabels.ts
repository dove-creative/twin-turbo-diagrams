import { DEFAULT_LINE_COLOR, LABEL_FONT_SIZE } from '../constants';
import { crossesRect, getAlignedX, layOutLabel, type LabelLayout } from '../lineLabels';
import { TEXT_ALIGNS } from '../richText';
import type { DiagramLine, LabelPlace, LineLabel, Point, TextAlign } from '../types';
import { readLabel, type Cell, type Report } from './cells';
import { numberAttribute } from './xml';

// draw.io keeps one label on an edge and more in cells inside the edge. It places each by a position along the path,
// from -1 at the start to 1 at the end, a distance across the path and an offset.

/** Position along the path of each label of the editor. */
export const EDGE_LABEL_POSITIONS: Record<LabelPlace, number> = { start: -1, middle: 0, end: 1 };

/** Size that draw.io gives to labels of edges by itself. */
const DRAWIO_LABEL_FONT_SIZE = 11;

/** Point of a path at a position from -1 to 1, and the direction of the path there. */
function getPathPoint(path: Point[], position: number): { point: Point; direction: Point } {
    const lengths = path.slice(1).map((point, index) => Math.hypot(point.x - path[index].x, point.y - path[index].y));
    const total = lengths.reduce((sum, length) => sum + length, 0);
    let rest = total * (Math.min(1, Math.max(-1, position)) + 1) / 2;

    for (const [index, length] of lengths.entries()) {
        const isLast = index === lengths.length - 1;

        if (length > 0 && (rest <= length || isLast)) {
            const [from, to] = [path[index], path[index + 1]];
            const direction = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
            const distance = Math.min(rest, length);
            return {
                point: { x: from.x + direction.x * distance, y: from.y + direction.y * distance },
                direction,
            };
        }

        rest -= length;
    }

    return { point: path[0], direction: { x: 1, y: 0 } };
}

/** Offset of a label from its position on the path in draw.io, which places a label by the edge it is aligned to. */
export function getEdgeLabelOffset({ place, rect, align }: LabelLayout, path: Point[]): Point {
    const { point } = getPathPoint(path, EDGE_LABEL_POSITIONS[place]);
    return { x: getAlignedX(rect, align) - point.x, y: rect.y + rect.height / 2 - point.y };
}

/** Style of a label. `ttdPlaced` marks one that the user dragged, whose place an import keeps as it is. */
export function edgeLabelStyle(line: DiagramLine, { place, align }: LabelLayout): string {
    return `html=0;align=${align};verticalAlign=middle;fontSize=${LABEL_FONT_SIZE};fontColor=${line.color};`
        + (line.labels?.[place]?.offset === undefined ? '' : 'ttdPlaced=1;');
}

/**
 * Labels of a line from the label of its edge and the cells inside the edge. Each goes to the nearest place, and
 * labels that share a place are joined. draw.io draws a label over its line unless the user moves it, so a label that
 * its line runs through stands beside the line instead. Any other label keeps its place.
 */
export function readEdgeLabels(
    edge: Cell,
    cells: Cell[],
    line: DiagramLine,
    path: Point[],
    report: Report,
): DiagramLine['labels'] {
    const labels: NonNullable<DiagramLine['labels']> = {};

    for (const cell of edge.label === '' ? cells : [edge, ...cells]) {
        const { text, runs, bold, italic, underline, color, fontSize } = readLabel(cell, report);

        if (text.trim() === '')
            continue;

        const isPlainColor = color === DEFAULT_LINE_COLOR || color === line.color;
        const isPlainSize = cell.style.fontSize === undefined
            || fontSize === LABEL_FONT_SIZE || fontSize === DRAWIO_LABEL_FONT_SIZE;

        if (runs !== undefined || bold || italic || underline || !isPlainColor || !isPlainSize)
            report('lineLabelStyles');

        const position = numberAttribute(cell.geometry, 'x');
        const place = position <= -0.5 ? 'start' : position >= 0.5 ? 'end' : 'middle';
        const known = labels[place];

        labels[place] = known === undefined
            ? { text, ...readOffset(cell, line, path, place, text) }
            : { ...known, text: `${known.text}\n${text}` };
    }

    return Object.keys(labels).length === 0 ? undefined : labels;
}

function readOffset(
    { geometry, style }: Cell,
    line: DiagramLine,
    path: Point[],
    place: LabelPlace,
    text: string,
): Pick<LineLabel, 'offset'> {
    const own = layOutLabel(line, path, place, { text });
    const { point, direction } = getPathPoint(path, numberAttribute(geometry, 'x'));
    const across = numberAttribute(geometry, 'y');
    const shift = geometry?.querySelector(':scope > mxPoint[as="offset"]') ?? null;
    const align = TEXT_ALIGNS.includes(style.align as TextAlign) ? style.align as TextAlign : 'center';
    const { width, height } = own.rect;
    const x = point.x + direction.y * across + numberAttribute(shift, 'x');
    const y = point.y - direction.x * across + numberAttribute(shift, 'y');
    const rect = {
        x: align === 'left' ? x : align === 'right' ? x - width : x - width / 2,
        y: style.verticalAlign === 'top' ? y : style.verticalAlign === 'bottom' ? y - height : y - height / 2,
        width,
        height,
    };
    const offset = {
        x: Math.round((rect.x - own.rect.x) * 100) / 100,
        y: Math.round((rect.y - own.rect.y) * 100) / 100,
    };
    const isAtOwnPlace = Math.hypot(offset.x, offset.y) < 1;
    return isAtOwnPlace || (style.ttdPlaced !== '1' && crossesRect(path, rect)) ? {} : { offset };
}
