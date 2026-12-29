import { growParentsOf } from '../model/containment';
import { removeItems, updateNode } from '../model/diagram';
import { getCellIndexAtPosition, getColumnCount, getRowCount } from '../model/grid';
import { getMovableLines, insertGridLine, removeGridLines, reorderGridLines } from '../model/gridEditing';
import { getCellSides, resolveEndCell } from '../model/lineCells';
import { getTextRuns, PLAIN_STYLE, withTextRuns } from '../model/richText';
import type { Diagram, DiagramLine, DiagramNode, GridCell, LineEnd } from '../model/types';
import { getColumnNames, insertColumn, moveColumn, removeColumn, renameColumn, type CsvTable } from './csv';
import { describesColumns, getColumnName, getSchemaRows } from './relations';

// Changes to the columns of a table, and the same changes to the rows of the box that describes them.

export type ColumnChange =
    /** Adds a column before the column at `index`, or after the last one when `index` is the column count. */
    | { kind: 'insert'; index: number; name: string }
    | { kind: 'rename'; index: number; name: string }
    | { kind: 'remove'; index: number }
    /** Moves the column at `from` so that it stands at the index `to`. */
    | { kind: 'move'; from: number; to: number };

export interface BoxChange {
    diagram: Diagram;
    /** Lines that go with the removed row of the box, because they would point at another column without it. */
    removedLines: DiagramLine[];
    /** Why the box stays as it is, or `null` for a box that changes. */
    keptBecause: 'other-rows' | 'no-row' | 'same-order' | 'merged-cells' | null;
}

export function changeColumns(table: CsvTable, change: ColumnChange): CsvTable {
    switch (change.kind) {
        case 'insert':
            return insertColumn(table, change.index, change.name);

        case 'rename':
            return renameColumn(table, change.index, change.name);

        case 'remove':
            return removeColumn(table, change.index);

        case 'move':
            return moveColumn(table, change.from, change.to);
    }
}

/** Changes the rows of a box as the columns of its table change. `table` is the table before the change. */
export function changeBox(diagram: Diagram, nodeId: string, table: CsvTable, change: ColumnChange): BoxChange {
    const keep = (keptBecause: BoxChange['keptBecause']): BoxChange => ({ diagram, removedLines: [], keptBecause });
    const node = diagram.nodes.find((candidate) => candidate.id === nodeId);
    const schema = node === undefined ? [] : getSchemaRows(diagram, node);

    if (node === undefined || !describesColumns(schema, table))
        return keep('other-rows');

    const names = getColumnNames(table);
    const rows = names.map((name) => schema.find((candidate) => candidate.name === name)?.row);
    const getRowEnd = (row: number): number => row + node.cells[getCellIndexAtPosition(node, row, 0)].rowSpan;

    /**
     * Row of the box before which a column between two others stands, with the row of the column next to it. Columns
     * that the box leaves out do not count.
     */
    const findPlace = (
        before: (number | undefined)[],
        after: (number | undefined)[],
    ): { place: number; neighbor: number } => {
        const previous = before.filter((row) => row !== undefined).at(-1);

        if (previous !== undefined)
            return { place: getRowEnd(previous), neighbor: getRowEnd(previous) - 1 };

        const next = after.find((row) => row !== undefined)!;
        return { place: next, neighbor: next };
    };

    if (change.kind === 'insert') {
        const { place, neighbor } = findPlace(rows.slice(0, change.index), rows.slice(change.index));
        const next = insertBoxRow(diagram, node, place, neighbor, change.name);
        return next === null ? keep('merged-cells') : { diagram: next, removedLines: [], keptBecause: null };
    }

    const row = rows[change.kind === 'move' ? change.from : change.index];

    if (row === undefined)
        return keep('no-row');

    switch (change.kind) {
        case 'rename':
            return { diagram: renameBoxRow(diagram, node, row, change.name), removedLines: [], keptBecause: null };

        case 'remove': {
            const removedLines = findLinesInRows(diagram, node, row, getRowEnd(row));
            const detached = removeItems(diagram, [], removedLines.map((line) => line.id));
            const next = removeGridLines(detached, nodeId, 'row', row, getRowEnd(row));
            return next === detached ? keep('merged-cells') : { diagram: next, removedLines, keptBecause: null };
        }

        case 'move': {
            const others = rows.filter((_, index) => index !== change.from);
            const { place } = findPlace(others.slice(0, change.to), others.slice(change.to));
            const rowEnd = getRowEnd(row);
            const to = place > row ? place - (rowEnd - row) : place;

            if (to === row)
                return keep('same-order');

            const range = { row, rowEnd, column: 0, columnEnd: getColumnCount(node) };
            const lines = getMovableLines(node, range, 'row');

            if (lines === null || !lines.targets.includes(to))
                return keep('merged-cells');

            const size = rowEnd - row;
            const moved = keepEndRows(diagram, reorderGridLines(diagram, nodeId, lines, to), node, (candidate) => {
                if (candidate >= row && candidate < rowEnd)
                    return candidate - row + to;

                const rest = candidate < row ? candidate : candidate - size;
                return rest < to ? rest : rest + size;
            });
            return { diagram: moved, removedLines: [], keptBecause: null };
        }
    }
}

