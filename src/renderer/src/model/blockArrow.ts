import { getCenter, overlapsRect } from './geometry';
import type { ArrowShape, DiagramNode, LineSide, Point, Rect } from './types';

// Block arrows. An arrow lies in a frame, a rectangle as long and as broad as the arrow, which turns around its middle.
// The rectangle of the node is the one around the turned frame. At a right angle that rectangle is the frame itself,
// so the node keeps the length and the breadth only at other angles.

export const DEFAULT_ARROW_SHAFT = 60;
/** Least length of a head and thickness of a shaft, in percent of the breadth. */
export const MIN_ARROW_PART = 5;

/** Measures of an arrow in pixels. */
export interface ArrowFrame {
    center: Point;
    /** Degrees clockwise from an arrow that points right, from 0 up to 360. */
    rotation: number;
    /** Size of the frame along the arrow. */
    length: number;
    /** Size of the frame across the arrow, which is the breadth of its head. */
    breadth: number;
    /** Length of the head. */
    head: number;
    /** Thickness of the shaft. */
    shaft: number;
}

/** Sides of the screen in the order that a turning arrow meets them. */
const TURNED_SIDES: readonly LineSide[] = ['right', 'bottom', 'left', 'top'];

export function normalizeRotation(rotation: number): number {
    const turned = Math.round((rotation % 360 + 360) % 360 * 100) / 100;
    return turned === 360 ? 0 : turned;
}

export function getArrowRotation(node: DiagramNode): number {
    return node.arrow?.rotation ?? 0;
}

/** Whether a node is an arrow at an angle, whose frame differs from the rectangle of the node. */
export function isSlantedArrow(node: DiagramNode): boolean {
    return node.type === 'arrow' && getArrowRotation(node) % 90 !== 0;
}

/** Head of an arrow whose shape the user left alone. It takes at most half of the arrow. */
function getDefaultHead(length: number, breadth: number): number {
    return Math.min(length, breadth) / 2;
}

export function getArrowFrame(node: DiagramNode): ArrowFrame {
    const { arrow } = node;
    const rotation = getArrowRotation(node);
    const isUpright = rotation % 180 === 90;
    const isSlanted = isSlantedArrow(node);
    const length = (isSlanted ? arrow?.length : undefined) ?? (isUpright ? node.height : node.width);
    const breadth = (isSlanted ? arrow?.breadth : undefined) ?? (isUpright ? node.width : node.height);
    return {
        center: getCenter(node),
        rotation,
        length,
        breadth,
        head: arrow?.head === undefined
            ? getDefaultHead(length, breadth)
            : Math.min(length, breadth * arrow.head / 100),
        shaft: breadth * (arrow?.shaft ?? DEFAULT_ARROW_SHAFT) / 100,
    };
}

/** Turns an offset around the origin. Right angles stay exact. */
function turn({ x, y }: Point, rotation: number): Point {
    switch (normalizeRotation(rotation)) {
        case 0:
            return { x, y };
        case 90:
            return { x: 0 - y, y: x };
        case 180:
            return { x: 0 - x, y: 0 - y };
        case 270:
            return { x: y, y: 0 - x };
    }

    const cos = Math.cos(rotation * Math.PI / 180);
    const sin = Math.sin(rotation * Math.PI / 180);
    return { x: x * cos - y * sin, y: x * sin + y * cos };
}

/** Canvas point of an offset from the middle of an arrow, along it and across it. */
export function fromArrowOffset({ center, rotation }: ArrowFrame, offset: Point): Point {
    const { x, y } = turn(offset, rotation);
    return { x: center.x + x, y: center.y + y };
}

/** Offset of a canvas point from the middle of an arrow, along it as `x` and across it as `y`. */
export function toArrowOffset({ center, rotation }: ArrowFrame, point: Point): Point {
    return turn({ x: point.x - center.x, y: point.y - center.y }, -rotation);
}

/**
 * Size of the rectangle around a turned frame. At an angle it takes whole, even pixels, so that the rectangle and its
 * middle stay on whole pixels as an arrow turns.
 */
export function getTurnedSize(length: number, breadth: number, rotation: number): { width: number; height: number } {
    if (rotation % 90 === 0)
        return rotation % 180 === 0 ? { width: length, height: breadth } : { width: breadth, height: length };

    const cos = Math.abs(Math.cos(rotation * Math.PI / 180));
    const sin = Math.abs(Math.sin(rotation * Math.PI / 180));
    const toEven = (size: number): number => Math.ceil(size / 2 - 0.001) * 2;
    return { width: toEven(length * cos + breadth * sin), height: toEven(length * sin + breadth * cos) };
}

const toPercent = (value: number): number => Math.round(value * 100) / 100;

