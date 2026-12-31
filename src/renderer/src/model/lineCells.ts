import { GRID_SIZE, LINE_SIDES } from './constants';
import { containsPoint, getBottom, getCenter, getRight, snapToGrid } from './geometry';
import { findCellIndex, getCellRect, getColumnCount, getRowCount } from './grid';
import { getArrowAnchors, getAttachNode } from './blockArrow';
import { isFigure } from './figures';
import { isMark } from './marks';
import type { CellRef, Diagram, DiagramLine, DiagramNode, GridCell, LineEnd, LineSide, Point, Rect } from './types';

// Line ends attach to cells. Only a cell on the outline of its box takes them, on the sides of the box it lies on, so
// every attached end names the cell it comes from or goes to.

/** A point where a line end stays by default: the middle of the part of a box side that one cell covers. */
export interface CellAnchor {
    cell: CellRef;
    side: LineSide;
    point: Point;
}

/** Sides of the box outline that a cell lies on. A cell inside the box lies on none. */
export function getCellSides(node: DiagramNode, cell: GridCell): LineSide[] {
    return LINE_SIDES.filter((side) => {
        switch (side) {
            case 'top':
                return cell.row === 0;
            case 'right':
                return cell.column + cell.columnSpan === getColumnCount(node);
            case 'bottom':
                return cell.row + cell.rowSpan === getRowCount(node);
            case 'left':
                return cell.column === 0;
        }
    });
}

/**
 * Whether line ends attach to a node only at the middle of its sides. The outline of a figure or a mark touches the
 * node's rectangle nowhere else.
 */
export function attachesAtMiddles(node: DiagramNode): boolean {
    return isFigure(node) || isMark(node);
}

/** Middle of the part of a side that a cell covers. */
export function getSideMiddle(rect: Rect, side: LineSide): Point {
    switch (side) {
        case 'top':
            return { x: getCenter(rect).x, y: rect.y };
        case 'right':
            return { x: getRight(rect), y: getCenter(rect).y };
        case 'bottom':
            return { x: getCenter(rect).x, y: getBottom(rect) };
        case 'left':
            return { x: rect.x, y: getCenter(rect).y };
    }
}

/** Where the part of a side that a cell covers starts along the side, and how long it is. */
function getSideSpan(rect: Rect, side: LineSide): [number, number] {
    return side === 'top' || side === 'bottom' ? [rect.x, rect.width] : [rect.y, rect.height];
}

function getAlongSide(side: LineSide, point: Point): number {
    return side === 'top' || side === 'bottom' ? point.x : point.y;
}

/** Distance that a line end keeps from both ends of a side of a given length, so that it never leaves a corner. */
function getSideMargin(length: number): number {
    return Math.min(GRID_SIZE, length / 2);
}

/**
 * Where a fixed end stays along its side, as `LineEnd.position` measures it, or `undefined` for the middle. A position
 * too close to a corner of the cell, as after the cell shrank, moves away from it.
 */
export function getEndPosition(node: DiagramNode, end: LineEnd): number | undefined {
    if (end.side === undefined || end.position === undefined || attachesAtMiddles(node))
        return undefined;

    const [, length] = getSideSpan(getCellRect(node, node.cells[resolveEndCell(node, end)]), end.side);
    const margin = getSideMargin(length);
    return Math.min(length - margin, Math.max(margin, end.position));
}

/** Canvas point at a position along the part of a side that a cell covers, or at its middle. */
export function getSidePoint(rect: Rect, side: LineSide, position?: number): Point {
    const middle = getSideMiddle(rect, side);

    if (position === undefined)
        return middle;

    const [start] = getSideSpan(rect, side);
    return side === 'top' || side === 'bottom'
        ? { x: start + position, y: middle.y }
        : { x: middle.x, y: start + position };
}

/**
 * Position on a side of a cell for a point near it: the nearest step of the canvas grid, or `undefined` for the middle
 * when that is nearer or within `middleReach`.
 */
export function snapToSide(rect: Rect, side: LineSide, point: Point, middleReach: number): number | undefined {
    const [start, length] = getSideSpan(rect, side);
    const margin = getSideMargin(length);
    const low = Math.ceil((start + margin) / GRID_SIZE) * GRID_SIZE;
    const high = Math.floor((start + length - margin) / GRID_SIZE) * GRID_SIZE;
    const along = getAlongSide(side, point);
    const snapped = Math.min(high, Math.max(low, snapToGrid(along)));
    const distanceToMiddle = Math.abs(along - start - length / 2);

    if (low > high || distanceToMiddle <= Math.max(middleReach, Math.abs(along - snapped)))
        return undefined;

    return snapped - start;
}

/** A fixed end at the place on its side where it was attached. At the middle, it records no position. */
export function withEndPosition(node: DiagramNode, end: LineEnd): LineEnd {
    const { position: _, ...middle } = end;

    if (end.side === undefined || attachesAtMiddles(node))
        return middle;

    const [start, length] = getSideSpan(getCellRect(node, node.cells[resolveEndCell(node, end)]), end.side);
    const position = Math.round((getAlongSide(end.side, end) - start) * 100) / 100;
    return Math.abs(position - length / 2) < 0.01 ? middle : { ...middle, position };
}

/** Position on a side of a cell, for an end that stays at a canvas point although its cell changed. */
export function getPositionAt(rect: Rect, side: LineSide, point: Point): number {
    return getAlongSide(side, point) - getSideSpan(rect, side)[0];
}

