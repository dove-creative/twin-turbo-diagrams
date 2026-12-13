import { GRID_SIZE, LINE_SIDES, TITLE_HEIGHT } from './constants';
import { containsPoint, containsRect, getBottom, getCenter, getRight } from './geometry';
import type { DiagramLine, DiagramNode, LineEnd, LineSide, Point, Rect } from './types';

// Orthogonal routes for lines. Routes are derived data: they are recomputed whenever nodes move.

/** Distance a detour keeps from the boxes it goes around. */
const DETOUR_MARGIN = 20;
/** Extra length that one bend is worth when routes are compared. */
const BEND_COST = 100;
/** Length of the short segment that keeps a moved end segment leaving its side head-on. */
const STUB_LENGTH = 20;
const EPSILON = 0.001;

type Axis = 'x' | 'y';

export const SIDE_DIRECTIONS: Record<LineSide, Point> = {
    top: { x: 0, y: -1 },
    right: { x: 1, y: 0 },
    bottom: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
};

interface Terminal {
    node: DiagramNode | undefined;
    side: LineSide | undefined;
    point: Point;
}

interface Port {
    point: Point;
    /** Outward direction of the side, or `null` for a free end. */
    direction: Point | null;
}

export function routeLine(line: DiagramLine, nodeMap: ReadonlyMap<string, DiagramNode>): Point[] {
    const manualRoute = getManualRoute(line, nodeMap);

    if (manualRoute !== null)
        return manualRoute;

    const startNode = line.start.nodeId === null ? undefined : nodeMap.get(line.start.nodeId);
    const endNode = line.end.nodeId === null ? undefined : nodeMap.get(line.end.nodeId);
    const startPoint = { x: line.start.x, y: line.start.y };
    const endPoint = { x: line.end.x, y: line.end.y };
    const hasFixedSide = (startNode && line.start.side) || (endNode && line.end.side);

    if (hasFixedSide && startNode !== endNode) {
        return routeFromSides(
            { node: startNode, side: line.start.side, point: startPoint },
            { node: endNode, side: line.end.side, point: endPoint },
        );
    }

    if (startNode && endNode)
        return routeBetweenNodes(startNode, endNode);

    if (startNode)
        return routeNodeToPoint(startNode, endPoint);

    if (endNode)
        return routeNodeToPoint(endNode, startPoint).reverse();

    return [startPoint, endPoint];
}

/** Vertical range used for side connections. A titled box connects at its title row. */
function getSideBand(node: DiagramNode): [number, number] {
    if (node.type === 'titled-box')
        return [node.y, node.y + Math.min(TITLE_HEIGHT, node.height)];

    return [node.y, getBottom(node)];
}

function getSideAnchorY(node: DiagramNode): number {
    const [top, bottom] = getSideBand(node);
    return (top + bottom) / 2;
}

/** Middle of a side, where a line end on that side attaches. A titled box connects its sides at the title row. */
export function getSideAnchor(node: DiagramNode, side: LineSide): Point {
    switch (side) {
        case 'top':
            return { x: getCenter(node).x, y: node.y };
        case 'right':
            return { x: getRight(node), y: getSideAnchorY(node) };
        case 'bottom':
            return { x: getCenter(node).x, y: getBottom(node) };
        case 'left':
            return { x: node.x, y: getSideAnchorY(node) };
    }
}

// Routes shaped by the user

/** Route that the user shaped, fitted to the current boxes, or `null` when the line has none or it no longer fits. */
export function getManualRoute(line: DiagramLine, nodeMap: ReadonlyMap<string, DiagramNode>): Point[] | null {
    const start = getTerminal(line.start, nodeMap);
    const end = getTerminal(line.end, nodeMap);

    if (!line.manualRoute || (start.node && start.node === end.node))
        return null;

    return fitManualRoute(line.manualRoute, start, end);
}

/**
 * Moves one segment of a route across its length to `value` and returns the route to keep. A segment next to an end
 * segment keeps one grid step from the box. An end segment moved away from a fixed side gets a short stub, so the
 * route still leaves the side head-on, while an automatic end slides along its side and a free end moves along.
 */
