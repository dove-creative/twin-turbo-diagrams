import { MIN_CELL_SIZE, MIN_NODE_SIZE, TRANSPARENT_FILL } from './constants';
import { getCellMargin, growResizedBoxes, growContainers, settleIntoContainers } from './containment';
import { buildNodeMap, createId, moveItems, removeItems, updateNode } from './diagram';
import { getCenter } from './geometry';
import {
    compactGrid,
    compareCells,
    countNameRows,
    createCell,
    findCellIndex,
    getCellIndexAt,
    getCellIndexAtPosition,
    getCellIndexesInRange,
    getCellRect,
    getChildCellIndex,
    getColumnCount,
    getRowCount,
    transposeNode,
    type CellRange,
} from './grid';
import {
    findAttachCell,
    getCellSides,
    getEndPosition,
    getPositionAt,
    getSideMiddle,
    getSidePoint,
    keepEndPlaces,
    resolveEndCell,
} from './lineCells';
import { holdsText } from './pictures';
import { joinTextLines, TEXT_STYLE_NAMES, withTextRuns, type TextStyleName } from './richText';
import { SIDE_DIRECTIONS } from './routing';
import { fitTextHeight } from './textMeasure';
import type {
    CellRef,
    Diagram,
    DiagramLine,
    DiagramNode,
    GridCell,
    LineEnd,
    LineSide,
    Point,
} from './types';

// Changes to the grid of a box. Each change also keeps the children in their cells, moving them with their cells, and
// the line ends on its cells. Rows are handled as the columns of the transposed box, so every change is written once
// for columns.

export type GridAxis = 'column' | 'row';

/** Where a child goes after a change: a cell of the changed box, how far it moves, and whether it must settle. */
interface ChildPlan {
    cell: number;
    shift: number;
    settles: boolean;
}

interface GridEdit {
    node: DiagramNode;
    plans: ChildPlan[];
}

/** Column edges measured from the left edge of the node, from 0 to its width. */
function getRelativeEdges(node: DiagramNode): number[] {
    return [0, ...node.columnLines, node.width];
}

function editGrid(
    diagram: Diagram,
    nodeId: string,
    axis: GridAxis,
    edit: (node: DiagramNode, childCells: number[], childCenters: Point[]) => GridEdit | null,
): Diagram {
    const original = diagram.nodes.find((node) => node.id === nodeId);

    if (original === undefined || original.type !== 'box')
        return diagram;

    const isRow = axis === 'row';
    const children = diagram.nodes.filter((node) => node.parentId === nodeId);
    const ends = diagram.lines.flatMap((line) => [line.start, line.end]).filter((end) => end.nodeId === nodeId);

    // Line ends go along as if they were children in their cells, at their anchors or at the middle of their cells.
    const endCells = ends.map((end) => resolveEndCell(original, end));
    const endPoints = ends.map((end) => getEndPoint(original, end));
    const endCenters = ends.map((end, index) => moveInside(endPoints[index], end.side));
    const childCells = [...children.map((child) => getChildCellIndex(original, child)), ...endCells];
    const childCenters = [...children.map(getCenter), ...endCenters]
        .map((center) => isRow ? { x: center.y, y: center.x } : center);
    const result = edit(isRow ? transposeNode(original) : original, childCells, childCenters);

    if (result === null)
        return diagram;

    // Compacting keeps the order of the cells, so the planned indexes still name the same cells.
    const edited = compactGrid(isRow ? transposeNode(result.node) : result.node);
    const cells = [...edited.cells].sort(compareCells);
    let next = updateNode(diagram, nodeId, {
        width: edited.width,
        height: edited.height,
        columnLines: edited.columnLines,
        rowLines: edited.rowLines,
        cells,
    });
    const settlingIds: string[] = [];

    for (const [index, child] of children.entries()) {
        const plan = result.plans[index];
        const cell = edited.cells[plan.cell];
        next = updateNode(next, child.id, {
            parentCell: cells.length > 1 ? { row: cell.row, column: cell.column } : undefined,
        });
        next = moveItems(next, [child.id], [], isRow ? 0 : plan.shift, isRow ? plan.shift : 0);

        if (plan.settles)
            settlingIds.push(child.id);
    }

    const endPlans = result.plans.slice(children.length);
    const movedPoints = endPoints.map(({ x, y }, index) => {
        const { shift } = endPlans[index];
        return isRow ? { x, y: y + shift } : { x: x + shift, y };
    });
    next = moveLineEnds(next, edited, ends, endPlans.map((plan) => edited.cells[plan.cell]), movedPoints);
    return growContainers(settleIntoContainers(next, settlingIds), [nodeId]);
}

/** Canvas point where an attached end stays on its side, or the middle of its cell when its side is automatic. */
function getEndPoint(node: DiagramNode, end: LineEnd): Point {
    const rect = getCellRect(node, node.cells[resolveEndCell(node, end)]);
    return end.side === undefined ? getCenter(rect) : getSidePoint(rect, end.side, getEndPosition(node, end));
}

/** A point just inside a side, which lies in the cell there rather than on its edge. */
function moveInside(point: Point, side: LineSide | undefined): Point {
    if (side === undefined)
        return point;

    const direction = SIDE_DIRECTIONS[side];
    return { x: point.x - direction.x * 0.5, y: point.y - direction.y * 0.5 };
}

/**
 * Attaches each end to the cell that its old cell became. When that cell is no longer on the outline, or no longer on
 * the end's fixed side, the end goes to the outer cell on that side at the same position. An end with a place of its
 * own on its side stays at its canvas point among `points`.
 */
