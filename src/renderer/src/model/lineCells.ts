import { LINE_SIDES } from './constants';
import { containsPoint, getBottom, getCenter, getRight } from './geometry';
import { findCellIndex, getCellRect, getColumnCount, getRowCount } from './grid';
import type { CellRef, Diagram, DiagramLine, DiagramNode, GridCell, LineEnd, LineSide, Point, Rect } from './types';

// Line ends attach to cells. Only a cell on the outline of its box takes them, on the sides of the box it lies on, so
// every attached end names the cell it comes from or goes to.

/** A point where a line end can stay: the middle of the part of a box side that one cell covers. */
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

/** Every point where a line end can stay on a box, one for each side of each outer cell, in reading order. */
export function getCellAnchors(node: DiagramNode): CellAnchor[] {
    return node.cells.flatMap((cell) => {
        const rect = getCellRect(node, cell);
        return getCellSides(node, cell).map((side) => ({
            cell: { row: cell.row, column: cell.column },
            side,
            point: getSideMiddle(rect, side),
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

function distanceToSide(rect: Rect, side: LineSide, point: Point): number {
    const isVertical = side === 'left' || side === 'right';
    const position = isVertical ? point.y : point.x;
    const [min, max] = isVertical ? [rect.y, getBottom(rect)] : [rect.x, getRight(rect)];
    const fixed = getSideMiddle(rect, side);
    const across = isVertical ? Math.abs(point.x - fixed.x) : Math.abs(point.y - fixed.y);
    const along = position < min ? min - position : position > max ? position - max : 0;
    return Math.hypot(across, along);
}

function distanceToRect(rect: Rect, point: Point): number {
    const dx = Math.max(rect.x - point.x, 0, point.x - getRight(rect));
    const dy = Math.max(rect.y - point.y, 0, point.y - getBottom(rect));
    return Math.hypot(dx, dy);
}