export function moveSegment(
    route: Point[],
    index: number,
    value: number,
    line: DiagramLine,
    nodeMap: ReadonlyMap<string, DiagramNode>,
): Point[] {
    const last = route.length - 1;
    const from = route[index];
    const to = route[index + 1];

    if (from === undefined || to === undefined)
        return route;

    const across: Axis = isVertical(from, to) ? 'x' : 'y';
    const along: Axis = across === 'x' ? 'y' : 'x';
    const length = Math.abs(to[along] - from[along]);

    if (length < EPSILON)
        return route;

    const start = getTerminal(line.start, nodeMap);
    const end = getTerminal(line.end, nodeMap);
    let low = -Infinity;
    let high = Infinity;

    // The end segment next to the moved one must keep leaving its box.
    const keepAway = (endPoint: Point, next: Point): void => {
        const direction = Math.sign(next[across] - endPoint[across]);

        if (direction > 0)
            low = Math.max(low, endPoint[across] + GRID_SIZE);
        else if (direction < 0)
            high = Math.min(high, endPoint[across] - GRID_SIZE);
    };

    if (index === 1 && start.node)
        keepAway(route[0], route[1]);

    if (index + 1 === last - 1 && end.node)
        keepAway(route[last], route[last - 1]);

    const target = low > high ? (low + high) / 2 : Math.min(high, Math.max(low, value));
    const moved = (point: Point): Point => ({ ...point, [across]: target });
    const toward = (point: Point, other: Point): Point => ({
        ...point,
        [along]: point[along] + Math.sign(other[along] - point[along]) * Math.min(STUB_LENGTH, length / 2),
    });
    const startStub = toward(from, to);
    const endStub = toward(to, from);
    const head = index > 0 || slides(start, across, target) ? [moved(from)] : [from, startStub, moved(startStub)];
    const tail = index + 1 < last || slides(end, across, target) ? [moved(to)] : [moved(endStub), endStub, to];

    return simplifyPath([...route.slice(0, index), ...head, ...tail, ...route.slice(index + 2)]);
}

function getTerminal(end: LineEnd, nodeMap: ReadonlyMap<string, DiagramNode>): Terminal {
    return {
        node: end.nodeId === null ? undefined : nodeMap.get(end.nodeId),
        side: end.side,
        point: { x: end.x, y: end.y },
    };
}

/** Range of a node's outline that an automatic end segment running across `axis` may attach to. */
function getAttachRange(node: DiagramNode, axis: Axis): [number, number] {
    return axis === 'x' ? [node.x, getRight(node)] : getSideBand(node);
}

/** Whether an end segment can move to `value` and keep its end on the box, or keep it as a free end. */
function slides({ node, side }: Terminal, axis: Axis, value: number): boolean {
    if (!node)
        return true;

    const [min, max] = getAttachRange(node, axis);
    return !side && value >= min - EPSILON && value <= max + EPSILON;
}

/**
 * Fits a route the user shaped to the current boxes. The middle segments keep their place, and each end segment runs
 * from its end to the next bend: a fixed side keeps its anchor, an automatic end slides along its side, and a free end
 * stays at its point. A route that would leave a box backwards no longer fits.
 */
function fitManualRoute(route: Point[], start: Terminal, end: Terminal): Point[] | null {
    const path = simplifyPath(route.map((point) => ({ ...point })));
    const last = path.length - 1;

    if (last < 1 || !isOrthogonal(path))
        return null;

    // Each end segment keeps one coordinate across its length.
    const startAcross: Axis = isVertical(path[0], path[1]) ? 'x' : 'y';
    const endAcross: Axis = isVertical(path[last - 1], path[last]) ? 'x' : 'y';
    const startValue = getAcrossValue(start, startAcross, path[0]);
    const endValue = getAcrossValue(end, endAcross, path[last]);

    if (startValue === null || endValue === null || (last === 1 && Math.abs(startValue - endValue) > EPSILON))
        return null;

    path[0][startAcross] = startValue;
    path[1][startAcross] = startValue;
    path[last - 1][endAcross] = endValue;
    path[last][endAcross] = endValue;

    // A straight route has no bend, so each end looks at the other end instead.
    const startNext = last === 1 ? getReference(end) : path[1];
    const endNext = last === 1 ? getReference(start) : path[last - 1];
    const startPoint = getEndPoint(start, startAcross, path[0], startNext);
    const endPoint = getEndPoint(end, endAcross, path[last], endNext);

    if (startPoint === null || endPoint === null)
        return null;

    path[0] = startPoint;
    path[last] = endPoint;

    if (!leavesHeadOn(start, path[0], path[1]) || !leavesHeadOn(end, path[last], path[last - 1]))
        return null;

    return simplifyPath(path);
}