function moveLineEnds(
    diagram: Diagram,
    node: DiagramNode,
    ends: LineEnd[],
    cells: GridCell[],
    points: Point[],
): Diagram {
    if (ends.length === 0)
        return diagram;

    const targets = new Map<LineEnd, LineEnd>();

    for (const [index, end] of ends.entries()) {
        const cell = cells[index];
        const sides = getCellSides(node, cell);
        const hasPosition = end.side !== undefined && end.position !== undefined;
        let target = cell;

        if (end.side === undefined ? sides.length === 0 : !sides.includes(end.side)) {
            const rect = getCellRect(node, cell);
            const middle = end.side === undefined ? getCenter(rect) : getSideMiddle(rect, end.side);
            target = node.cells[findAttachCell(node, hasPosition ? points[index] : middle, end.side)];
        }

        targets.set(end, {
            ...end,
            cell: { row: target.row, column: target.column },
            ...(hasPosition
                ? { position: getPositionAt(getCellRect(node, target), end.side!, points[index]) }
                : {}),
        });
    }

    const lines = diagram.lines.map((line): DiagramLine => {
        const start = targets.get(line.start);
        const end = targets.get(line.end);
        return start === undefined && end === undefined
            ? line
            : { ...line, start: start ?? line.start, end: end ?? line.end };
    });
    return { ...diagram, lines };
}

/**
 * Sizes of bands after one more band joins them in the same space. The new band, last in the result, takes an equal
 * share, and the others keep their proportions. When the shares are not whole pixels, the space grows by less than a
 * pixel per band if that makes them whole, so that equal bands stay equal; otherwise the edges round to whole pixels.
 * No band is smaller than the smallest cell size.
 */
function shareSpace(sizes: number[], space: number): number[] {
    const count = sizes.length + 1;

    // A share is size * total * (count - 1) / (space * count), checked in whole numbers where the sizes are.
    for (let total = space; total < space + count; total++) {
        const numerators = [...sizes.map((size) => size * total * sizes.length), space * total];
        const denominator = space * count;

        if (numerators.every((numerator) => Number.isInteger(numerator) && numerator % denominator === 0))
            return numerators.map((numerator) => Math.max(MIN_CELL_SIZE, numerator / denominator));
    }

    const shares = [...sizes.map((size) => size * sizes.length / count), space / count];
    const edges = shares.map((_, index) => {
        const edge = shares.slice(0, index + 1).reduce((sum, share) => sum + share, 0);
        return index === shares.length - 1 ? space : Math.round(edge);
    });
    return edges.map((edge, index) => Math.max(MIN_CELL_SIZE, edge - (index === 0 ? 0 : edges[index - 1])));
}

/**
 * Adds a column before the column at `index`, or after the last one when `index` is the column count, by dividing
 * the box rather than growing it. The new column takes an equal share of the width and the other columns shrink in
 * proportion, so a box of equal columns stays one of equal columns. Name rows keep their heights, and only the rows
 * below them share the height. A cell that spans across the insertion point grows with it. At either end, a cell
 * merged across every column keeps spanning every column, and so does a title row above the other rows. The cell
 * `beside`, if given, never grows, so that it gets a new cell next to it.
 */
export function insertGridLine(
    diagram: Diagram,
    nodeId: string,
    axis: GridAxis,
    index: number,
    beside?: CellRef,
): Diagram {
    return editGrid(diagram, nodeId, axis, (node, childCells, childCenters) => {
        const count = getColumnCount(node);
        const edges = getRelativeEdges(node);
        const sizes = edges.slice(1).map((edge, column) => edge - edges[column]);
        const nameRows = axis === 'row' ? countNameRows(transposeNode(node), childCells) : 0;
        const shares = shareSpace(sizes.slice(nameRows), node.width - edges[nameRows]);

        // The new column's share goes to its place among the others.
        const added = shares.pop()!;
        const nextSizes = [...sizes.slice(0, nameRows), ...shares];
        nextSizes.splice(index, 0, added);
        const nextEdges = [0];

        for (const size of nextSizes)
            nextEdges.push(nextEdges[nextEdges.length - 1] + size);

        const isEnd = index === 0 || index === count;
        const hasRows = node.rowLines.length > 0;
        const besideIndex = beside === undefined
            ? -1
            : findCellIndex(node, axis === 'row' ? { row: beside.column, column: beside.row } : beside);

        // The title is the first row's only cell. Rows are columns of the transposed box, so they have no title.
        const keepsFullWidth = (cell: GridCell): boolean => isEnd && cell.column === 0 && cell.columnSpan === count
            && (count > 1 || (axis === 'column' && cell.row === 0 && hasRows)) && cell !== node.cells[besideIndex];
        const cells: GridCell[] = node.cells.map((cell) => {
            if (keepsFullWidth(cell))
                return { ...cell, columnSpan: cell.columnSpan + 1 };

            if (cell.column >= index)
                return { ...cell, column: cell.column + 1 };

            return cell.column + cell.columnSpan > index ? { ...cell, columnSpan: cell.columnSpan + 1 } : cell;
        });
        const divided = {
            ...node,
            width: nextEdges[nextEdges.length - 1],
            columnLines: nextEdges.slice(1, -1),
            cells,
        };

        // New cells take the border, the padding and the text size of their neighbor in the same row. Those of a new column take its
        // background too, and those of a new row, which is a column of the transposed box, have none.
        for (let row = 0; row < node.rowLines.length + 1; row++) {
            if (getCellIndexAtPosition(divided, row, index) >= 0)
                continue;

            const neighbor = node.cells[getCellIndexAtPosition(node, row, Math.min(index, count - 1))];
            const fill = axis === 'row' ? TRANSPARENT_FILL : neighbor.fill;
            divided.cells.push({
                ...createCell(row, index, '', fill, neighbor.dashed),
                fontSize: neighbor.fontSize,
                ...pickPadding(neighbor),
            });
        }

        // Children move with the left side of their cells, and settle again into cells that became narrower. A box
        // without a grid records no cells for its children, so each of them goes into the cell under its center.
        const plans = childCells.map((cellIndex, childIndex): ChildPlan => {
            if (node.cells.length === 1)
                return { cell: getCellIndexAt(divided, childCenters[childIndex]), shift: 0, settles: true };

            const column = node.cells[cellIndex].column;
            const nextColumn = column >= index ? column + 1 : column;
            return { cell: cellIndex, shift: nextEdges[nextColumn] - edges[column], settles: column >= nameRows };
        });

        return { node: divided, plans };
    });
}