/** The node with changed measures of its arrow. Parts at their default size are not recorded. */
export function withArrowFrame(node: DiagramNode, change: Partial<ArrowFrame>): DiagramNode {
    const before = getArrowFrame(node);
    const { center, length, breadth } = { ...before, ...change };
    const rotation = normalizeRotation(change.rotation ?? before.rotation);
    const { width, height } = getTurnedSize(length, breadth, rotation);
    const arrow: ArrowShape = {};

    if (rotation !== 0)
        arrow.rotation = rotation;

    if (rotation % 90 !== 0)
        Object.assign(arrow, { length, breadth });

    // A part that did not change keeps its share of the breadth.
    const head = change.head === undefined ? node.arrow?.head : toPercent(change.head / breadth * 100);
    const shaft = change.shaft === undefined ? node.arrow?.shaft : toPercent(change.shaft / breadth * 100);

    if (head !== undefined && Math.abs(head - getDefaultHead(length, breadth) / breadth * 100) > 0.01)
        arrow.head = Math.max(MIN_ARROW_PART, head);

    if (shaft !== undefined && Math.abs(shaft - DEFAULT_ARROW_SHAFT) > 0.01)
        arrow.shaft = Math.min(100, Math.max(MIN_ARROW_PART, shaft));

    const { arrow: _, ...rest } = node;
    const isSlanted = rotation % 90 !== 0;
    const place = (value: number): number => isSlanted ? Math.round(value) : value;
    return {
        ...rest,
        x: place(center.x - width / 2),
        y: place(center.y - height / 2),
        width,
        height,
        ...(Object.keys(arrow).length === 0 ? {} : { arrow }),
    };
}

/** Gives an arrow its default head and shaft again. */
export function resetArrowShape(node: DiagramNode): DiagramNode {
    const { head: _, shaft: __, ...arrow } = node.arrow ?? {};
    const { arrow: ___, ...rest } = node;
    return Object.keys(arrow).length === 0 ? rest : { ...rest, arrow };
}

/** Offsets of the corners of an arrow, clockwise from the tail. */
function getCornerOffsets({ length, breadth, head, shaft }: ArrowFrame): Point[] {
    const neck = length / 2 - head;
    return [
        { x: -length / 2, y: -shaft / 2 },
        { x: neck, y: -shaft / 2 },
        { x: neck, y: -breadth / 2 },
        { x: length / 2, y: 0 },
        { x: neck, y: breadth / 2 },
        { x: neck, y: shaft / 2 },
        { x: -length / 2, y: shaft / 2 },
    ];
}

/** Points of the outline of an arrow from the node's top left. The middle of the stroke runs half a pixel inside. */
export function getArrowOutlinePoints(node: DiagramNode): Point[] {
    const frame = getArrowFrame(node);
    // A head as long as the arrow, or a shaft as thick as the head, leaves corners at one point.
    const corners = getCornerOffsets(frame).filter((corner, index, all) => {
        const next = all[(index + 1) % all.length];
        return Math.hypot(next.x - corner.x, next.y - corner.y) > 0.001;
    });
    // The corners go around clockwise, so the inside lies to the right of each edge.
    const normals = corners.map((corner, index) => {
        const next = corners[(index + 1) % corners.length];
        const length = Math.hypot(next.x - corner.x, next.y - corner.y);
        return { x: (corner.y - next.y) / length, y: (next.x - corner.x) / length };
    });

    return corners.map((corner, index) => {
        const before = normals[(index + corners.length - 1) % corners.length];
        const after = normals[index];
        const scale = 0.5 / Math.max(0.1, 1 + before.x * after.x + before.y * after.y);
        const point = fromArrowOffset(frame, {
            x: corner.x + (before.x + after.x) * scale,
            y: corner.y + (before.y + after.y) * scale,
        });
        return { x: point.x - node.x, y: point.y - node.y };
    });
}

/** Where a ray from the middle of an arrow toward a point first leaves its outline. */
export function getArrowExit(node: DiagramNode, toward: Point): Point {
    const frame = getArrowFrame(node);
    const ray = toArrowOffset(frame, toward);
    const corners = getCornerOffsets(frame);
    let nearest = Infinity;

    for (const [index, from] of corners.entries()) {
        const to = corners[(index + 1) % corners.length];
        const edge = { x: to.x - from.x, y: to.y - from.y };
        const determinant = ray.x * edge.y - ray.y * edge.x;

        if (Math.abs(determinant) < 1e-9)
            continue;

        const distance = (from.x * edge.y - from.y * edge.x) / determinant;
        const position = (from.x * ray.y - from.y * ray.x) / determinant;

        if (distance > 0 && position >= -1e-9 && position <= 1 + 1e-9)
            nearest = Math.min(nearest, distance);
    }

    return Number.isFinite(nearest)
        ? fromArrowOffset(frame, { x: ray.x * nearest, y: ray.y * nearest })
        : frame.center;
}

