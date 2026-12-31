import { GRID_SIZE } from './constants';
import {
    crossesArrow,
    getArrowAnchors,
    getArrowExit,
    getAttachNode,
    isInArrowFrame,
    isSlantedArrow,
} from './blockArrow';
import { containsPoint, containsRect, getBottom, getCenter, getRight, overlapsRect } from './geometry';
import { getCellRect } from './grid';
import {
    attachesAtMiddles,
    getCellSides,
    getEndPosition,
    getSideMiddle,
    getSidePoint,
    resolveEndCell,
} from './lineCells';
import type { DiagramLine, DiagramNode, LineEnd, LineSide, Point, Rect } from './types';

// Routes for lines, orthogonal unless the line is straight. Routes are derived data: they are recomputed whenever nodes
// move. An attached end leaves its box through the part of the outline that its cell covers.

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
    /** Attached node, with the rectangle that lines attach to. */
    node: DiagramNode | undefined;
    /** Attached node with its own rectangle. */
    shape: DiagramNode | undefined;
    /** Where each side takes lines, when that is not on the rectangle, as on an arrow at an angle. */
    anchors?: Record<LineSide, Point>;
    /** Cell that an attached end attaches to, or an empty rectangle at a free end. */
    cell: Rect;
    /** Sides of the node that the cell lies on, which an automatic end chooses from. */
    sides: readonly LineSide[];
    /** Fixed side, one of `sides`. */
    side: LineSide | undefined;
    /** Where the end stays on its fixed side, or `undefined` for the middle. */
    position: number | undefined;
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

    const start = getTerminal(line.start, nodeMap);
    const end = getTerminal(line.end, nodeMap);
    const hasFixedSide = (start.node && start.side) || (end.node && end.side);
    const isLoop = start.node !== undefined && start.node === end.node;

    // Straight from a box to itself, a line would run through the box.
    if (line.straight && !isLoop)
        return [getOutlinePoint(start, getReference(end)), getOutlinePoint(end, getReference(start))];

    if (hasFixedSide || isLoop || start.anchors || end.anchors)
        return routeFromSides(start, end);

    const route = routeAutomatically(start, end);

    // The head of an arrow is broader than the shaft that its lines attach to, so a line may have to go around it.
    const crossesHead = [start, end].some(({ shape }, index) => {
        const other = index === 0 ? end : start;
        const otherRect = other.shape ?? { ...other.point, width: 0, height: 0 };
        return shape?.type === 'arrow' && !containsPoint(shape, getCenter(otherRect)) && !overlapsRect(shape, otherRect)
            && crossesArrow(route, shape);
    });
    return crossesHead ? routeFromSides(start, end) : route;
}

/** Route between ends that all pick their sides by themselves. */
function routeAutomatically(start: Terminal, end: Terminal): Point[] {
    if (start.node && end.node)
        return routeBetweenNodes(start, end);

    if (start.node)
        return routeNodeToPoint(start, end.point);

    if (end.node)
        return routeNodeToPoint(end, start.point).reverse();

    return [start.point, end.point];
}

/** Point where an end attaches to a side: its place on a fixed side, or the middle of its cell's part of the side. */
function getAnchor(terminal: Terminal, side: LineSide): Point {
    return terminal.anchors?.[side] ?? getSidePoint(terminal.cell, side, terminal.position);
}

// Straight routes

/**
 * Point where a straight line that heads for `toward` starts. A fixed end keeps its place on its side. An automatic
 * end comes from the middle of its cell and starts where it leaves the outline of the node. A cell that the line would
 * leave through the inside of its box gives the middle of its nearest outer side instead.
 */
function getOutlinePoint(terminal: Terminal, toward: Point): Point {
    const { node, cell, side, sides } = terminal;

    if (!node)
        return terminal.point;

    if (side)
        return getAnchor(terminal, side);

    const center = getCenter(cell);

    // Overlapping nodes, such as a node and its container.
    if (isSlantedArrow(node) ? isInArrowFrame(node, toward) : containsPoint(node, toward))
        return center;

    // Distances from the middle in units of half the size, in which every outline below lies one unit away.
    const x = (toward.x - center.x) / (cell.width / 2);
    const y = (toward.y - center.y) / (cell.height / 2);
    const getPoint = (distance: number): Point => ({
        x: center.x + (toward.x - center.x) / distance,
        y: center.y + (toward.y - center.y) / distance,
    });

    switch (node.type) {
        case 'ellipse':
        case 'start':
        case 'end':
            return getPoint(Math.hypot(x, y));

        case 'diamond':
        case 'choice':
            return getPoint(Math.abs(x) + Math.abs(y));

        case 'arrow':
            return getArrowExit(terminal.shape!, toward);
    }

    const isSideways = Math.abs(x) > Math.abs(y);
    const exit: LineSide = isSideways ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'bottom' : 'top');

    if (sides.includes(exit))
        return getPoint(Math.max(Math.abs(x), Math.abs(y)));

    const getDistance = (point: Point): number => Math.hypot(point.x - toward.x, point.y - toward.y);
    return sides.map((item) => getSideMiddle(cell, item))
        .reduce((nearest, point) => getDistance(point) < getDistance(nearest) ? point : nearest);
}