/**
 * Adds a cell on one side of a cell, with the row or column that it stands in: a row above or below the cell, or a
 * column on its left or right. `null` means that the box has no such cell.
 */
export function insertCellBeside(
    diagram: Diagram,
    nodeId: string,
    ref: CellRef,
    side: LineSide,
): { diagram: Diagram; cell: CellRef } | null {
    const node = diagram.nodes.find((candidate) => candidate.id === nodeId);
    const cell = node?.type === 'box' ? node.cells[findCellIndex(node, ref)] : undefined;

    if (cell === undefined)
        return null;

    const { row, column } = cell;

    if (side === 'top' || side === 'bottom') {
        const index = side === 'top' ? row : row + cell.rowSpan;
        return { diagram: insertGridLine(diagram, nodeId, 'row', index, ref), cell: { row: index, column } };
    }

    const index = side === 'left' ? column : column + cell.columnSpan;
    return { diagram: insertGridLine(diagram, nodeId, 'column', index, ref), cell: { row, column: index } };
}

/**
 * Removes the columns of a block, and the box shrinks by their width. Children of a removed cell go with it, with
 * their descendants and the lines attached to them. Children of a merged cell that keeps some of its columns settle
 * into what is left of it. At least one column stays.
 */
export function removeGridLines(diagram: Diagram, nodeId: string, axis: GridAxis, start: number, end: number): Diagram {
    const container = diagram.nodes.find((node) => node.id === nodeId);
    const count = container === undefined ? 0 : axis === 'column' ? getColumnCount(container) : getRowCount(container);

    if (container === undefined || start < 0 || end > count || end - start >= count || end <= start)
        return diagram;

    const removedChildIds = diagram.nodes
        .filter((child) => {
            if (child.parentId !== nodeId)
                return false;

            const cell = container.cells[getChildCellIndex(container, child)];
            const [first, span] = axis === 'column' ? [cell.column, cell.columnSpan] : [cell.row, cell.rowSpan];
            return first >= start && first + span <= end;
        })
        .map((child) => child.id);

    return editGrid(removeItems(diagram, removedChildIds, []), nodeId, axis, (node, childCells) => {
        const count = getColumnCount(node);

        if (start < 0 || end > count || end - start >= count || end <= start)
            return null;

        const edges = getRelativeEdges(node);
        const removed = edges[end] - edges[start];
        const nextEdges = [...edges.slice(0, start + 1), ...edges.slice(end + 1).map((value) => value - removed)];
        const removedCount = end - start;
        const keptIndexes: number[] = [];
        const cells: GridCell[] = [];

        for (const [index, cell] of node.cells.entries()) {
            const cellEnd = cell.column + cell.columnSpan;

            if (cell.column >= start && cellEnd <= end)
                continue;

            const overlap = Math.max(0, Math.min(cellEnd, end) - Math.max(cell.column, start));
            const column = cell.column >= end ? cell.column - removedCount : Math.min(cell.column, start);
            keptIndexes[index] = cells.length;
            cells.push({ ...cell, column, columnSpan: cell.columnSpan - overlap });
        }

        const shrunk = { ...node, width: node.width - removed, columnLines: nextEdges.slice(1, -1), cells };
        const plans = childCells.map((cellIndex): ChildPlan => {
            const cell = node.cells[cellIndex];

            // A cell that loses some of its columns may leave its children outside, so they settle into it again.
            if (keptIndexes[cellIndex] !== undefined) {
                const cellEnd = cell.column + cell.columnSpan;
                return {
                    cell: keptIndexes[cellIndex],
                    shift: cell.column >= start ? -removed : 0,
                    settles: cell.column < end && cellEnd > start,
                };
            }

            // Only line ends are left in a removed cell. They go to the neighbor on the left, or on the right of the
            // first column.
            const neighbor = getCellIndexAtPosition(shrunk, cell.row, start > 0 ? start - 1 : start);
            return { cell: neighbor, shift: 0, settles: true };
        });

        return { node: shrunk, plans };
    });
}

/** Whole columns or rows of a box, from `start` up to `end`, that can change places with the others. */
export interface MovableLines {
    axis: GridAxis;
    start: number;
    end: number;
    /** Indexes other than `start` that the first of them can go to, in increasing order. */
    targets: number[];
}

/** Indexes of the columns in their new order, once those from `start` to `end` move so that the first is at `to`. */
function getMovedOrder(count: number, start: number, end: number, to: number): number[] {
    const columns = Array.from({ length: count }, (_, column) => column);
    const moved = columns.splice(start, end - start);
    columns.splice(to, 0, ...moved);
    return columns;
}

/** Cells of a node whose columns take a new order, or `null` when that would tear a merged cell apart. */
function reorderCells(node: DiagramNode, order: number[]): GridCell[] | null {
    const cells = node.cells.flatMap((cell) => {
        const places = order.flatMap((column, place) => {
            return column >= cell.column && column < cell.column + cell.columnSpan ? [place] : [];
        });
        return places[places.length - 1] - places[0] < cell.columnSpan ? [{ ...cell, column: places[0] }] : [];
    });
    return cells.length === node.cells.length ? cells : null;
}

/**
 * The rows or columns that a block of cells lies in, when they can move to another place in the box. They move as a
 * whole, so one cell is enough to move its row or column. A cell merged across them and beyond, such as a title above
 * the columns, stays in place.
 */
export function getMovableLines(node: DiagramNode, range: CellRange, axis: GridAxis): MovableLines | null {
    if (node.type !== 'box')
        return null;

    const isRow = axis === 'row';
    const oriented = isRow ? transposeNode(node) : node;
    const [start, end] = isRow ? [range.row, range.rowEnd] : [range.column, range.columnEnd];
    const count = getColumnCount(oriented);
    const targets = Array.from({ length: count - (end - start) + 1 }, (_, target) => target).filter((target) => {
        return target !== start && reorderCells(oriented, getMovedOrder(count, start, end, target)) !== null;
    });

    return targets.length > 0 ? { axis, start, end, targets } : null;
}

