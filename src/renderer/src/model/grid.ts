import { DEFAULT_NODE_FILLS, DEFAULT_NODE_FONT_SIZES, FONT_SIZE, TITLE_HEIGHT } from './constants';
import { getCenter } from './geometry';
import {
    DEFAULT_LINE_SPACING,
    DEFAULT_TEXT_ALIGNS,
    DEFAULT_VERTICAL_ALIGN,
    PLAIN_STYLE,
} from './richText';
import type { CellRef, DiagramNode, GridCell, NodeType, Point, Rect } from './types';

// The grid of cells inside a node. The lines between columns and rows are distances from the node's top left, so a
// node that moves keeps its grid, and resizing a node from its right or bottom edge changes only its last column or
// row.

/** Part of a node's border or of a line between its cells, measured from the node's top left. */
export interface BorderSegment {
    /** A column line runs from top to bottom, and a row line from left to right. */
    axis: 'column' | 'row';
    /** Distance of the line from the node's left edge for a column line, or from its top edge for a row line. */
    offset: number;
    from: number;
    to: number;
    dashed: boolean;
}

/** Block of whole grid positions. The end row and column are not part of it. */
export interface CellRange {
    row: number;
    column: number;
    rowEnd: number;
    columnEnd: number;
}

export function createCell(
    row: number,
    column: number,
    text = '',
    fill = DEFAULT_NODE_FILLS.box,
    dashed = false,
): GridCell {
    return {
        row,
        column,
        rowSpan: 1,
        columnSpan: 1,
        text,
        ...PLAIN_STYLE,
        align: DEFAULT_TEXT_ALIGNS.box,
        verticalAlign: DEFAULT_VERTICAL_ALIGN,
        fontSize: FONT_SIZE,
        lineSpacing: DEFAULT_LINE_SPACING,
        fill,
        dashed,
    };
}

/** The only cell of a new node without a grid. */
export function createSingleCell(type: NodeType, text: string): GridCell[] {
    return [{
        ...createCell(0, 0, text, DEFAULT_NODE_FILLS[type]),
        align: DEFAULT_TEXT_ALIGNS[type],
        fontSize: DEFAULT_NODE_FONT_SIZES[type],
    }];
}

/** What decides the grid of a node. */
export type GridShape = Pick<DiagramNode, 'width' | 'height' | 'columnLines' | 'rowLines' | 'cells'>;

export function getColumnCount(node: Pick<DiagramNode, 'columnLines'>): number {
    return node.columnLines.length + 1;
}

export function getRowCount(node: Pick<DiagramNode, 'rowLines'>): number {
    return node.rowLines.length + 1;
}

/** Whether the node has more than one cell. */
export function hasGrid(node: DiagramNode): boolean {
    return node.cells.length > 1;
}

/** Canvas x of every column edge, from the left edge of the node to its right edge. */
export function getColumnEdges(node: DiagramNode): number[] {
    return [node.x, ...node.columnLines.map((offset) => node.x + offset), node.x + node.width];
}

/** Canvas y of every row edge, from the top edge of the node to its bottom edge. */
export function getRowEdges(node: DiagramNode): number[] {
    return [node.y, ...node.rowLines.map((offset) => node.y + offset), node.y + node.height];
}

export function getCellRect(node: DiagramNode, cell: GridCell): Rect {
    const columns = getColumnEdges(node);
    const rows = getRowEdges(node);
    const x = columns[cell.column];
    const y = rows[cell.row];
    return { x, y, width: columns[cell.column + cell.columnSpan] - x, height: rows[cell.row + cell.rowSpan] - y };
}

export function isSameCell(first: CellRef, second: CellRef): boolean {
    return first.row === second.row && first.column === second.column;
}

/** Index of the cell whose top left is the given position, or -1. */
export function findCellIndex(node: DiagramNode, ref: CellRef): number {
    return node.cells.findIndex((cell) => isSameCell(cell, ref));
}

/** Index of the cell that covers a grid position. */
export function getCellIndexAtPosition(node: DiagramNode, row: number, column: number): number {
    return node.cells.findIndex((cell) => row >= cell.row && row < cell.row + cell.rowSpan
        && column >= cell.column && column < cell.column + cell.columnSpan);
}

/** Index of the cell under a canvas point. A point outside the node counts as being in the nearest cell. */
export function getCellIndexAt(node: DiagramNode, point: Point): number {
    const findSpan = (edges: number[], value: number): number => {
        let index = 0;

        while (index < edges.length - 2 && value >= edges[index + 1])
            index++;

        return index;
    };

    const index = getCellIndexAtPosition(
        node,
        findSpan(getRowEdges(node), point.y),
        findSpan(getColumnEdges(node), point.x),
    );
    return Math.max(0, index);
}