// Routes shaped by the user

/** Route that the user shaped, fitted to the current boxes, or `null` when the line has none or it no longer fits. */
export function getManualRoute(line: DiagramLine, nodeMap: ReadonlyMap<string, DiagramNode>): Point[] | null {
    const start = getTerminal(line.start, nodeMap);
    const end = getTerminal(line.end, nodeMap);

    if (!line.manualRoute || line.straight)
        return null;

    const route = fitManualRoute(line.manualRoute, start, end);
    // With fewer bends, a line from a box to itself would run through the box.
    const isStraightLoop = start.node !== undefined && start.node === end.node && route !== null && route.length < 4;
    return isStraightLoop ? null : route;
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
    const node = end.nodeId === null ? undefined : nodeMap.get(end.nodeId);
    const point = { x: end.x, y: end.y };

    if (!node)
        return getFreeTerminal(point);

    const attachNode = getAttachNode(node);
    const cell = node.cells[resolveEndCell(node, end)];
    const sides = getCellSides(node, cell);
    return {
        node: attachNode,
        shape: node,
        anchors: getArrowAnchors(node) ?? undefined,
        cell: getCellRect(attachNode, cell),
        sides,
        side: end.side !== undefined && sides.includes(end.side) ? end.side : undefined,
        position: getEndPosition(node, end),
        point,
    };
}

function getFreeTerminal(point: Point): Terminal {
    const cell = { ...point, width: 0, height: 0 };
    return { node: undefined, shape: undefined, cell, sides: [], side: undefined, position: undefined, point };
}

/**
 * Range of the cell's part of the outline that an automatic end segment running across `axis` may attach to. The
 * outline of a figure or a mark is no rectangle, so only the middle of its sides takes lines.
 */
function getAttachRange({ node, cell }: Terminal, axis: Axis): [number, number] {
    if (node !== undefined && attachesAtMiddles(node)) {
        const middle = getCenter(cell)[axis];
        return [middle, middle];
    }

    return axis === 'x' ? [cell.x, getRight(cell)] : [cell.y, getBottom(cell)];
}

/**
 * Position across `axis` where a straight line joins the attach ranges of two ends, or `null` when they do not
 * overlap. A range of one position, as a mark has, must lie inside the other range rather than at its edge.
 */
function getSharedPosition(start: Terminal, end: Terminal, axis: Axis): number | null {
    const ranges = [getAttachRange(start, axis), getAttachRange(end, axis)];
    const low = Math.max(ranges[0][0], ranges[1][0]);
    const high = Math.min(ranges[0][1], ranges[1][1]);

    if (low < high)
        return (low + high) / 2;

    const isInside = ([min, max]: [number, number]) => min === max || (low > min && low < max);
    return low === high && ranges.some(([min, max]) => min === max) && ranges.every(isInside) ? low : null;
}

/** Whether an end segment can move to `value` and keep its end on its cell, or keep it as a free end. */
function slides(terminal: Terminal, axis: Axis, value: number): boolean {
    if (!terminal.node)
        return true;

    if (terminal.anchors)
        return false;

    const [min, max] = getAttachRange(terminal, axis);
    return !terminal.side && value >= min - EPSILON && value <= max + EPSILON;
}

/**
 * Fits a route the user shaped to the current boxes. The middle segments keep their place, and each end segment runs
 * from its end to the next bend: a fixed side keeps its anchor, an automatic end slides along its side, and a free end
 * stays at its point. A route that would leave a box backwards no longer fits.
 */