/** Index that dragging columns or rows by a distance takes the first of them to: the one that puts them nearest. */
export function getDraggedLinesIndex(node: DiagramNode, lines: MovableLines, distance: number): number {
    const { axis, start, end, targets } = lines;
    const edges = getRelativeEdges(axis === 'row' ? transposeNode(node) : node);
    const position = edges[start] + distance;
    const getDistance = (target: number): number => {
        const place = target <= start ? edges[target] : edges[target + end - start] - (edges[end] - edges[start]);
        return Math.abs(place - position);
    };

    return targets.reduce((best, target) => getDistance(target) < getDistance(best) ? target : best, start);
}

/** Where each cell of a node goes when columns or rows move so that the first is at `to`, in the order of the cells. */
export function getMovedCells(node: DiagramNode, { axis, start, end }: MovableLines, to: number): CellRef[] {
    const oriented = axis === 'row' ? transposeNode(node) : node;
    const cells = reorderCells(oriented, getMovedOrder(getColumnCount(oriented), start, end, to)) ?? oriented.cells;
    return cells.map(({ row, column }) => (axis === 'row' ? { row: column, column: row } : { row, column }));
}

/**
 * Moves columns or rows to another place in their box, so that the first of them is at the index `to`. Every column
 * keeps its width, and the box its size. Children and line ends go with their cells.
 */
export function reorderGridLines(diagram: Diagram, nodeId: string, lines: MovableLines, to: number): Diagram {
    const { axis, start, end, targets } = lines;

    if (!targets.includes(to))
        return diagram;

    return editGrid(diagram, nodeId, axis, (node, childCells) => {
        const order = getMovedOrder(getColumnCount(node), start, end, to);
        const cells = reorderCells(node, order);

        if (cells === null)
            return null;

        const edges = getRelativeEdges(node);
        const nextEdges = [0];

        for (const column of order)
            nextEdges.push(nextEdges[nextEdges.length - 1] + edges[column + 1] - edges[column]);

        const plans = childCells.map((cell): ChildPlan => {
            return { cell, shift: nextEdges[cells[cell].column] - edges[node.cells[cell].column], settles: false };
        });

        return { node: { ...node, columnLines: nextEdges.slice(1, -1), cells }, plans };
    });
}

/**
 * Merges the cells of a block into its top left cell. The texts of the merged cells join in reading order, and the
 * first picture among them stays.
 */
export function mergeGridCells(diagram: Diagram, nodeId: string, range: CellRange): Diagram {
    return editGrid(diagram, nodeId, 'column', (node, childCells) => {
        const indexes = getCellIndexesInRange(node, range);

        if (indexes.length < 2)
            return null;

        const merged = indexes.map((index) => node.cells[index]).sort(compareCells);
        const texts = merged.filter((cell) => cell.text.trim() !== '');
        const anchor = withTextRuns(
            { ...merged[0], rowSpan: range.rowEnd - range.row, columnSpan: range.columnEnd - range.column },
            joinTextLines(texts),
        );
        const cells = node.cells.filter((_, index) => !indexes.includes(index) || node.cells[index] === merged[0]);
        const anchorIndex = cells.indexOf(merged[0]);
        const picture = merged.find((cell) => cell.picture !== undefined)?.picture;
        cells[anchorIndex] = picture === undefined ? anchor : { ...anchor, picture };

        const plans = childCells.map((cellIndex): ChildPlan => {
            const isMerged = indexes.includes(cellIndex);
            return { cell: isMerged ? anchorIndex : cells.indexOf(node.cells[cellIndex]), shift: 0, settles: false };
        });

        return { node: { ...node, cells }, plans };
    });
}

/** Splits every merged cell of a block back into single cells. The top left cell keeps the text. */
export function splitGridCells(diagram: Diagram, nodeId: string, range: CellRange): Diagram {
    return editGrid(diagram, nodeId, 'column', (node, childCells, childCenters) => {
        const indexes = getCellIndexesInRange(node, range)
            .filter((index) => node.cells[index].rowSpan > 1 || node.cells[index].columnSpan > 1);

        if (indexes.length === 0)
            return null;

        const cells: GridCell[] = [];

        for (const [index, cell] of node.cells.entries()) {
            if (!indexes.includes(index)) {
                cells.push(cell);
                continue;
            }

            for (let row = cell.row; row < cell.row + cell.rowSpan; row++) {
                for (let column = cell.column; column < cell.column + cell.columnSpan; column++) {
                    const isAnchor = row === cell.row && column === cell.column;
                    cells.push(isAnchor
                        ? { ...cell, rowSpan: 1, columnSpan: 1 }
                        : { ...createCell(row, column, '', cell.fill, cell.dashed), fontSize: cell.fontSize, ...pickPadding(cell) });
                }
            }
        }

        const split = { ...node, cells };

        // A child of a split cell goes into the new cell under its center.
        const plans = childCells.map((cellIndex, childIndex): ChildPlan => {
            if (!indexes.includes(cellIndex))
                return { cell: cells.indexOf(node.cells[cellIndex]), shift: 0, settles: false };

            return { cell: getCellIndexAt(split, childCenters[childIndex]), shift: 0, settles: true };
        });

        return { node: split, plans };
    });
}

/**
 * Moves the line between two columns or rows to a canvas position. The line stops short of the smallest cell size and
 * of the children on either side; dragged further, it pushes the columns or rows beyond those limits out as a whole,
 * with their children, and the box grows on that side.
 */
