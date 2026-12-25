import { DEFAULT_MARKER_SIZE, LABEL_FONT_SIZE, LABEL_PLACES, MARKER_DIMENSIONS } from './constants';
import { getBottom, getCenter, getRight, overlapsRect } from './geometry';
import { getFontMetrics, measurePlainText } from './textMeasure';
import type { DiagramLine, LabelPlace, LineLabel, LineMarker, Point, Rect, TextAlign } from './types';

// Labels of a line, and the icon that tells of its memo. A label finds its own place beside the line, so it follows the
// line wherever the boxes go, and it keeps its distance from that place once the user drags it away.

/** Space between a label and its line. */
const LABEL_GAP = 4;
/** Space between the marker at the end of a line and the label beside it. */
const MARKER_GAP = 2;
const MEMO_ICON_SIZE = 10;
/** Space between a label and the icon of the memo at its right. */
const MEMO_ICON_GAP = 3;

/** One line of a label's text, at the point that its alignment and its baseline start from. */
export interface LabelTextLine {
    text: string;
    x: number;
    y: number;
}

export interface LabelLayout {
    place: LabelPlace;
    rect: Rect;
    /** A label to the right of its line starts at the line, and one to the left ends there. */
    align: TextAlign;
    lines: LabelTextLine[];
}

/** Where a label goes: a point on the line, and the unit vectors that lead away from the line and along it. */
interface LabelSpot {
    point: Point;
    normal: Point;
    /** Direction from an end into the line, for a label that starts at the end. */
    inward: Point | null;
    /** Space between the line and the label. */
    gap: number;
}

export function hasLabelText(label: LineLabel | undefined): label is LineLabel {
    return label !== undefined && label.text.trim() !== '';
}

/** Labels of a line with one of them replaced, or removed with `null`, as a change of the line. */
export function withLineLabel(
    line: DiagramLine,
    place: LabelPlace,
    label: LineLabel | null,
): Pick<DiagramLine, 'labels'> {
    const { [place]: _, ...others } = line.labels ?? {};
    const labels = label === null ? others : { ...others, [place]: label };
    return { labels: Object.keys(labels).length === 0 ? undefined : labels };
}

/** Labels of a line at the places that they find by themselves. */
export function withoutLabelOffsets(line: DiagramLine): Pick<DiagramLine, 'labels'> {
    return LABEL_PLACES.reduce<Pick<DiagramLine, 'labels'>>((result, place) => {
        const label = line.labels?.[place];
        return label === undefined ? result : withLineLabel({ ...line, ...result }, place, { text: label.text });
    }, { labels: line.labels });
}

/** Lays out every label of a line that has text. */
export function layOutLabels(line: DiagramLine, route: Point[]): LabelLayout[] {
    return LABEL_PLACES.flatMap((place) => {
        const label = line.labels?.[place];
        return hasLabelText(label) && route.length > 0 ? [layOutLabel(line, route, place, label)] : [];
    });
}

/** Lays out one label of a line, which may be a text that the user is still typing. */
export function layOutLabel(line: DiagramLine, route: Point[], place: LabelPlace, label: LineLabel): LabelLayout {
    const { width, height, lineHeight } = measurePlainText(label.text, LABEL_FONT_SIZE);
    // How far the label reaches from its center in a direction.
    const getReach = ({ x, y }: Point): number => (Math.abs(x) * width + Math.abs(y) * height) / 2;
    const { point, normal, inward, gap } = place === 'middle'
        ? getMiddleSpot(line, route, getReach)
        : getEndSpot(line, route, place);
    const away = getReach(normal) + gap;
    const along = inward === null ? 0 : getReach(inward) + LABEL_GAP;
    const offset = label.offset ?? { x: 0, y: 0 };
    const rect = {
        x: point.x + normal.x * away + (inward?.x ?? 0) * along + offset.x - width / 2,
        y: point.y + normal.y * away + (inward?.y ?? 0) * along + offset.y - height / 2,
        width,
        height,
    };
    const align = Math.abs(normal.x) < 0.5 ? 'center' : normal.x > 0 ? 'left' : 'right';
    const metrics = getFontMetrics(LABEL_FONT_SIZE);
    const x = getAlignedX(rect, align);

    return {
        place,
        rect,
        align,
        lines: label.text.split('\n').map((text, index) => ({
            text,
            x,
            y: rect.y + index * lineHeight + (lineHeight - metrics.height) / 2 + metrics.ascent,
        })),
    };
}

/**
 * Place of the icon that tells of a line's memo. It stands where a middle label would, or on the other side of the line
 * when a label is there. When neither side is free, it stands at the right of the middle label.
 */