function getAcrossValue({ node, side, point }: Terminal, axis: Axis, current: Point): number | null {
    if (!node)
        return point[axis];

    if (side) {
        const isVerticalSide = side === 'top' || side === 'bottom';
        return isVerticalSide === (axis === 'x') ? getSideAnchor(node, side)[axis] : null;
    }

    const [min, max] = getAttachRange(node, axis);
    return Math.min(max, Math.max(min, current[axis]));
}

function getReference({ node, side, point }: Terminal): Point {
    if (!node)
        return point;

    return side ? getSideAnchor(node, side) : getCenter(node);
}

/** Position of an end. An automatic end attaches to the side of its box that faces the next point. */
function getEndPoint({ node, side, point }: Terminal, across: Axis, current: Point, next: Point): Point | null {
    if (!node)
        return point;

    if (side)
        return getSideAnchor(node, side);

    const along: Axis = across === 'x' ? 'y' : 'x';
    const min = along === 'x' ? node.x : node.y;
    const max = along === 'x' ? getRight(node) : getBottom(node);

    if (next[along] > max + EPSILON)
        return { ...current, [along]: max };

    if (next[along] < min - EPSILON)
        return { ...current, [along]: min };

    return null;
}

function leavesHeadOn({ node, side }: Terminal, endPoint: Point, next: Point): boolean {
    if (!node)
        return true;

    const distance = { x: next.x - endPoint.x, y: next.y - endPoint.y };

    if (!side)
        return Math.abs(distance.x) + Math.abs(distance.y) > EPSILON;

    const direction = SIDE_DIRECTIONS[side];
    return distance.x * direction.x + distance.y * direction.y > EPSILON;
}

function isVertical(from: Point, to: Point): boolean {
    return Math.abs(from.x - to.x) < EPSILON;
}

function isOrthogonal(path: Point[]): boolean {
    return path.every((point, index) => {
        const previous = path[index - 1];
        return previous === undefined || isVertical(previous, point) || Math.abs(previous.y - point.y) < EPSILON;
    });
}

// Routes with a fixed side

/**
 * Tries straight, L and Z shapes first, then detours around the boxes, and keeps the cheapest route that leaves
 * and enters each side head-on without crossing either box. An end without a fixed side tries all four sides.
 */
function routeFromSides(start: Terminal, end: Terminal): Point[] {
    const getPorts = ({ node, side, point }: Terminal): Port[] => {
        if (!node)
            return [{ point, direction: null }];

        return (side ? [side] : LINE_SIDES).map((item) => ({
            point: getSideAnchor(node, item),
            direction: SIDE_DIRECTIONS[item],
        }));
    };

    const startPorts = getPorts(start);
    const endPorts = getPorts(end);
    const ports = [...startPorts, ...endPorts];
    const startRect = start.node ?? { ...start.point, width: 0, height: 0 };
    const endRect = end.node ?? { ...end.point, width: 0, height: 0 };
    const xs = collectChannels(
        [startRect.x, getRight(startRect)],
        [endRect.x, getRight(endRect)],
        ports.map((port) => port.point.x),
    );
    const ys = collectChannels(
        [startRect.y, getBottom(startRect)],
        [endRect.y, getBottom(endRect)],
        ports.map((port) => port.point.y),
    );

    // A container does not block the lines of the boxes inside it.
    const nodes = [start.node, end.node].filter((node): node is DiagramNode => node !== undefined);
    const obstacles = nodes.filter((node) => !nodes.some((other) => other !== node && containsRect(node, other)));

    const stages: [typeof getSimpleShapes, Rect[]][] = [
        [getSimpleShapes, obstacles],
        [getDetourShapes, obstacles],
        [getSimpleShapes, []],
        [getDetourShapes, []],
    ];

    for (const [getShapes, blocked] of stages) {
        let best: Point[] | null = null;
        let bestCost = Infinity;

        for (const startPort of startPorts) {
            for (const endPort of endPorts) {
                for (const shape of getShapes(startPort.point, endPort.point, xs, ys)) {
                    const path = simplifyPath(shape);

                    if (!fitsPorts(path, startPort, endPort) || blocked.some((rect) => crossesRect(path, rect)))
                        continue;

                    const cost = getPathLength(path) + (path.length - 2) * BEND_COST;

                    if (cost < bestCost - EPSILON) {
                        best = path;
                        bestCost = cost;
                    }
                }
            }
        }

        if (best !== null)
            return best;
    }

    return [startPorts[0].point, endPorts[0].point];
}