/** Distance from the middle of an arrow to its outline straight across it. */
function getMiddleReach({ length, breadth, head, shaft }: ArrowFrame): number {
    return head <= length / 2 ? shaft / 2 : breadth / 2 * (length / 2) / head;
}

/** Length of a segment inside a convex shape, given by the corners of the shape in clockwise order. */
function getLengthInside(from: Point, to: Point, corners: Point[]): number {
    const delta = { x: to.x - from.x, y: to.y - from.y };
    let start = 0;
    let end = 1;

    for (const [index, corner] of corners.entries()) {
        const next = corners[(index + 1) % corners.length];
        // Points to the right of every edge, as seen from one corner to the next, are inside.
        const normal = { x: corner.y - next.y, y: next.x - corner.x };
        const distance = (from.x - corner.x) * normal.x + (from.y - corner.y) * normal.y;
        const change = delta.x * normal.x + delta.y * normal.y;

        if (Math.abs(change) < 1e-9) {
            if (distance <= 0)
                return 0;
        } else if (change > 0) {
            start = Math.max(start, -distance / change);
        } else {
            end = Math.min(end, -distance / change);
        }
    }

    return Math.max(0, end - start) * Math.hypot(delta.x, delta.y);
}

/** Whether a route runs through the shaft or the head of an arrow, more than a line that starts on its outline does. */
export function crossesArrow(route: Point[], node: DiagramNode): boolean {
    const frame = getArrowFrame(node);
    const corners = getCornerOffsets(frame);
    const shaft = [corners[0], corners[1], corners[5], corners[6]];
    const head = [corners[2], corners[3], corners[4]];
    const points = route.map((point) => toArrowOffset(frame, point));
    return points.some((to, index) => index > 0
        && [shaft, head].some((part) => getLengthInside(points[index - 1], to, part) > 0.5));
}

/** Whether a point lies in the frame of an arrow at an angle. */
export function isInArrowFrame(node: DiagramNode, point: Point): boolean {
    const frame = getArrowFrame(node);
    const { x, y } = toArrowOffset(frame, point);
    return Math.abs(x) <= frame.length / 2 && Math.abs(y) <= frame.breadth / 2;
}

/** Whether a rectangle reaches into a node. The rectangle around an arrow at an angle has large empty corners. */
export function reachesNode(rect: Rect, node: DiagramNode): boolean {
    if (!overlapsRect(rect, node))
        return false;

    if (!isSlantedArrow(node))
        return true;

    // Two rectangles at an angle are apart when they are apart along the sides of either one.
    const frame = getArrowFrame(node);
    const corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => {
        return toArrowOffset(frame, { x: rect.x + rect.width * x, y: rect.y + rect.height * y });
    });
    const overlaps = (values: number[], size: number): boolean => {
        return Math.min(...values) < size / 2 && Math.max(...values) > -size / 2;
    };
    return overlaps(corners.map(({ x }) => x), frame.length) && overlaps(corners.map(({ y }) => y), frame.breadth);
}

/**
 * Where lines attach to an arrow at an angle, or `null` for any other node: its tip, its tail and the middles of its
 * two sides. Each takes the side of the screen that it faces most.
 */
export function getArrowAnchors(node: DiagramNode): Record<LineSide, Point> | null {
    if (!isSlantedArrow(node))
        return null;

    const frame = getArrowFrame(node);
    const reach = getMiddleReach(frame);
    const offsets = [
        { x: frame.length / 2, y: 0 }, { x: 0, y: reach }, { x: -frame.length / 2, y: 0 }, { x: 0, y: -reach },
    ];
    return Object.fromEntries(offsets.map((offset, index) => {
        return [turnSide('right', frame.rotation + index * 90), fromArrowOffset(frame, offset)];
    })) as Record<LineSide, Point>;
}

/**
 * Where the handle that starts a line stands off an arrow: past the frame, clear of the resize handles on it, straight
 * out from the point that the line attaches to.
 */
export function getArrowHandlePoint(node: DiagramNode, anchor: Point, distance: number): Point {
    const frame = getArrowFrame(node);
    const { x, y } = toArrowOffset(frame, anchor);
    return fromArrowOffset(frame, Math.abs(x) > Math.abs(y)
        ? { x: Math.sign(x) * (frame.length / 2 + distance), y: 0 }
        : { x: 0, y: Math.sign(y) * (frame.breadth / 2 + distance) });
}