function fitManualRoute(route: Point[], from: Terminal, to: Terminal): Point[] | null {
    const path = simplifyPath(route.map((point) => ({ ...point })));
    const last = path.length - 1;

    if (last < 1 || !isOrthogonal(path))
        return null;

    const start = withFacingSide(from, path[0], path[1]);
    const end = withFacingSide(to, path[last], path[last - 1]);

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

/**
 * An automatic end that attaches only to certain points, as on an arrow at an angle, stays on the side that its route
 * leaves through.
 */
function withFacingSide(terminal: Terminal, current: Point, next: Point): Terminal {
    if (!terminal.anchors || terminal.side)
        return terminal;

    const side: LineSide = isVertical(current, next)
        ? next.y > current.y ? 'bottom' : 'top'
        : next.x > current.x ? 'right' : 'left';
    return { ...terminal, side };
}

function getAcrossValue(terminal: Terminal, axis: Axis, current: Point): number | null {
    const { node, side, point } = terminal;

    if (!node)
        return point[axis];

    if (side) {
        const isVerticalSide = side === 'top' || side === 'bottom';
        return isVerticalSide === (axis === 'x') ? getAnchor(terminal, side)[axis] : null;
    }

    const [min, max] = getAttachRange(terminal, axis);
    return Math.min(max, Math.max(min, current[axis]));
}

function getReference(terminal: Terminal): Point {
    if (!terminal.node)
        return terminal.point;

    return terminal.side ? getAnchor(terminal, terminal.side) : getCenter(terminal.cell);
}

/**
 * Position of an end. An automatic end attaches to the side of its box that faces the next point, if its cell lies on
 * that side.
 */
function getEndPoint(terminal: Terminal, across: Axis, current: Point, next: Point): Point | null {
    const { node, side, sides, point } = terminal;

    if (!node)
        return point;

    if (side)
        return getAnchor(terminal, side);

    const along: Axis = across === 'x' ? 'y' : 'x';
    const min = along === 'x' ? node.x : node.y;
    const max = along === 'x' ? getRight(node) : getBottom(node);

    if (next[along] > max + EPSILON && sides.includes(along === 'x' ? 'right' : 'bottom'))
        return { ...current, [along]: max };

    if (next[along] < min - EPSILON && sides.includes(along === 'x' ? 'left' : 'top'))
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
 * and enters each side head-on without crossing either box. An end without a fixed side tries every side of its cell.
 * A line from a box to itself goes around the box between two different anchors.
 */
function routeFromSides(start: Terminal, end: Terminal): Point[] {
    const getPorts = (terminal: Terminal): Port[] => {
        if (!terminal.node)
            return [{ point: terminal.point, direction: null }];

        return (terminal.side ? [terminal.side] : terminal.sides).map((item) => ({
            point: getAnchor(terminal, item),
            direction: SIDE_DIRECTIONS[item],
        }));
    };

    const startPorts = getPorts(start);
    const endPorts = getPorts(end);
    const isLoop = start.node !== undefined && start.node === end.node;

    if (isLoop && startPorts.length === 1 && endPorts.length === 1
        && isSamePoint(startPorts[0].point, endPorts[0].point))
        return routeSideLoop(start, startPorts[0]);

    const ports = [...startPorts, ...endPorts];
    const startRect = start.shape ?? { ...start.point, width: 0, height: 0 };
    const endRect = end.shape ?? { ...end.point, width: 0, height: 0 };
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
    const nodes = [start.shape, end.shape].filter((node) => node !== undefined);
    const obstacles = nodes.filter((node) => !nodes.some((other) => other !== node && containsRect(node, other)));
    const crosses = (path: Point[], node: DiagramNode): boolean => {
        return node.type === 'arrow' ? crossesArrow(path, node) : crossesRect(path, node);
    };

    const stages: [typeof getSimpleShapes, DiagramNode[]][] = [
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
                if (isLoop && isSamePoint(startPort.point, endPort.point))
                    continue;

                for (const shape of getShapes(startPort.point, endPort.point, xs, ys)) {
                    const path = simplifyPath(shape);

                    if (!fitsPorts(path, startPort, endPort) || blocked.some((node) => crosses(path, node)))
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

/**
 * Loop on one side of a box, for a line whose two ends have only the same anchor to attach to. It leaves from the
 * anchor and comes back beside it, on the side of the anchor that has more room, and halfway through it at most.
 */
function routeSideLoop({ cell, position }: Terminal, { point, direction }: Port): Point[] {
    const { x, y } = direction!;
    const length = x === 0 ? cell.width : cell.height;
    const before = position ?? length / 2;
    const after = length - before;
    const step = after >= before ? Math.min(DETOUR_MARGIN, after / 2) : -Math.min(DETOUR_MARGIN, before / 2);
    const toPoint = (out: number, along: number): Point => ({
        x: point.x + x * out + Math.abs(y) * along,
        y: point.y + y * out + Math.abs(x) * along,
    });
    return [toPoint(0, 0), toPoint(DETOUR_MARGIN, 0), toPoint(DETOUR_MARGIN, step), toPoint(0, step)];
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

function isSamePoint(a: Point, b: Point): boolean {
    return Math.abs(a.x - b.x) < EPSILON && Math.abs(a.y - b.y) < EPSILON;
}

/** Drops repeated points and the middle point of three on one line. */
function simplifyPath(points: Point[]): Point[] {
    const result: Point[] = [];

    for (const point of points) {
        if (result.length > 1) {
            const [before, last] = result.slice(-2);
            const isStraight = (Math.abs(before.x - last.x) < EPSILON && Math.abs(last.x - point.x) < EPSILON)
                || (Math.abs(before.y - last.y) < EPSILON && Math.abs(last.y - point.y) < EPSILON);

            if (isStraight)
                result.pop();
        }

        if (result.length === 0 || !isSamePoint(result[result.length - 1], point))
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

/**
 * Joins two boxes across the gap between them, through the parts of the facing sides that the cells cover: straight
 * across where the cells overlap, otherwise through their middles. When a cell does not lie on the facing side, the
 * route goes around from the sides it lies on.
 */
function routeBetweenNodes(start: Terminal, end: Terminal): Point[] {
    const source = start.node!;
    const target = end.node!;
    const gapX = Math.max(target.x - getRight(source), source.x - getRight(target));
    const gapY = Math.max(target.y - getBottom(source), source.y - getBottom(target));

    // Overlapping nodes, such as a node and its container.
    if (gapX <= 0 && gapY <= 0)
        return [getCenter(start.cell), getCenter(end.cell)];

    const isVertical = gapY > 0 && (gapX <= 0 || gapY > gapX);

    if (isVertical) {
        const isDownward = target.y >= getBottom(source);

        if (!start.sides.includes(isDownward ? 'bottom' : 'top') || !end.sides.includes(isDownward ? 'top' : 'bottom'))
            return routeFromSides(start, end);

        const startY = isDownward ? getBottom(source) : source.y;
        const endY = isDownward ? target.y : getBottom(target);
        const x = getSharedPosition(start, end, 'x');

        if (x !== null)
            return [{ x, y: startY }, { x, y: endY }];

        const startX = getCenter(start.cell).x;
        const endX = getCenter(end.cell).x;
        const middleY = (startY + endY) / 2;
        return [{ x: startX, y: startY }, { x: startX, y: middleY }, { x: endX, y: middleY }, { x: endX, y: endY }];
    }

    const isRightward = target.x >= getRight(source);

    if (!start.sides.includes(isRightward ? 'right' : 'left') || !end.sides.includes(isRightward ? 'left' : 'right'))
        return routeFromSides(start, end);

    const startX = isRightward ? getRight(source) : source.x;
    const endX = isRightward ? target.x : getRight(target);
    const y = getSharedPosition(start, end, 'y');

    if (y !== null)
        return [{ x: startX, y }, { x: endX, y }];

    const startY = getCenter(start.cell).y;
    const endY = getCenter(end.cell).y;
    const middleX = (startX + endX) / 2;
    return [{ x: startX, y: startY }, { x: middleX, y: startY }, { x: middleX, y: endY }, { x: endX, y: endY }];
}

/** Joins a box to a free point from the side of its cell that faces the point. */
function routeNodeToPoint(terminal: Terminal, point: Point): Point[] {
    const node = terminal.node!;
    const { cell, sides } = terminal;

    if (containsPoint(node, point))
        return [getCenter(cell), point];

    const right = getRight(node);
    const bottom = getBottom(node);
    const isBelow = point.y > bottom;
    const isAbove = point.y < node.y;
    const isRight = point.x > right;
    const isLeft = point.x < node.x;
    const canLeaveVertically = (isBelow && sides.includes('bottom')) || (isAbove && sides.includes('top'));
    const canLeaveHorizontally = (isRight && sides.includes('right')) || (isLeft && sides.includes('left'));
    const sideY = isBelow ? bottom : node.y;
    const sideX = isRight ? right : node.x;
    const isAttachable = (axis: Axis): boolean => {
        const [min, max] = getAttachRange(terminal, axis);
        return point[axis] >= min && point[axis] <= max;
    };

    if (canLeaveVertically && isAttachable('x'))
        return [{ x: point.x, y: sideY }, point];

    if (canLeaveHorizontally && isAttachable('y'))
        return [{ x: sideX, y: point.y }, point];

    const distanceX = isLeft ? node.x - point.x : isRight ? point.x - right : 0;
    const distanceY = isAbove ? node.y - point.y : isBelow ? point.y - bottom : 0;

    if (canLeaveVertically && (distanceY >= distanceX || !canLeaveHorizontally)) {
        const x = getCenter(cell).x;
        return [{ x, y: sideY }, { x, y: point.y }, point];
    }

    if (canLeaveHorizontally) {
        const y = getCenter(cell).y;
        return [{ x: sideX, y }, { x: point.x, y }, point];
    }

    return routeFromSides(terminal, getFreeTerminal(point));
}