/** Lines that attach to the given rows of a box and to no other. */
function findLinesInRows(diagram: Diagram, node: DiagramNode, row: number, rowEnd: number): DiagramLine[] {
    const isInRows = (end: LineEnd): boolean => {
        if (end.nodeId !== node.id)
            return false;

        const cell = node.cells[resolveEndCell(node, end)];
        return cell.row >= row && cell.row + cell.rowSpan <= rowEnd;
    };
    return diagram.lines.filter((line) => isInRows(line.start) || isInRows(line.end));
}

/** Changes the name in the first cell of a row. A mark of a reference and the styles of the text stay. */
function renameBoxRow(diagram: Diagram, node: DiagramNode, row: number, name: string): Diagram {
    const cell = node.cells[getCellIndexAtPosition(node, row, 0)];
    const oldName = getColumnName(cell.text);
    const start = cell.text.indexOf(oldName);
    const end = start + oldName.length;
    let runEnd = 0;
    const runs = getTextRuns(cell).map((run) => {
        const runStart = runEnd;
        runEnd += run.text.length;

        if (runEnd <= start || runStart >= end)
            return run;

        // The new name takes the style of the first piece of the old one.
        const added = runStart <= start ? name : '';
        const text = run.text.slice(0, Math.max(0, start - runStart)) + added + run.text.slice(end - runStart);
        return { ...run, text };
    });
    const renamed = withTextRuns(cell, runs);
    return updateNode(diagram, node.id, { cells: node.cells.map((other) => (other === cell ? renamed : other)) });
}

/**
 * Adds a row with a name before the row at `place`. It looks as the row `neighbor` does and is as high, and the box
 * grows by it, so that the other rows keep their heights.
 */
function insertBoxRow(
    diagram: Diagram,
    node: DiagramNode,
    place: number,
    neighbor: number,
    name: string,
): Diagram | null {
    const divided = insertGridLine(diagram, node.id, 'row', place);
    const box = divided.nodes.find((candidate) => candidate.id === node.id)!;
    const getRow = (row: number): number => (row >= place ? row + 1 : row);

    if (getRowCount(box) !== getRowCount(node) + 1 || !box.cells.some((cell) => isNewCell(cell) && cell.column === 0))
        return null;

    const cells = box.cells.map((cell): GridCell => {
        if (!isNewCell(cell))
            return cell;

        const model = box.cells[getCellIndexAtPosition(box, getRow(neighbor), cell.column)];
        const { row, column, rowSpan, columnSpan } = cell;
        const next = { ...model, ...PLAIN_STYLE, row, column, rowSpan, columnSpan, text: column === 0 ? name : '' };
        delete next.runs;
        delete next.picture;
        return next;
    });

    // Shapes inside the box moved along with its divided rows, so those rows stay as they are.
    if (diagram.nodes.some((child) => child.parentId === node.id))
        return keepEndRows(diagram, updateNode(divided, node.id, { cells }), node, getRow);

    const edges = [0, ...node.rowLines, node.height];
    const height = edges[neighbor + 1] - edges[neighbor];
    const nextEdges = [...edges.slice(0, place + 1), ...edges.slice(place).map((edge) => edge + height)];
    const resized = updateNode(divided, node.id, {
        cells,
        height: node.height + height,
        rowLines: nextEdges.slice(1, -1),
    });

    // Every row has its old height again, so line ends stay where they were on their cells.
    const lines = resized.lines.map((line, index): DiagramLine => {
        const { start, end } = diagram.lines[index];
        return { ...line, start: { ...start, cell: line.start.cell }, end: { ...end, cell: line.end.cell } };
    });
    return growParentsOf(keepEndRows(diagram, { ...resized, lines }, node, getRow), [node.id]);

    function isNewCell(cell: GridCell): boolean {
        return cell.row === place && cell.rowSpan === 1;
    }
}

/**
 * Keeps the line ends of a box on their rows after rows were added or moved, because the row tells which column a line
 * means. An end that would leave its row to stay on its side, as at the bottom of the box, picks its side anew instead.
 * `getRow` gives the new place of a row.
 */
function keepEndRows(before: Diagram, after: Diagram, node: DiagramNode, getRow: (row: number) => number): Diagram {
    const box = after.nodes.find((candidate) => candidate.id === node.id)!;
    const keepRow = (oldEnd: LineEnd, end: LineEnd): LineEnd => {
        if (end.nodeId !== node.id)
            return end;

        const oldCell = node.cells[resolveEndCell(node, oldEnd)];
        const row = getRow(oldCell.row);

        if (end.cell?.row === row && end.cell.column === oldCell.column)
            return end;

        const cell = box.cells[getCellIndexAtPosition(box, row, oldCell.column)];
        const column = getCellSides(box, cell).length > 0 ? cell.column : 0;
        const next: LineEnd = { ...end, cell: { row, column } };
        delete next.side;
        delete next.position;
        return next;
    };
    const lines = after.lines.map((line, index): DiagramLine => {
        const old = before.lines[index];
        return { ...line, start: keepRow(old.start, line.start), end: keepRow(old.end, line.end) };
    });
    return { ...after, lines };
}