/** Side that a side faces after a turn, or faces most when the turn is no right angle. */
export function turnSide(side: LineSide, rotation: number): LineSide {
    return TURNED_SIDES[(TURNED_SIDES.indexOf(side) + getQuarterTurns(rotation)) % 4];
}

/** The side of an arrow that points right that faces a side once the arrow turned. */
export function turnSideBack(side: LineSide, rotation: number): LineSide {
    return TURNED_SIDES[(TURNED_SIDES.indexOf(side) + 4 - getQuarterTurns(rotation)) % 4];
}

/** Nearest number of right angles in a turn. Halfway, the sides of the shaft face toward the tail, clear of the head. */
function getQuarterTurns(rotation: number): number {
    return Math.ceil(normalizeRotation(rotation) / 90 - 0.5) % 4;
}

const attachNodes = new WeakMap<DiagramNode, DiagramNode>();

/**
 * The node with the rectangle that lines attach to. The shaft of an arrow lies inside the sides of its node, so the
 * lines of an arrow at a right angle attach to a rectangle as thick as the shaft, whose sides have their middles on the
 * outline. Other nodes are their own. The same node always gives the same result, so that results can be compared.
 */
export function getAttachNode(node: DiagramNode): DiagramNode {
    if (node.type !== 'arrow' || isSlantedArrow(node))
        return node;

    const known = attachNodes.get(node);

    if (known !== undefined)
        return known;

    const frame = getArrowFrame(node);
    const { width, height } = getTurnedSize(frame.length, getMiddleReach(frame) * 2, frame.rotation);
    const rect: Rect = { x: frame.center.x - width / 2, y: frame.center.y - height / 2, width, height };
    const attachNode = { ...node, ...rect };
    attachNodes.set(node, attachNode);
    return attachNode;
}

// Editing with the pointer

/** Turns an arrow by dragging from one point to another around its middle, in whole degrees or steps of 15. */
export function rotateArrow(node: DiagramNode, from: Point, to: Point, inSteps: boolean): DiagramNode {
    const { center, rotation } = getArrowFrame(node);
    const getAngle = (point: Point): number => Math.atan2(point.y - center.y, point.x - center.x) * 180 / Math.PI;
    const turned = normalizeRotation(rotation + getAngle(to) - getAngle(from));
    const right = Math.round(turned / 90) * 90;

    // Near a right angle, the arrow stays at it.
    if (!inSteps && Math.abs(turned - right) <= 3)
        return withArrowFrame(node, { rotation: right });

    return withArrowFrame(node, { rotation: inSteps ? Math.round(turned / 15) * 15 : Math.round(turned) });
}

/** Where the handle that shapes an arrow lies: the corner where the shaft meets the head. */
export function getArrowShapePoint(node: DiagramNode): Point {
    const frame = getArrowFrame(node);
    return fromArrowOffset(frame, { x: frame.length / 2 - frame.head, y: -frame.shaft / 2 });
}

/** Moves the corner where the shaft meets the head to a point, which sets the length of one and the other's thickness. */
export function reshapeArrow(node: DiagramNode, point: Point): DiagramNode {
    const frame = getArrowFrame(node);
    const { x, y } = toArrowOffset(frame, point);
    const least = frame.breadth * MIN_ARROW_PART / 100;
    return withArrowFrame(node, {
        head: Math.min(frame.length, Math.max(least, Math.round(frame.length / 2 - x))),
        shaft: Math.min(frame.breadth, Math.max(least, Math.round(-y * 2))),
    });
}

/**
 * Resizes an arrow at an angle by a handle of its frame, named by the sides that it moves on an arrow that points
 * right. The length and the breadth change in steps of the grid, and the opposite side stays unless `symmetric`.
 */
export function resizeSlantedArrow(
    node: DiagramNode,
    handle: string,
    point: Point,
    symmetric: boolean,
    step: number,
): DiagramNode {
    const frame = getArrowFrame(node);
    const offset = toArrowOffset(frame, point);
    const resize = (size: number, value: number, start: string, end: string): { size: number; shift: number } => {
        const direction = handle.includes(end) ? 1 : handle.includes(start) ? -1 : 0;

        if (direction === 0)
            return { size, shift: 0 };

        const reached = symmetric ? value * direction * 2 : value * direction + size / 2;
        const next = Math.max(step * 2, Math.round(reached / step) * step);
        return { size: next, shift: symmetric ? 0 : direction * (next - size) / 2 };
    };
    const along = resize(frame.length, offset.x, 'w', 'e');
    const across = resize(frame.breadth, offset.y, 'n', 's');
    return withArrowFrame(node, {
        length: along.size,
        breadth: across.size,
        center: fromArrowOffset(frame, { x: along.shift, y: across.shift }),
    });
}