/** Coordinates a route may run along. The middle of the gap comes first, so it wins a tie. */
function collectChannels(start: [number, number], end: [number, number], anchors: number[]): number[] {
    const [startMin, startMax] = start;
    const [endMin, endMax] = end;
    const middle = startMax < endMin ? (startMax + endMin) / 2 : endMax < startMin ? (endMax + startMin) / 2 : null;
    const values = [
        ...(middle === null ? [] : [middle]),
        startMin - DETOUR_MARGIN, startMax + DETOUR_MARGIN, endMin - DETOUR_MARGIN, endMax + DETOUR_MARGIN,
        ...anchors,
    ];

    return values.filter((value, index) => values.findIndex((other) => Math.abs(other - value) < EPSILON) === index);
}

/** Routes with at most two bends. */
function getSimpleShapes(start: Point, end: Point, xs: number[], ys: number[]): Point[][] {
    return [
        [start, end],
        [start, { x: start.x, y: end.y }, end],
        [start, { x: end.x, y: start.y }, end],
        ...ys.map((y) => [start, { x: start.x, y }, { x: end.x, y }, end]),
        ...xs.map((x) => [start, { x, y: start.y }, { x, y: end.y }, end]),
    ];
}

/** Routes that go around a box with up to four bends. */
function getDetourShapes(start: Point, end: Point, xs: number[], ys: number[]): Point[][] {
    const shapes: Point[][] = [];

    for (const first of ys) {
        for (const x of xs) {
            for (const second of ys) {
                shapes.push([
                    start, { x: start.x, y: first }, { x, y: first }, { x, y: second }, { x: end.x, y: second }, end,
                ]);
            }
        }
    }

    for (const first of xs) {
        for (const y of ys) {
            for (const second of xs) {
                shapes.push([
                    start, { x: first, y: start.y }, { x: first, y }, { x: second, y }, { x: second, y: end.y }, end,
                ]);
            }
        }
    }

    return shapes;
}

/** Drops repeated points and the middle point of three on one line. */
function simplifyPath(points: Point[]): Point[] {
    const isSame = (a: Point, b: Point) => Math.abs(a.x - b.x) < EPSILON && Math.abs(a.y - b.y) < EPSILON;
    const result: Point[] = [];

    for (const point of points) {
        if (result.length > 1) {
            const [before, last] = result.slice(-2);
            const isStraight = (Math.abs(before.x - last.x) < EPSILON && Math.abs(last.x - point.x) < EPSILON)
                || (Math.abs(before.y - last.y) < EPSILON && Math.abs(last.y - point.y) < EPSILON);

            if (isStraight)
                result.pop();
        }

        if (result.length === 0 || !isSame(result[result.length - 1], point))
            result.push(point);
    }

    return result;
}

/** Every segment is horizontal or vertical, and the route leaves and enters each side head-on. */
function fitsPorts(path: Point[], start: Port, end: Port): boolean {
    if (path.length < 2)
        return false;

    const getDirection = (from: Point, to: Point): Point => ({
        x: Math.abs(to.x - from.x) < EPSILON ? 0 : Math.sign(to.x - from.x),
        y: Math.abs(to.y - from.y) < EPSILON ? 0 : Math.sign(to.y - from.y),
    });

    for (let index = 1; index < path.length; index++) {
        const { x, y } = getDirection(path[index - 1], path[index]);

        if (x !== 0 && y !== 0)
            return false;
    }

    const first = getDirection(path[0], path[1]);
    const last = getDirection(path[path.length - 2], path[path.length - 1]);

    if (start.direction && (first.x !== start.direction.x || first.y !== start.direction.y))
        return false;

    return !end.direction || (last.x === -end.direction.x && last.y === -end.direction.y);
}

