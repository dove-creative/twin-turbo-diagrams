// Table of a CSV file. It keeps every cell as the file writes it, so that saving an edit changes only the edited cells
// and leaves the rest of the file as it was, down to its quotes, line ends and empty lines.

export interface CsvCell {
    /** Value of the cell, with `\n` for each line break in it. */
    text: string;
    /** The cell as the file writes it, with its quotes. */
    raw: string;
}

export interface CsvRow {
    cells: CsvCell[];
    /** Empty lines above the row, with their line ends. */
    lead: string;
    /** Line end after the row, or an empty string for a last row without one. */
    end: string;
}

export interface CsvTable {
    hasByteOrderMark: boolean;
    /** Line end of new rows, which is the first one in the file. */
    lineEnd: string;
    /** Whether the last row ends with a line end. */
    endsWithLineEnd: boolean;
    header: CsvRow;
    rows: CsvRow[];
    /** Empty lines below the last row. */
    tail: string;
}

/** Why the text of a file is no table. Lines count from 1. */
export type CsvProblem =
    | { kind: 'empty' }
    | { kind: 'open-quote'; line: number }
    | { kind: 'cell-count'; line: number; expected: number; actual: number };

export type CsvResult = { table: CsvTable; problem: null } | { table: null; problem: CsvProblem };

const BYTE_ORDER_MARK = '\uFEFF';

/** The items without `removed` of them from `index` on, and with others in their place. */
function splice<T>(items: readonly T[], index: number, removed: number, ...added: T[]): T[] {
    return [...items.slice(0, index), ...added, ...items.slice(index + removed)];
}

/** The items with one of them moved so that it stands at the index `to`. */
function move<T>(items: readonly T[], from: number, to: number): T[] {
    return splice(splice(items, from, 1), to, 0, items[from]);
}

// Reading and writing

export function parseCsv(content: string): CsvResult {
    const hasByteOrderMark = content.startsWith(BYTE_ORDER_MARK);
    const text = hasByteOrderMark ? content.slice(1) : content;
    const rows: CsvRow[] = [];
    let lead = '';
    let position = 0;
    let line = 1;

    while (position < text.length) {
        const emptyLine = /^[ \t]*(\r?\n|$)/.exec(text.slice(position, getLineLimit(text, position)));

        if (emptyLine !== null) {
            lead += emptyLine[0];
            position += emptyLine[0].length;
            line++;
            continue;
        }

        const row = readRow(text, position);

        if (row === null)
            return { table: null, problem: { kind: 'open-quote', line } };

        const expected = rows[0]?.cells.length ?? row.cells.length;

        if (row.cells.length !== expected) {
            const actual = row.cells.length;
            return { table: null, problem: { kind: 'cell-count', line, expected, actual } };
        }

        rows.push({ cells: row.cells, lead, end: row.end });
        lead = '';
        line += text.slice(position, row.position).split('\n').length - 1;
        position = row.position;
    }

    const [header, ...records] = rows;

    if (header === undefined)
        return { table: null, problem: { kind: 'empty' } };

    return {
        table: {
            hasByteOrderMark,
            lineEnd: header.end === '' ? '\n' : header.end,
            endsWithLineEnd: rows[rows.length - 1].end !== '',
            header,
            rows: records,
            tail: lead,
        },
        problem: null,
    };
}

/** End of the line at `position`, past its line end. */
function getLineLimit(text: string, position: number): number {
    const end = text.indexOf('\n', position);
    return end < 0 ? text.length : end + 1;
}

/** Reads the row at `start` and tells where the next one starts, or returns `null` for a quote that does not end. */
function readRow(text: string, start: number): { cells: CsvCell[]; end: string; position: number } | null {
    const cells: CsvCell[] = [];
    let position = start;

    while (true) {
        const cellStart = position;
        let value = '';

        if (text[position] === '"') {
            position++;

            while (text[position] !== '"' || text[position + 1] === '"') {
                if (position >= text.length)
                    return null;

                value += text[position];
                position += text[position] === '"' ? 2 : 1;
            }

            position++;
        }

        // Text after a closing quote belongs to the cell as well.
        while (position < text.length && text[position] !== ',' && getLineEnd(text, position) === '') {
            value += text[position];
            position++;
        }

        cells.push({ text: value.replaceAll('\r\n', '\n'), raw: text.slice(cellStart, position) });

        if (text[position] === ',') {
            position++;
            continue;
        }

        const end = getLineEnd(text, position);
        return { cells, end, position: position + end.length };
    }
}