export function layOutMemoIcon(line: DiagramLine, route: Point[]): Rect {
    const getReach = ({ x, y }: Point): number => (Math.abs(x) + Math.abs(y)) * MEMO_ICON_SIZE / 2;
    const { point, normal, gap } = getMiddleSpot(line, route, getReach);
    const labels = layOutLabels(line, route);
    const sides = [normal, { x: -normal.x, y: -normal.y }].map((side): Rect => {
        const away = getReach(side) + gap;
        return {
            x: point.x + side.x * away - MEMO_ICON_SIZE / 2,
            y: point.y + side.y * away - MEMO_ICON_SIZE / 2,
            width: MEMO_ICON_SIZE,
            height: MEMO_ICON_SIZE,
        };
    });
    const free = sides.find((side) => {
        return !crossesRect(route, side) && !labels.some(({ rect }) => overlapsRect(rect, side));
    });
    const middle = labels.find(({ place }) => place === 'middle');

    if (free !== undefined || middle === undefined)
        return free ?? sides[0];

    return {
        ...sides[0],
        x: getRight(middle.rect) + MEMO_ICON_GAP,
        y: getCenter(middle.rect).y - MEMO_ICON_SIZE / 2,
    };
}

/** The x in a rectangle that aligned text starts from. */
export function getAlignedX(rect: Rect, align: TextAlign): number {
    return align === 'left' ? rect.x : align === 'right' ? getRight(rect) : getCenter(rect).x;
}

/** Whether a line runs through a rectangle. */
export function crossesRect(route: Point[], rect: Rect): boolean {
    return route.some((to, index) => {
        if (index === 0)
            return false;

        // Cuts the segment at each side of the rectangle in turn, until nothing of it is left.
        const from = route[index - 1];
        let start = 0;
        let end = 1;

        for (const [origin, delta, low, high] of [
            [from.x, to.x - from.x, rect.x, getRight(rect)],
            [from.y, to.y - from.y, rect.y, getBottom(rect)],
        ]) {
            if (delta === 0) {
                if (origin <= low || origin >= high)
                    return false;

                continue;
            }

            const cuts = [(low - origin) / delta, (high - origin) / delta];
            start = Math.max(start, Math.min(...cuts));
            end = Math.min(end, Math.max(...cuts));
        }

        return start < end;
    });
}

/**
 * The middle label stands at the middle of the longest segment, above it or to its right. The label of a line from a
 * box to itself stands on the side away from the box, which the line runs close to. A label so long that it reaches a
 * marker at the end of the segment stands clear of the marker.
 */
function getMiddleSpot(line: DiagramLine, route: Point[], getReach: (direction: Point) => number): LabelSpot {
    let from = route[0];
    let to = route[0];

    for (let index = 1; index < route.length; index++) {
        if (getDistance(route[index - 1], route[index]) > getDistance(from, to) + 0.01)
            [from, to] = [route[index - 1], route[index]];
    }

    const point = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    const direction = getDirection(from, to);
    const normal = getUpperNormal(direction);
    const freeLength = getDistance(from, to) / 2 - getReach(direction);
    const gaps = [
        from === route[0] ? getMarkerSpace(line.startMarker, line.markerSize) : null,
        to === route[route.length - 1] ? getMarkerSpace(line.endMarker, line.markerSize) : null,
    ].map((space) => space === null || space.length <= freeLength ? 0 : space.gap);
    const isLoop = line.start.nodeId !== null && line.start.nodeId === line.end.nodeId;
    const first = route[0];
    const last = route[route.length - 1];
    const outward = { x: point.x - (first.x + last.x) / 2, y: point.y - (first.y + last.y) / 2 };
    const facesBox = isLoop && normal.x * outward.x + normal.y * outward.y < 0;

    return {
        point,
        normal: facesBox ? { x: -normal.x, y: -normal.y } : normal,
        inward: null,
        gap: Math.max(LABEL_GAP, ...gaps),
    };
}

/** A label at an end stands right beside the end, clear of its marker. */
function getEndSpot(line: DiagramLine, route: Point[], place: 'start' | 'end'): LabelSpot {
    const points = place === 'start' ? route : [...route].reverse();
    const [point] = points;
    const inward = getDirection(point, points.find((other) => getDistance(point, other) > 0.01) ?? point);
    const space = getMarkerSpace(place === 'start' ? line.startMarker : line.endMarker, line.markerSize);
    return { point, normal: getUpperNormal(inward), inward, gap: Math.max(LABEL_GAP, space?.gap ?? 0) };
}

/** Length that a marker takes up along its line, and the space between the line and a label beside the marker. */
function getMarkerSpace(marker: LineMarker, size: number): { length: number; gap: number } | null {
    if (marker === 'none')
        return null;

    const { length, halfWidth } = MARKER_DIMENSIONS[marker];
    const scale = size / DEFAULT_MARKER_SIZE;
    return { length: length * scale, gap: halfWidth * scale + MARKER_GAP };
}

function getDistance(from: Point, to: Point): number {
    return Math.hypot(to.x - from.x, to.y - from.y);
}

/** Unit vector from a point to another. Points in the same place count as lying on a horizontal line. */
function getDirection(from: Point, to: Point): Point {
    const length = getDistance(from, to);
    return length === 0 ? { x: 1, y: 0 } : { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
}

/** The normal of a direction that leads up, or to the right of a vertical one. */
function getUpperNormal({ x, y }: Point): Point {
    const isUpper = Math.abs(x) < 0.001 ? y > 0 : x > 0;
    return isUpper ? { x: y, y: -x } : { x: -y, y: x };
}