/** A route may touch a box at a point, but must not run inside it or along its edge. */
function crossesRect(path: Point[], rect: Rect): boolean {
    for (let index = 1; index < path.length; index++) {
        const from = path[index - 1];
        const to = path[index];
        // A segment is horizontal or vertical, so a segment on the box overlaps it with zero size along one axis.
        const overlapX = Math.min(Math.max(from.x, to.x), getRight(rect)) - Math.max(Math.min(from.x, to.x), rect.x);
        const overlapY = Math.min(Math.max(from.y, to.y), getBottom(rect)) - Math.max(Math.min(from.y, to.y), rect.y);

        if (overlapX > -EPSILON && overlapY > -EPSILON && Math.max(overlapX, overlapY) > EPSILON)
            return true;
    }

    return false;
}

function getPathLength(path: Point[]): number {
    let length = 0;

    for (let index = 1; index < path.length; index++)
        length += Math.abs(path[index].x - path[index - 1].x) + Math.abs(path[index].y - path[index - 1].y);

    return length;
}

// Automatic routes

function routeBetweenNodes(source: DiagramNode, target: DiagramNode): Point[] {
    if (source.id === target.id)
        return [getCenter(source), getCenter(source)];

    const gapX = Math.max(target.x - getRight(source), source.x - getRight(target));
    const gapY = Math.max(target.y - getBottom(source), source.y - getBottom(target));

    // Overlapping nodes, such as a node and its container.
    if (gapX <= 0 && gapY <= 0)
        return [getCenter(source), getCenter(target)];

    const isVertical = gapY > 0 && (gapX <= 0 || gapY > gapX);

    if (isVertical) {
        const isDownward = target.y >= getBottom(source);
        const startY = isDownward ? getBottom(source) : source.y;
        const endY = isDownward ? target.y : getBottom(target);

        if (gapX <= 0) {
            const x = (Math.max(source.x, target.x) + Math.min(getRight(source), getRight(target))) / 2;
            return [{ x, y: startY }, { x, y: endY }];
        }

        const startX = getCenter(source).x;
        const endX = getCenter(target).x;
        const middleY = (startY + endY) / 2;
        return [{ x: startX, y: startY }, { x: startX, y: middleY }, { x: endX, y: middleY }, { x: endX, y: endY }];
    }

    const isRightward = target.x >= getRight(source);
    const startX = isRightward ? getRight(source) : source.x;
    const endX = isRightward ? target.x : getRight(target);

    if (gapY <= 0) {
        const [sourceTop, sourceBottom] = getSideBand(source);
        const [targetTop, targetBottom] = getSideBand(target);
        let top = Math.max(sourceTop, targetTop);
        let bottom = Math.min(sourceBottom, targetBottom);

        if (bottom < top) {
            top = Math.max(source.y, target.y);
            bottom = Math.min(getBottom(source), getBottom(target));
        }

        const y = (top + bottom) / 2;
        return [{ x: startX, y }, { x: endX, y }];
    }

    const startY = getSideAnchorY(source);
    const endY = getSideAnchorY(target);
    const middleX = (startX + endX) / 2;
    return [{ x: startX, y: startY }, { x: middleX, y: startY }, { x: middleX, y: endY }, { x: endX, y: endY }];
}

function routeNodeToPoint(node: DiagramNode, point: Point): Point[] {
    if (containsPoint(node, point))
        return [getCenter(node), point];

    const isWithinX = point.x >= node.x && point.x <= getRight(node);
    const isWithinY = point.y >= node.y && point.y <= getBottom(node);

    if (isWithinX)
        return [{ x: point.x, y: point.y > getBottom(node) ? getBottom(node) : node.y }, point];

    if (isWithinY)
        return [{ x: point.x > getRight(node) ? getRight(node) : node.x, y: point.y }, point];

    const distanceX = point.x < node.x ? node.x - point.x : point.x - getRight(node);
    const distanceY = point.y < node.y ? node.y - point.y : point.y - getBottom(node);

    if (distanceY >= distanceX) {
        const x = getCenter(node).x;
        const y = point.y > getBottom(node) ? getBottom(node) : node.y;
        return [{ x, y }, { x, y: point.y }, point];
    }

    const x = point.x > getRight(node) ? getRight(node) : node.x;
    const y = getSideAnchorY(node);
    return [{ x, y }, { x: point.x, y }, point];
}
