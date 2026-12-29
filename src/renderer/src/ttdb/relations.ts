import { buildNodeMap } from '../model/diagram';
import { countNameRows, getCellIndexAtPosition, getChildCellIndex, getRowCount } from '../model/grid';
import { resolveEndCell } from '../model/lineCells';
import type { Diagram, DiagramNode, LineEnd } from '../model/types';
import { findColumn, getColumnNames, getValue, type CsvTable } from './csv';

// Meaning of the boxes and lines of an entity-relationship diagram whose boxes link to CSV files. Only this module
// and its neighbors read such meaning. The editor itself records shapes and leaves what they mean to the reader.

/** A row of a box below its name rows, which describes a column of the linked table. */
export interface SchemaRow {
    /** Row of the box's grid. */
    row: number;
    /** Text of the row's first cell without the mark of a reference. */
    name: string;
    /** Whether the mark `(FK)` or `(FK: Table)` follows the name. */
    isReference: boolean;
    /** Name of the table in the mark, or `null` for a mark that leaves it to a line. */
    targetName: string | null;
}

/** A column whose values name the rows of another table. */
export interface Reference {
    column: string;
    /** Box of the table that the column points at. */
    targetId: string;
    targetColumn: string;
}

export type RelationIssue =
    /** The column has the mark `(FK)` without the name of a table, and no line starts at its row. */
    | { kind: 'no-line'; column: string }
    /** A line leads from the column to another table, but the column lacks the mark. */
    | { kind: 'no-mark'; column: string }
    /** The mark or the line of the column leads to something other than a column of a table that can be read. */
    | { kind: 'no-target'; column: string }
    /** No table on the page, or more than one, has the name in the mark. */
    | { kind: 'unknown-table'; column: string }
    /** A line leads from the column to a table other than the one that the mark names. */
    | { kind: 'other-table'; column: string };

export interface Relations {
    references: Reference[];
    issues: RelationIssue[];
}