export function moveGridLine(
    diagram: Diagram,
    nodeId: string,
    axis: GridAxis,
    lineIndex: number,
    position: number,
): Diagram {
    const node = diagram.nodes.find((candidate) => candidate.id === nodeId);

    if (node === undefined)
        return diagram;

    const isColumn = axis === 'column';
    const lines = isColumn ? node.columnLines : node.rowLines;
    const length = isColumn ? node.width : node.height;
    const origin = isColumn ? node.x : node.y;
    // Edges count from 0 at the start of the box, so the line is the edge after the first `lineIndex + 1` bands.
    const edge = lineIndex + 1;
    const children = diagram.nodes.filter((candidate) => candidate.parentId === nodeId);
    const childCells = children.map((child) => node.cells[getChildCellIndex(node, child)]);
    const getBandStart = (cell: GridCell) => isColumn ? cell.column : cell.row;
    const getBandEnd = (cell: GridCell) => getBandStart(cell) + (isColumn ? cell.columnSpan : cell.rowSpan);
    let low = (lineIndex === 0 ? 0 : lines[lineIndex - 1]) + MIN_CELL_SIZE;
    let high = (lineIndex === lines.length - 1 ? length : lines[lineIndex + 1]) - MIN_CELL_SIZE;

    for (const [index, child] of children.entries()) {
        const start = (isColumn ? child.x : child.y) - origin;
        const end = start + (isColumn ? child.width : child.height);

        if (getBandEnd(childCells[index]) === edge)
            low = Math.max(low, end + getCellMargin(childCells[index], isColumn ? 'x' : 'y'));

        if (getBandStart(childCells[index]) === edge)
            high = Math.min(high, start - getCellMargin(childCells[index], isColumn ? 'x' : 'y'));
    }

    // Children that already fill both sides leave the line no room to move.
    if (low > high)
        return diagram;

    // A line at a padding that its cell keeps goes nowhere, so it takes no room from the cell on its other side either.
    const isKeptBy = (getEdge: (cell: GridCell) => number): boolean => childCells.some((cell) => {
        return getEdge(cell) === edge && (isColumn ? cell.paddingX : cell.paddingY) !== undefined;
    });

    if (isKeptBy(getBandEnd))
        high = low;
    else if (isKeptBy(getBandStart))
        low = high;

    const value = position - origin;
    let push = 0;

    if (value < low)
        push = value - low;
    else if (value > high)
        push = value - high;

    const nextLines = lines.map((line, index) => {
        if (index < lineIndex)
            return line;

        return index === lineIndex ? Math.min(high, Math.max(low, value)) + Math.max(push, 0) : line + Math.abs(push);
    });
    const patch = isColumn
        ? { x: node.x + Math.min(push, 0), width: node.width + Math.abs(push), columnLines: nextLines }
        : { y: node.y + Math.min(push, 0), height: node.height + Math.abs(push), rowLines: nextLines };
    let next = keepEndPlaces(updateNode(diagram, nodeId, patch), node, { ...node, ...patch });

    // The pushed columns or rows keep their children in place within them.
    if (push !== 0) {
        const pushedIds = children
            .filter((_, index) => {
                return push < 0 ? getBandEnd(childCells[index]) <= edge : getBandStart(childCells[index]) >= edge;
            })
            .map((child) => child.id);
        next = moveItems(next, pushedIds, [], isColumn ? push : 0, isColumn ? 0 : push);
    }

    return growResizedBoxes(next, [nodeId], diagram);
}

/** How dragging a handle resizes a box. */
export interface ResizeMode {
    /** The opposite edge moves the other way as well, so the box keeps its center. */
    symmetric: boolean;
    /**
     * Every column and row scales with the box, and the children move with their cells. Name rows keep their heights.
     * Otherwise the lines between cells keep their places, so only the columns or rows at the moved edges change.
     */
    proportional: boolean;
}

interface AxisSize {
    start: number;
    length: number;
    lines: number[];
}

/**
 * Sizes of bands scaled together to a total. A band shrinks no further than its floor, the smallest cell size or its
 * own size when it is already smaller, and the bands above their floors share the rest in proportion. The total must
 * be at least the sum of the floors.
 */
function scaleBands(sizes: number[], total: number): number[] {
    const floors = sizes.map((size) => Math.min(size, MIN_CELL_SIZE));
    const held = new Set<number>();

    // Each pass holds the bands that the scale took below their floors, until none is left.
    for (;;) {
        const free = sizes.filter((_, index) => !held.has(index)).reduce((sum, size) => sum + size, 0);
        const rest = total - floors.filter((_, index) => held.has(index)).reduce((sum, floor) => sum + floor, 0);
        const scale = free === 0 ? 1 : rest / free;
        const below = sizes.findIndex((size, index) => !held.has(index) && size * scale < floors[index]);

        if (below < 0)
            return sizes.map((size, index) => (held.has(index) ? floors[index] : size * scale));

        sizes.forEach((size, index) => {
            if (!held.has(index) && size * scale < floors[index])
                held.add(index);
        });
    }
}

/**
 * One axis of a resized box, whose moving edges each go outward by `growth`, or inward when it is negative. The
 * growth stops where a box of one band would become smaller than `leastLength`, or where a band would become smaller
 * than the smallest cell size. When the bands scale, the first `fixedCount` bands keep their sizes, and a band at the
 * smallest size stays there while the others go on shrinking.
 */