/**
 * Keeps the fixed ends of lines where they are on the canvas after a box changed its size or the lines between its
 * cells. The end of a cell that moved as a whole goes along with it. `keepsBeyond` keeps the place of an end that lies
 * past its side for now, as when a box was made smaller and goes back to its size.
 */
export function keepEndPlaces(
    diagram: Diagram,
    before: DiagramNode,
    after: DiagramNode,
    keepsBeyond = false,
): Diagram {
    const keepPlace = (end: LineEnd): LineEnd => {
        const shown = end.nodeId === before.id ? getEndPosition(before, end) : undefined;
        const position = shown !== undefined && keepsBeyond ? end.position : shown;

        if (position === undefined)
            return end;

        const index = resolveEndCell(before, end);
        const [oldStart, oldLength] = getSideSpan(getCellRect(before, before.cells[index]), end.side!);
        const [start, length] = getSideSpan(getCellRect(after, after.cells[index]), end.side!);
        return start === oldStart || length === oldLength ? end : { ...end, position: position + oldStart - start };
    };
    const lines = diagram.lines.map((line): DiagramLine => {
        const [start, end] = [keepPlace(line.start), keepPlace(line.end)];
        return start === line.start && end === line.end ? line : { ...line, start, end };
    });
    return lines.every((line, index) => line === diagram.lines[index]) ? diagram : { ...diagram, lines };
}

/** Canvas point where an end stays on a side of a cell of a node, at a position along the side or at its middle. */
export function getAttachPoint(node: DiagramNode, cell: GridCell, side: LineSide, position?: number): Point {
    return getArrowAnchors(node)?.[side] ?? getSidePoint(getCellRect(getAttachNode(node), cell), side, position);
}

/** The middle of each side of each outer cell of a box, in reading order. */
export function getCellAnchors(node: DiagramNode): CellAnchor[] {
    return node.cells.flatMap((cell) => {
        return getCellSides(node, cell).map((side) => ({
            cell: { row: cell.row, column: cell.column },
            side,
            point: getAttachPoint(node, cell, side),
        }));
    });
}

/**
 * Index of the cell that a line end attaches to. A recorded cell holds while it lies on the outline, and on the end's
 * fixed side if it has one. Otherwise the end goes to the outer cell for its point: on a fixed side, the cell whose
 * part of that side is nearest; otherwise the outer cell under the point, or the nearest one.
 */
export function resolveEndCell(node: DiagramNode, end: Pick<LineEnd, 'cell' | 'side' | 'x' | 'y'>): number {
    if (end.cell !== undefined) {
        const index = findCellIndex(node, end.cell);
        const sides = index < 0 ? [] : getCellSides(node, node.cells[index]);

        if (end.side === undefined ? sides.length > 0 : sides.includes(end.side))
            return index;
    }

    return findAttachCell(node, { x: end.x, y: end.y }, end.side);
}

/** Outer cell that a line end at a point attaches to, as `resolveEndCell` picks it for an end without a cell. */
export function findAttachCell(node: DiagramNode, point: Point, side?: LineSide): number {
    let best = -1;
    let bestDistance = Infinity;

    for (const [index, cell] of node.cells.entries()) {
        const sides = getCellSides(node, cell);
        const rect = getCellRect(node, cell);
        let distance: number;

        if (side !== undefined) {
            if (!sides.includes(side))
                continue;

            distance = distanceToSide(rect, side, point);
        } else {
            if (sides.length === 0)
                continue;

            distance = containsPoint(rect, point) ? 0 : distanceToRect(rect, point);
        }

        // The first cell in reading order wins a tie.
        if (distance < bestDistance - 0.001) {
            best = index;
            bestDistance = distance;
        }
    }

    return Math.max(0, best);
}

/** The end with the cell it attaches to recorded, or the end itself when it is free or already records that cell. */
export function withEndCell(end: LineEnd, nodeMap: ReadonlyMap<string, DiagramNode>): LineEnd {
    const node = end.nodeId === null ? undefined : nodeMap.get(end.nodeId);

    if (node === undefined)
        return end;

    const { row, column } = node.cells[resolveEndCell(node, end)];
    return end.cell?.row === row && end.cell.column === column ? end : { ...end, cell: { row, column } };
}

/** Records in every attached end the cell it attaches to. */
export function assignLineCells(diagram: Diagram, nodeMap: ReadonlyMap<string, DiagramNode>): Diagram {
    let changed = false;
    const lines = diagram.lines.map((line): DiagramLine => {
        const start = withEndCell(line.start, nodeMap);
        const end = withEndCell(line.end, nodeMap);

        if (start === line.start && end === line.end)
            return line;

        changed = true;
        return { ...line, start, end };
    });

    return changed ? { ...diagram, lines } : diagram;
}

/** Distance from a point to the part of a side that a cell covers. */
export function distanceToSide(rect: Rect, side: LineSide, point: Point): number {
    const [start, length] = getSideSpan(rect, side);
    const position = getAlongSide(side, point) - start;
    const nearest = getSidePoint(rect, side, Math.min(length, Math.max(0, position)));
    return Math.hypot(point.x - nearest.x, point.y - nearest.y);
}

function distanceToRect(rect: Rect, point: Point): number {
    const dx = Math.max(rect.x - point.x, 0, point.x - getRight(rect));
    const dy = Math.max(rect.y - point.y, 0, point.y - getBottom(rect));
    return Math.hypot(dx, dy);
}