/** Index of the container's cell that holds a child: the recorded cell, or the cell under the child's center. */
export function getChildCellIndex(container: DiagramNode, child: DiagramNode): number {
    const index = child.parentCell === undefined ? -1 : findCellIndex(container, child.parentCell);
    return index >= 0 ? index : getCellIndexAt(container, getCenter(child));
}

/**
 * The border of a node and the lines between its cells, each split where its style changes. A line is dashed only
 * when the cells on both sides of it are dashed, and a merged cell has no line inside it.
 */
export function getBorderSegments(node: DiagramNode): BorderSegment[] {
    const columns = getRelativeEdges(node.columnLines, node.width);
    const rows = getRelativeEdges(node.rowLines, node.height);
    const segments: BorderSegment[] = [];

    const getCell = (row: number, column: number): GridCell | undefined => {
        return row < 0 || column < 0 || row >= rows.length - 1 || column >= columns.length - 1
            ? undefined
            : node.cells[getCellIndexAtPosition(node, row, column)];
    };

    const addLines = (
        axis: BorderSegment['axis'],
        lines: number[],
        bands: number[],
        getSides: (line: number, band: number) => (GridCell | undefined)[],
    ): void => {
        for (const [line, offset] of lines.entries()) {
            let current: BorderSegment | null = null;

            for (let band = 0; band < bands.length - 1; band++) {
                const [before, after] = getSides(line, band);

                if (before === after) {
                    current = null;
                    continue;
                }

                const dashed = (before?.dashed ?? true) && (after?.dashed ?? true);

                if (current !== null && current.dashed === dashed) {
                    current.to = bands[band + 1];
                    continue;
                }

                current = { axis, offset, from: bands[band], to: bands[band + 1], dashed };
                segments.push(current);
            }
        }
    };

    addLines('column', columns, rows, (line, band) => [getCell(band, line - 1), getCell(band, line)]);
    addLines('row', rows, columns, (line, band) => [getCell(line - 1, band), getCell(line, band)]);
    return segments;
}

function getRelativeEdges(lines: number[], length: number): number[] {
    return [0, ...lines, length];
}

/** The node mirrored across its diagonal, so that its rows become columns. Mirroring it again restores it. */
export function transposeNode(node: DiagramNode): DiagramNode {
    return {
        ...node,
        x: node.y,
        y: node.x,
        width: node.height,
        height: node.width,
        columnLines: node.rowLines,
        rowLines: node.columnLines,
        cells: node.cells.map((cell) => ({
            ...cell,
            row: cell.column,
            column: cell.row,
            rowSpan: cell.columnSpan,
            columnSpan: cell.rowSpan,
        })),
    };
}

/**
 * Number of name rows at the top of a box, above its last row: rows no higher than the editor's title, each one cell
 * across the box with text and no children. `childCells` are the cells of the box's children.
 */
export function countNameRows(node: DiagramNode, childCells: Iterable<number> = []): number {
    if (node.type !== 'box')
        return 0;

    const edges = getRowEdges(node);
    const occupied = new Set(childCells);
    let count = 0;

    while (count < node.rowLines.length && edges[count + 1] - edges[count] <= TITLE_HEIGHT) {
        const names = node.cells.filter((cell) => cell.row === count);
        const [name] = names;

        if (names.length !== 1 || name.rowSpan !== 1 || name.columnSpan !== getColumnCount(node)
            || name.text.trim() === '' || occupied.has(node.cells.indexOf(name)))
            break;

        count++;
    }

    return count;
}

/** Text that names a node: the text of its first cell in reading order that has any. */
export function getNodeName(node: DiagramNode): string {
    return node.cells.find((cell) => cell.text.trim() !== '')?.text ?? '';
}

export function compareCells(first: CellRef, second: CellRef): number {
    return first.row - second.row || first.column - second.column;
}