function resizeAxis(
    axis: AxisSize,
    growth: number,
    moves: { start: boolean; end: boolean },
    proportional: boolean,
    fixedCount: number,
    leastLength: number,
): AxisSize {
    const movingCount = Number(moves.start) + Number(moves.end);

    if (movingCount === 0)
        return axis;

    const { start, length, lines } = axis;
    const edges = [0, ...lines, length];
    const fixed = edges[fixedCount];
    const sizes = edges.slice(fixedCount + 1).map((edge, index) => edge - edges[fixedCount + index]);
    let least: number;

    // A band that is already smaller than the limit does not force the box to grow; it only stops it shrinking.
    if (lines.length === 0) {
        least = Math.ceil((leastLength - length) / movingCount);
    } else if (proportional) {
        const smallestBody = sizes.reduce((sum, size) => sum + Math.min(size, MIN_CELL_SIZE), 0);
        least = Math.ceil((smallestBody - (length - fixed)) / movingCount);
    } else {
        const limits = [
            moves.start ? MIN_CELL_SIZE - lines[0] : -Infinity,
            moves.end ? MIN_CELL_SIZE - (length - lines[lines.length - 1]) : -Infinity,
        ];
        least = Math.min(0, Math.max(...limits));
    }

    const amount = Math.max(growth, least);
    const startGrowth = moves.start ? amount : 0;
    const nextLength = length + amount * movingCount;

    if (!proportional)
        return { start: start - startGrowth, length: nextLength, lines: lines.map((line) => line + startGrowth) };

    // The edges round to whole pixels, and a band that rounding took below its floor takes the pixel back.
    const scaled = scaleBands(sizes, nextLength - fixed);
    const floors = sizes.map((size) => Math.min(size, MIN_CELL_SIZE));
    const nextEdges = edges.slice(0, fixedCount + 1);
    let edge = fixed;

    for (const size of scaled) {
        edge += size;
        nextEdges.push(Math.round(edge));
    }

    nextEdges[nextEdges.length - 1] = nextLength;

    for (const [band, floor] of floors.entries()) {
        const index = fixedCount + band + 1;

        if (index < nextEdges.length - 1)
            nextEdges[index] = Math.max(nextEdges[index], nextEdges[index - 1] + floor);
    }

    for (let band = floors.length - 1; band > 0; band--) {
        const index = fixedCount + band;
        nextEdges[index] = Math.min(nextEdges[index], nextEdges[index + 1] - floors[band]);
    }

    return { start: start - startGrowth, length: nextLength, lines: nextEdges.slice(1, -1) };
}

/**
 * Resizes a box by dragging one of its handles, named by the sides it moves, to a canvas point. The same sides of the
 * other given boxes move by the same amount, each as far as its own cells allow. A box cannot shrink past its
 * children, and its containers grow to hold it. A text wraps in its new width, and its height holds the lines.
 */
export function resizeBox(
    diagram: Diagram,
    nodeId: string,
    handle: string,
    point: Point,
    mode: ResizeMode,
    otherIds: Iterable<string> = [],
): Diagram {
    const held = diagram.nodes.find((candidate) => candidate.id === nodeId);

    if (held === undefined)
        return diagram;

    const getGrowth = (start: number, end: number, value: number, startSide: string, endSide: string): number => {
        if (handle.includes(startSide))
            return start - value;

        return handle.includes(endSide) ? value - end : 0;
    };

    const getMoves = (startSide: string, endSide: string): { start: boolean; end: boolean } => {
        const movesStart = handle.includes(startSide);
        const movesEnd = handle.includes(endSide);
        return {
            start: movesStart || (mode.symmetric && movesEnd),
            end: movesEnd || (mode.symmetric && movesStart),
        };
    };

    const columnGrowth = getGrowth(held.x, held.x + held.width, point.x, 'w', 'e');
    const rowGrowth = getGrowth(held.y, held.y + held.height, point.y, 'n', 's');
    const resizedIds = new Set([nodeId, ...otherIds]);
    const changes = diagram.nodes.filter((node) => resizedIds.has(node.id)).map((node) => {
        const children = diagram.nodes.filter((child) => child.parentId === node.id);
        const childCells = children.map((child) => getChildCellIndex(node, child));
        const columns = resizeAxis(
            { start: node.x, length: node.width, lines: node.columnLines },
            columnGrowth,
            getMoves('w', 'e'),
            mode.proportional,
            0,
            Math.min(node.width, MIN_NODE_SIZE),
        );
        const rowMoves = getMoves('n', 's');
        const text = node.type === 'text' ? fitTextHeight(node, { ...node, width: columns.length }) : null;
        const height = text === null || rowMoves.start || rowMoves.end ? node.height : text.height;
        const rows = resizeAxis(
            { start: node.y, length: height, lines: node.rowLines },
            rowGrowth,
            rowMoves,
            mode.proportional,
            mode.proportional ? countNameRows(node, childCells) : 0,
            text?.least ?? Math.min(node.height, MIN_NODE_SIZE),
        );
        const isChangedText = text !== null && (columns.length !== node.width || rows.length !== node.height);
        const resized: DiagramNode = {
            ...node,
            ...(isChangedText ? { fixedSize: true } : {}),
            x: columns.start,
            y: rows.start,
            width: columns.length,
            height: rows.length,
            columnLines: columns.lines,
            rowLines: rows.lines,
        };
        return { node, resized, children, childCells };
    });
    let next = diagram;

    // Line ends keep their places as children do: on the canvas, or in their cells when these scale with the box.
    for (const { node, resized } of changes) {
        next = updateNode(next, node.id, resized);

        if (!mode.proportional)
            next = keepEndPlaces(next, node, resized);
    }

    // Children keep their places in their cells, measured from the cell's top left corner. They move after every box
    // has its new size, so that a child that is resized as well moves from there.
    if (mode.proportional) {
        for (const { node, resized, children, childCells } of changes) {
            for (const [index, child] of children.entries()) {
                const cell = node.cells[childCells[index]];
                const before = getCellRect(node, cell);
                const after = getCellRect(resized, cell);
                next = moveItems(next, [child.id], [], after.x - before.x, after.y - before.y);
            }
        }
    }

    return growResizedBoxes(next, [...resizedIds], diagram);
}


/** Padding of a cell for a new one beside it. */
function pickPadding({ paddingX, paddingY }: GridCell): Pick<GridCell, 'paddingX' | 'paddingY'> {
    return {
        ...(paddingX === undefined ? {} : { paddingX }),
        ...(paddingY === undefined ? {} : { paddingY }),
    };
}

export type CellPatch = Partial<Pick<
    GridCell,
    'text' | TextStyleName | 'color' | 'align' | 'verticalAlign' | 'fontSize' | 'lineSpacing' | 'fill' | 'picture'
    | 'dashed'
>>;

/**
 * Changes the cells of a block, or every cell when no block is given, in each of the nodes. New plain text replaces
 * the styled text, and a text style applies to the whole text. Images and marks have no cells to change.
 */