function getLineEnd(text: string, position: number): string {
    if (text[position] === '\n')
        return '\n';

    return text[position] === '\r' && text[position + 1] === '\n' ? '\r\n' : '';
}

export function formatCsv(table: CsvTable): string {
    const rows = [table.header, ...table.rows];
    const lines = rows.map((row, index) => {
        const isLast = index === rows.length - 1;
        const end = isLast && !table.endsWithLineEnd ? '' : row.end || table.lineEnd;
        return row.lead + row.cells.map((cell) => cell.raw).join(',') + end;
    });
    return (table.hasByteOrderMark ? BYTE_ORDER_MARK : '') + lines.join('') + table.tail;
}

/** A cell with quotes only where its text needs them. */
function createCell(text: string, table: CsvTable): CsvCell {
    const value = text.replaceAll('\r\n', '\n');
    // The only cell of a row needs quotes when it is empty, because an empty line is no row.
    const needsQuotes = /[",\r\n]/.test(value) || (value.trim() === '' && table.header.cells.length === 1);
    const raw = needsQuotes ? `"${value.replaceAll('"', '""').replaceAll('\n', table.lineEnd)}"` : value;
    return { text: value, raw };
}

// Reading a table

export function getColumnNames(table: CsvTable): string[] {
    return table.header.cells.map((cell) => cell.text.trim());
}

/** Index of the column with a name, or -1. */
export function findColumn(table: CsvTable, name: string): number {
    return getColumnNames(table).indexOf(name);
}

/** Value of a cell without the spaces around it, as programs compare it. */
export function getValue(table: CsvTable, row: number, column: number): string {
    return table.rows[row]?.cells[column]?.text.trim() ?? '';
}

// Editing values and rows

export function setCell(table: CsvTable, row: number, column: number, text: string): CsvTable {
    const cell = table.rows[row]?.cells[column];

    if (cell === undefined || cell.text === text)
        return table;

    const cells = splice(table.rows[row].cells, column, 1, createCell(text, table));
    return { ...table, rows: splice(table.rows, row, 1, { ...table.rows[row], cells }) };
}

/** Adds a row before the row at `index`, or after the last one when `index` is the row count. */
export function insertRow(table: CsvTable, index: number, values: string[]): CsvTable {
    const cells = table.header.cells.map((_, column) => createCell(values[column] ?? '', table));
    return { ...table, rows: splice(table.rows, index, 0, { cells, lead: '', end: table.lineEnd }) };
}

export function removeRow(table: CsvTable, index: number): CsvTable {
    return table.rows[index] === undefined ? table : { ...table, rows: splice(table.rows, index, 1) };
}

/** Moves a row so that it stands at the index `to`. */
export function moveRow(table: CsvTable, from: number, to: number): CsvTable {
    if (from === to || table.rows[from] === undefined || table.rows[to] === undefined)
        return table;

    return { ...table, rows: move(table.rows, from, to) };
}

// Editing columns

/** Applies a change to the cells of the header and of every row. */
function mapRows(table: CsvTable, change: (cells: CsvCell[], isHeader: boolean) => CsvCell[]): CsvTable {
    return {
        ...table,
        header: { ...table.header, cells: change(table.header.cells, true) },
        rows: table.rows.map((row) => ({ ...row, cells: change(row.cells, false) })),
    };
}

/** Adds an empty column before the column at `index`, or after the last one when `index` is the column count. */
export function insertColumn(table: CsvTable, index: number, name: string): CsvTable {
    return mapRows(table, (cells, isHeader) => {
        return splice(cells, index, 0, isHeader ? createCell(name, table) : { text: '', raw: '' });
    });
}

export function renameColumn(table: CsvTable, index: number, name: string): CsvTable {
    const cells = splice(table.header.cells, index, 1, createCell(name, table));
    return { ...table, header: { ...table.header, cells } };
}

/** Removes a column. The last column stays. */
export function removeColumn(table: CsvTable, index: number): CsvTable {
    if (table.header.cells.length <= 1)
        return table;

    const next = mapRows(table, (cells) => splice(cells, index, 1));

    // Without its other cell, an empty cell is written with quotes to stay a row.
    return next.header.cells.length > 1
        ? next
        : mapRows(next, (cells) => cells.map((cell) => (cell.raw.trim() === '' ? createCell(cell.text, next) : cell)));
}

/** Moves a column so that it stands at the index `to`. */
export function moveColumn(table: CsvTable, from: number, to: number): CsvTable {
    return from === to ? table : mapRows(table, (cells) => move(cells, from, to));
}