/** Smallest block that holds both cells and every merged cell that it cuts into. */
export function getCellRange(node: DiagramNode, first: CellRef, second: CellRef): CellRange {
    const anchor = node.cells[Math.max(0, findCellIndex(node, first))];
    const focus = node.cells[Math.max(0, findCellIndex(node, second))];
    const range: CellRange = {
        row: Math.min(anchor.row, focus.row),
        column: Math.min(anchor.column, focus.column),
        rowEnd: Math.max(anchor.row + anchor.rowSpan, focus.row + focus.rowSpan),
        columnEnd: Math.max(anchor.column + anchor.columnSpan, focus.column + focus.columnSpan),
    };
    let isGrowing = true;

    while (isGrowing) {
        isGrowing = false;

        for (const cell of node.cells) {
            const overlaps = cell.row < range.rowEnd && cell.row + cell.rowSpan > range.row
                && cell.column < range.columnEnd && cell.column + cell.columnSpan > range.column;

            if (!overlaps)
                continue;

            const grown: CellRange = {
                row: Math.min(range.row, cell.row),
                column: Math.min(range.column, cell.column),
                rowEnd: Math.max(range.rowEnd, cell.row + cell.rowSpan),
                columnEnd: Math.max(range.columnEnd, cell.column + cell.columnSpan),
            };

            if (grown.row !== range.row || grown.column !== range.column
                || grown.rowEnd !== range.rowEnd || grown.columnEnd !== range.columnEnd) {
                Object.assign(range, grown);
                isGrowing = true;
            }
        }
    }

    return range;
}

/** Indexes of the cells inside a block. */
export function getCellIndexesInRange(node: DiagramNode, range: CellRange): number[] {
    return node.cells.flatMap((cell, index) => {
        const isInside = cell.row >= range.row && cell.row + cell.rowSpan <= range.rowEnd
            && cell.column >= range.column && cell.column + cell.columnSpan <= range.columnEnd;
        return isInside ? [index] : [];
    });
}

export function getRangeRect(node: DiagramNode, range: CellRange): Rect {
    const columns = getColumnEdges(node);
    const rows = getRowEdges(node);
    return {
        x: columns[range.column],
        y: rows[range.row],
        width: columns[range.columnEnd] - columns[range.column],
        height: rows[range.rowEnd] - rows[range.row],
    };
}

/** Whether the cells cover every grid position exactly once and the lines are in increasing order inside the node. */
export function isValidGrid(node: GridShape): boolean {
    const isIncreasing = (lines: number[], length: number): boolean => {
        return lines.every((value, index) => value > (index === 0 ? 0 : lines[index - 1]) && value < length);
    };

    if (!isIncreasing(node.columnLines, node.width) || !isIncreasing(node.rowLines, node.height))
        return false;

    const rowCount = getRowCount(node);
    const columnCount = getColumnCount(node);
    const covered = new Set<number>();

    for (const cell of node.cells) {
        const isInside = cell.row >= 0 && cell.column >= 0 && cell.rowSpan >= 1 && cell.columnSpan >= 1
            && cell.row + cell.rowSpan <= rowCount && cell.column + cell.columnSpan <= columnCount;

        if (!isInside)
            return false;

        for (let row = cell.row; row < cell.row + cell.rowSpan; row++) {
            for (let column = cell.column; column < cell.column + cell.columnSpan; column++) {
                const key = row * columnCount + column;

                if (covered.has(key))
                    return false;

                covered.add(key);
            }
        }
    }

    return covered.size === rowCount * columnCount;
}

/**
 * Removes the lines that no cell starts at, which a merge or a removal leaves behind, and renumbers the cells.
 * The cells keep their order, so an index into the cells still names the same cell.
 */
export function compactGrid(node: DiagramNode): DiagramNode {
    const usedColumns = new Set(node.cells.map((cell) => cell.column));
    const usedRows = new Set(node.cells.map((cell) => cell.row));
    const keptColumnLines = node.columnLines.filter((_, index) => usedColumns.has(index + 1));
    const keptRowLines = node.rowLines.filter((_, index) => usedRows.has(index + 1));

    if (keptColumnLines.length === node.columnLines.length && keptRowLines.length === node.rowLines.length)
        return node;

    // A position moves back by the number of removed lines before it.
    const remap = (lines: number[], used: Set<number>) => {
        const map: number[] = [0];

        for (let index = 1; index <= lines.length + 1; index++)
            map.push(map[index - 1] + (index > lines.length || used.has(index) ? 1 : 0));

        return map;
    };
    const columnMap = remap(node.columnLines, usedColumns);
    const rowMap = remap(node.rowLines, usedRows);

    return {
        ...node,
        columnLines: keptColumnLines,
        rowLines: keptRowLines,
        cells: node.cells.map((cell) => ({
            ...cell,
            row: rowMap[cell.row],
            column: columnMap[cell.column],
            rowSpan: rowMap[cell.row + cell.rowSpan] - rowMap[cell.row],
            columnSpan: columnMap[cell.column + cell.columnSpan] - columnMap[cell.column],
        })),
    };
}