export function updateCells(diagram: Diagram, nodeIds: Iterable<string>, patch: CellPatch, range?: CellRange): Diagram {
    const idSet = new Set(nodeIds);
    const styles = Object.fromEntries([...TEXT_STYLE_NAMES, 'color' as const]
        .filter((name) => patch[name] !== undefined).map((name) => [name, patch[name]]));
    const update = (cell: GridCell): GridCell => {
        const next: GridCell = { ...cell, ...patch };

        if (patch.text !== undefined) {
            delete next.runs;
            return next;
        }

        if (cell.runs === undefined || Object.keys(styles).length === 0)
            return next;

        return withTextRuns(next, cell.runs.map((run) => ({ ...run, ...styles })));
    };

    return {
        ...diagram,
        nodes: diagram.nodes.map((node) => {
            if (!idSet.has(node.id) || !holdsText(node))
                return node;

            const indexes = new Set(range === undefined ? node.cells.keys() : getCellIndexesInRange(node, range));
            return { ...node, cells: node.cells.map((cell, index) => (indexes.has(index) ? update(cell) : cell)) };
        }),
    };
}

// Merging boxes

/** Two boxes that can become one: `first` is above `second` for rows, or left of it for columns. */
export interface BoxMerge {
    axis: GridAxis;
    first: DiagramNode;
    second: DiagramNode;
}

/** Distance within which two edges count as one. */
const EDGE_TOLERANCE = 0.5;

function isSameEdge(first: number, second: number): boolean {
    return Math.abs(first - second) < EDGE_TOLERANCE;
}

/**
 * How two boxes in one container cell would merge: one above the other with the same left edge and width, or side by
 * side with the same top edge and height, sharing a whole side. `null` when they cannot merge.
 */
export function getBoxMerge(diagram: Diagram, firstId: string, secondId: string): BoxMerge | null {
    const nodeMap = buildNodeMap(diagram);
    const first = nodeMap.get(firstId);
    const second = nodeMap.get(secondId);

    if (first === undefined || second === undefined || first === second || first.type !== 'box'
        || second.type !== 'box' || first.parentId !== second.parentId)
        return null;

    const parent = first.parentId === null ? undefined : nodeMap.get(first.parentId);

    if (parent !== undefined && getChildCellIndex(parent, first) !== getChildCellIndex(parent, second))
        return null;

    // Columns side by side are rows of the transposed boxes.
    for (const axis of ['row', 'column'] as const) {
        const [upper, lower] = axis === 'row' ? [first, second] : [transposeNode(first), transposeNode(second)];

        if (!isSameEdge(upper.x, lower.x) || !isSameEdge(upper.width, lower.width))
            continue;

        if (isSameEdge(upper.y + upper.height, lower.y))
            return { axis, first, second };

        if (isSameEdge(lower.y + lower.height, upper.y))
            return { axis, first: second, second: first };
    }

    return null;
}

/**
 * Merges two boxes that `getBoxMerge` allows into one. The rows of the upper box go above those of the lower box, or
 * the columns of the left box before those of the right box, and the cells along the shared side are divided where
 * either box divides them. The kept box gives the merged box its id, memos and place among its siblings, and takes
 * the link of the other box when it has none. Children, line ends and links of the other box go to the merged box,
 * and lines between the two boxes are removed. A line from one of them to itself stays.
 */
export function mergeBoxes(diagram: Diagram, keptId: string, otherId: string): Diagram {
    const merge = getBoxMerge(diagram, keptId, otherId);

    if (merge === null)
        return diagram;

    const isRow = merge.axis === 'row';
    const orient = (node: DiagramNode) => isRow ? node : transposeNode(node);
    const orientCell = (cell: GridCell): GridCell => isRow ? cell : {
        ...cell,
        row: cell.column,
        column: cell.row,
        rowSpan: cell.columnSpan,
        columnSpan: cell.rowSpan,
    };
    const upper = orient(merge.first);
    const lower = orient(merge.second);
    const upperEdges = getRelativeEdges(upper);
    const lowerEdges = getRelativeEdges(lower);
    const edges: number[] = [];

    for (const edge of [...upperEdges, ...lowerEdges].sort((first, second) => first - second)) {
        if (edges.length === 0 || !isSameEdge(edges[edges.length - 1], edge))
            edges.push(edge);
    }

    const placeCells = (node: DiagramNode, nodeEdges: number[], rowOffset: number): GridCell[] => {
        const toColumn = (index: number) => edges.findIndex((edge) => isSameEdge(edge, nodeEdges[index]));
        return node.cells.map((cell) => {
            const column = toColumn(cell.column);
            const columnSpan = toColumn(cell.column + cell.columnSpan) - column;
            return orientCell({ ...cell, row: cell.row + rowOffset, column, columnSpan });
        });
    };
    // The cells that each box's cells became, by the index of the old cell.
    const placedCells = new Map([
        [merge.first.id, placeCells(upper, upperEdges, 0)],
        [merge.second.id, placeCells(lower, lowerEdges, upper.rowLines.length + 1)],
    ]);
    const kept = merge.first.id === keptId ? merge.first : merge.second;
    const other = kept === merge.first ? merge.second : merge.first;
    const isOwnLink = (value: string) => value === `#${kept.id}` || value === `#${other.id}`;
    const oriented: DiagramNode = {
        ...orient(kept),
        x: upper.x,
        y: upper.y,
        width: upper.width,
        height: upper.height + lower.height,
        columnLines: edges.slice(1, -1),
        rowLines: [...upper.rowLines, upper.height, ...lower.rowLines.map((line) => line + upper.height)],
    };
    const merged: DiagramNode = {
        ...(isRow ? oriented : transposeNode(oriented)),
        cells: [...placedCells.get(merge.first.id)!, ...placedCells.get(merge.second.id)!].sort(compareCells),
        link: [kept.link, other.link].find((value) => value !== '' && !isOwnLink(value)) ?? '',
    };
    const sources = new Map([[merge.first.id, merge.first], [merge.second.id, merge.second]]);
    const getPlacedCell = (source: DiagramNode, index: number) => placedCells.get(source.id)![index];

    // A line between the two boxes would join the merged box to itself.
    const lines = diagram.lines.filter(({ start, end }) => {
        return start.nodeId === end.nodeId || !sources.has(start.nodeId ?? '') || !sources.has(end.nodeId ?? '');
    });
    const ends = lines.flatMap((line) => [line.start, line.end]).filter((end) => sources.has(end.nodeId ?? ''));
    const endCells = ends.map((end) => {
        const source = sources.get(end.nodeId!)!;
        return getPlacedCell(source, resolveEndCell(source, end));
    });
    const endPoints = ends.map((end) => getEndPoint(sources.get(end.nodeId!)!, end));
    let next = moveLineEnds({ ...diagram, lines }, merged, ends, endCells, endPoints);
    next = {
        ...next,
        nodes: next.nodes.filter((node) => node.id !== other.id).map((node) => {
            if (node.id === kept.id)
                return merged;

            const source = node.parentId === null ? undefined : sources.get(node.parentId);
            const nodeLink = node.link === `#${other.id}` ? `#${kept.id}` : node.link;

            if (source === undefined)
                return nodeLink === node.link ? node : { ...node, link: nodeLink };

            const cell = getPlacedCell(source, getChildCellIndex(source, node));
            return { ...node, parentId: kept.id, parentCell: { row: cell.row, column: cell.column }, link: nodeLink };
        }),
        lines: next.lines.map((line) => {
            const start = line.start.nodeId === other.id ? { ...line.start, nodeId: kept.id } : line.start;
            const end = line.end.nodeId === other.id ? { ...line.end, nodeId: kept.id } : line.end;
            return start === line.start && end === line.end ? line : { ...line, start, end };
        }),
    };
    return growContainers(next, [kept.id]);
}