const REFERENCE_MARK_PATTERN = /\s*\(FK\s*(?::\s*([^()]*?)\s*)?\)$/i;
const TABLE_LINK_PATTERN = /^(?!#|[a-z][a-z0-9+.-]+:).*\.csv$/i;

/** Path of the CSV file that a node links to, or `null` for a node that stands for no table. */
export function getTableLink(node: DiagramNode): string | null {
    const link = node.link.trim();
    return node.type === 'box' && TABLE_LINK_PATTERN.test(link) ? link : null;
}

export function getSchemaRows(diagram: Diagram, node: DiagramNode): SchemaRow[] {
    const childCells = diagram.nodes
        .filter((child) => child.parentId === node.id)
        .map((child) => getChildCellIndex(node, child));
    const rows: SchemaRow[] = [];

    for (let row = countNameRows(node, childCells); row < getRowCount(node); row++) {
        const cell = node.cells[getCellIndexAtPosition(node, row, 0)];
        const text = cell.text.trim();

        // A cell merged over several rows describes one column.
        if (cell.row === row && text !== '') {
            const mark = REFERENCE_MARK_PATTERN.exec(text);
            rows.push({ row, name: getColumnName(text), isReference: mark !== null, targetName: mark?.[1] || null });
        }
    }

    return rows;
}

export function getColumnName(text: string): string {
    return text.trim().replace(REFERENCE_MARK_PATTERN, '');
}

/**
 * Whether the rows of a box describe the columns of its table. Those of a table with a setting in each row describe
 * the rows of the table instead, so that none of them has the name of a column.
 */
export function describesColumns(schema: SchemaRow[], table: CsvTable): boolean {
    const names = getColumnNames(table);
    return schema.some(({ name }) => names.includes(name));
}

/** Columns that only the box or only the table has. */
export function compareColumns(schema: SchemaRow[], table: CsvTable): { onlyInBox: string[]; onlyInTable: string[] } {
    if (!describesColumns(schema, table))
        return { onlyInBox: [], onlyInTable: [] };

    const names = getColumnNames(table);
    const described = schema.map(({ name }) => name);
    return {
        onlyInBox: described.filter((name) => !names.includes(name)),
        onlyInTable: names.filter((name) => !described.includes(name)),
    };
}

/** Whether a mark names the table of a box, by the name of its CSV file with or without the extension. */
function hasTableName(node: DiagramNode, name: string): boolean {
    const removeExtension = (file: string): string => file.replace(/\.csv$/i, '').toLowerCase();
    const file = getTableLink(node)?.split(/[\\/]/).at(-1);
    return file !== undefined && removeExtension(file) === removeExtension(name);
}

/** Box of the table that a mark names, or `null` when none or different files have the name. */
function findNamedTable(diagram: Diagram, name: string): DiagramNode | null {
    const nodes = diagram.nodes.filter((node) => hasTableName(node, name));
    return new Set(nodes.map(getTableLink)).size === 1 ? nodes[0] : null;
}

/** Whether a line or a mark leads from the box of one table to that of another. */
function leadsTo(diagram: Diagram, source: DiagramNode, target: DiagramNode): boolean {
    return diagram.lines.some(({ start, end }) => start.nodeId === source.id && end.nodeId === target.id)
        || getSchemaRows(diagram, source).some(({ targetName }) => {
            return targetName !== null && hasTableName(target, targetName);
        });
}

/** Boxes of tables that lines or marks join to a box, in either direction. */
export function getJoinedTables(diagram: Diagram, node: DiagramNode): DiagramNode[] {
    return diagram.nodes.filter((other) => {
        return getTableLink(other) !== null && (leadsTo(diagram, node, other) || leadsTo(diagram, other, node));
    });
}

/** Column whose values a mark without a line means: `Id`, or else the first one. */
function getKeyColumn(table: CsvTable): string {
    const names = getColumnNames(table);
    return names.find((name) => name.toLowerCase() === 'id') ?? names[0];
}

/**
 * Reads which columns of a box's table point at other tables. A column does so when the mark of its row names the
 * table, as in `(FK: Character)`, or when its row has the mark `(FK)` and a line leads from it to a row of another
 * table's box. `getTable` gives the table of a box, `null` when its file cannot
 * be read, or `undefined` while it is being read, which tells nothing yet.
 */
export function readRelations(
    diagram: Diagram,
    node: DiagramNode,
    getTable: (node: DiagramNode) => CsvTable | null | undefined,
): Relations {
    const table = getTable(node);
    const schema = getSchemaRows(diagram, node);
    const references: Reference[] = [];
    const issues: RelationIssue[] = [];

    if (!table || !describesColumns(schema, table))
        return { references, issues };

    const nodeMap = buildNodeMap(diagram);
    const names = getColumnNames(table);

    for (const { row, name, isReference, targetName: markedName } of schema) {
        if (!names.includes(name))
            continue;

        const lines = diagram.lines.filter(({ start }) => start.nodeId === node.id && getEndRow(node, start) === row);
        let isPending = false;
        const found = lines.flatMap((line): Reference[] => {
            const target = nodeMap.get(line.end.nodeId ?? '');
            const targetTable = target === undefined || getTableLink(target) === null ? null : getTable(target);
            isPending ||= targetTable === undefined;

            if (target === undefined || !targetTable)
                return [];

            const targetRow = getEndRow(target, line.end);
            const targetName = getSchemaRows(diagram, target).find((candidate) => candidate.row === targetRow)?.name;
            return targetName === undefined || findColumn(targetTable, targetName) < 0
                ? []
                : [{ column: name, targetId: target.id, targetColumn: targetName }];
        });

        if (markedName !== null) {
            const drawn = found.find(({ targetId }) => hasTableName(nodeMap.get(targetId)!, markedName));
            const target = findNamedTable(diagram, markedName);
            const targetTable = target === null ? null : getTable(target);

            // A line to the same table may mean another column than the usual one.
            if (drawn !== undefined)
                references.push(drawn);
            else if (target === null)
                issues.push({ kind: 'unknown-table', column: name });
            else if (targetTable === null)
                issues.push({ kind: 'no-target', column: name });
            else if (targetTable !== undefined) {
                references.push({ column: name, targetId: target.id, targetColumn: getKeyColumn(targetTable) });

                if (found.length > 0)
                    issues.push({ kind: 'other-table', column: name });
            }

            continue;
        }

        if (isReference && found.length > 0)
            references.push(found[0]);
        else if (isReference && !isPending)
            issues.push({ kind: lines.length === 0 ? 'no-line' : 'no-target', column: name });
        else if (!isReference && found.length > 0)
            issues.push({ kind: 'no-mark', column: name });
    }

    return { references, issues };
}

/** First row of the cell that a line end attaches to. */
export function getEndRow(node: DiagramNode, end: LineEnd): number {
    return node.cells[resolveEndCell(node, end)].row;
}

// Rows that a column points at

/** Values that a column may point at with the names of their rows, in the order of the table. */
export type RowNames = Map<string, string>;

/** Column that names the rows of a table: `Name`, or else the first other column with a value that is no number. */
function findNameColumn(table: CsvTable, keyColumn: number): number {
    const names = getColumnNames(table);
    const named = names.findIndex((name, column) => column !== keyColumn && name.toLowerCase() === 'name');

    if (named >= 0)
        return named;

    return names.findIndex((_, column) => column !== keyColumn && table.rows.some((_row, row) => {
        const value = getValue(table, row, column);
        return value !== '' && Number.isNaN(Number(value));
    }));
}

export function getRowNames(table: CsvTable, column: string): RowNames {
    const keyColumn = findColumn(table, column);
    const nameColumn = findNameColumn(table, keyColumn);
    const names: RowNames = new Map();

    for (const row of table.rows.keys()) {
        const key = getValue(table, row, keyColumn);

        if (key !== '' && !names.has(key))
            names.set(key, nameColumn < 0 ? '' : getValue(table, row, nameColumn));
    }

    return names;
}

/** Values of other tables that point at a row. */
export interface RowUse {
    node: DiagramNode;
    column: string;
    count: number;
}

/**
 * Finds the values that would point at no row without the given row of a box's table. `unread` are the boxes that lead
 * to this one and whose tables cannot be read.
 */
export function findRowUses(
    diagram: Diagram,
    node: DiagramNode,
    row: number,
    getTable: (node: DiagramNode) => CsvTable | null | undefined,
): { uses: RowUse[]; unread: DiagramNode[] } {
    const table = getTable(node);
    const uses: RowUse[] = [];
    const unread: DiagramNode[] = [];
    const nodeMap = buildNodeMap(diagram);
    // Several boxes may show one table.
    const isSameTable = (id: string): boolean => getTableLink(nodeMap.get(id)!) === getTableLink(node);

    if (!table)
        return { uses, unread };

    for (const source of getJoinedTables(diagram, node)) {
        const sourceTable = getTable(source);

        if (!sourceTable) {
            if (leadsTo(diagram, source, node))
                unread.push(source);

            continue;
        }

        for (const { column, targetId, targetColumn } of readRelations(diagram, source, getTable).references) {
            const key = findColumn(table, targetColumn);
            const value = getValue(table, row, key);

            // Another row with the same value still takes what points at it.
            if (!isSameTable(targetId) || value === ''
                || table.rows.some((_, other) => other !== row && getValue(table, other, key) === value))
                continue;

            const index = findColumn(sourceTable, column);
            const count = [...sourceTable.rows.keys()].filter((other) => {
                return getValue(sourceTable, other, index) === value && (sourceTable !== table || other !== row);
            }).length;

            if (count > 0)
                uses.push({ node: source, column, count });
        }
    }

    return { uses, unread };
}

/** Number of values in a column that point at no row. An empty value points nowhere on purpose. */
export function countMissing(table: CsvTable, column: string, names: RowNames): number {
    const index = findColumn(table, column);
    return [...table.rows.keys()].filter((row) => {
        const value = getValue(table, row, index);
        return value !== '' && !names.has(value);
    }).length;
}

/**
 * Value to write for what the user typed into a cell that points at another table: a value or the name of one row
 * alone. A number that no row has yet stays as it is, and `null` means that the text names nothing.
 */
export function resolveReference(text: string, names: RowNames): string | null {
    const typed = text.trim();

    if (typed === '' || names.has(typed))
        return typed;

    const matches = [...names].filter(([, name]) => name === typed);

    if (matches.length === 1)
        return matches[0][0];

    return /^\d+$/.test(typed) ? typed : null;
}

/** Rows whose value starts with the typed text or whose name holds it, in the order of the table. */
export function searchRowNames(text: string, names: RowNames): [value: string, name: string][] {
    const typed = text.trim().toLowerCase();
    return [...names].filter(([value, name]) => {
        return value.toLowerCase().startsWith(typed) || name.toLowerCase().includes(typed);
    });
}