// Separating boxes

/** Whether `separateGridLines` can take the rows or columns from `start` to `end` out of a box. */
export function canSeparateGridLines(node: DiagramNode, axis: GridAxis, start: number, end: number): boolean {
    const oriented = axis === 'row' ? node : transposeNode(node);
    const count = getRowCount(oriented);

    if (node.type !== 'box' || start < 0 || end > count || end <= start || end - start >= count)
        return false;

    // A merged cell across a cut would belong to both boxes.
    return oriented.cells.every((cell) => {
        return [start, end].every((cut) => cell.row >= cut || cell.row + cell.rowSpan <= cut);
    });
}

/**
 * Takes the rows or columns from `start` to `end` out of a box into a new box in the same place, so that
 * `mergeBoxes` can join them back. When they are in the middle, the rows or columns after them become a box too. The
 * first part left keeps the box's id, memos, link and the links to it; the new boxes have no memos and come right after
 * it among its siblings. Children and line ends go with their cells. Returns the changed diagram and the id of the box
 * made of the taken rows or columns, or `null` when `canSeparateGridLines` does not allow it.
 */
export function separateGridLines(
    diagram: Diagram,
    nodeId: string,
    axis: GridAxis,
    start: number,
    end: number,
): { diagram: Diagram; nodeId: string } | null {
    const node = diagram.nodes.find((candidate) => candidate.id === nodeId);

    if (node === undefined || !canSeparateGridLines(node, axis, start, end))
        return null;

    const isRow = axis === 'row';
    const oriented = isRow ? node : transposeNode(node);
    const edges = [0, ...oriented.rowLines, oriented.height];
    const bands = [[0, start], [start, end], [end, getRowCount(oriented)]].filter(([first, last]) => first < last);
    const keptBand = bands.find(([first]) => first !== start)!;
    // The part that each cell goes to, and its index among the cells of that part.
    const cellParts = new Map<number, { part: DiagramNode; index: number }>();
    const parts = bands.map(([first, last]) => {
        const top = edges[first];
        const indexes = [...oriented.cells.keys()].filter((index) => {
            return oriented.cells[index].row >= first && oriented.cells[index].row < last;
        });
        const isKept = first === keptBand[0];
        const piece: DiagramNode = {
            ...oriented,
            id: isKept ? node.id : createId(),
            y: oriented.y + top,
            height: edges[last] - top,
            rowLines: oriented.rowLines.slice(first, last - 1).map((line) => line - top),
            cells: indexes.map((index) => ({ ...oriented.cells[index], row: oriented.cells[index].row - first })),
            summary: isKept ? node.summary : '',
            detail: isKept ? node.detail : '',
            link: isKept ? node.link : '',
        };
        const part = compactGrid(isRow ? piece : transposeNode(piece));

        for (const [partIndex, index] of indexes.entries())
            cellParts.set(index, { part, index: partIndex });

        return part;
    });
    const getCellRef = (index: number) => {
        const { part, index: partIndex } = cellParts.get(index)!;
        const { row, column } = part.cells[partIndex];
        return { nodeId: part.id, cell: { row, column } };
    };
    const moveEnd = (lineEnd: LineEnd): LineEnd => {
        if (lineEnd.nodeId !== node.id)
            return lineEnd;

        return { ...lineEnd, ...getCellRef(resolveEndCell(node, lineEnd)) };
    };
    const nodes = diagram.nodes.flatMap((candidate) => {
        if (candidate.id === node.id)
            return parts.filter((part) => part.id === node.id).concat(parts.filter((part) => part.id !== node.id));

        if (candidate.parentId !== node.id)
            return [candidate];

        const { nodeId: parentId, cell: parentCell } = getCellRef(getChildCellIndex(node, candidate));
        return [{ ...candidate, parentId, parentCell }];
    });
    const lines = diagram.lines.map((line) => {
        const [lineStart, lineEnd] = [moveEnd(line.start), moveEnd(line.end)];
        return lineStart === line.start && lineEnd === line.end ? line : { ...line, start: lineStart, end: lineEnd };
    });
    return { diagram: { ...diagram, nodes, lines }, nodeId: parts[bands.findIndex(([first]) => first === start)].id };
}
