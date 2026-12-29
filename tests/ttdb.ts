import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { DesktopApi, SaveRequest, TableFileResult, UnsavedChoice } from '../src/shared/desktopApi';
import { App } from '../src/renderer/src/App';
import { createLine, createNode } from '../src/renderer/src/model/diagram';
import { createCell, getCellRect, isValidGrid } from '../src/renderer/src/model/grid';
import { resolveEndCell } from '../src/renderer/src/model/lineCells';
import { PLAIN_STYLE } from '../src/renderer/src/model/richText';
import type { Diagram, DiagramLine, DiagramNode, LineSide } from '../src/renderer/src/model/types';
import {
    getDocument, loadDocument, markSaved, setDataTableShown, setSelection, toggleBottomPanel, undo,
    useEditorStore,
} from '../src/renderer/src/store/editorStore';
import { newDocument, settleUnsavedChanges } from '../src/renderer/src/store/fileActions';
import { hasPendingWork } from '../src/renderer/src/store/pendingWork';
import {
    findColumn, formatCsv, getColumnNames, insertColumn, insertRow, moveColumn, moveRow, parseCsv, removeColumn,
    removeRow, renameColumn, setCell, type CsvTable,
} from '../src/renderer/src/ttdb/csv';
import {
    compareColumns, countMissing, findRowUses, getJoinedTables, getRowNames, getSchemaRows, getTableLink,
    readRelations, resolveReference, searchRowNames,
} from '../src/renderer/src/ttdb/relations';
import { changeBox, changeColumns, type ColumnChange } from '../src/renderer/src/ttdb/schemaSync';
import {
    addTableRow, cancelDraft, openTables, redoTable, reloadTable, removeTableRow, saveColumns, saveTable, setCellText,
    setDraftText, startDraft, startTables, undoTable, useTableStore,
} from '../src/renderer/src/ttdb/tableStore';

/** Tests of the data tables, which run with those of the editor. */
export const tableTests = new Map<string, () => Promise<void>>();

function check(ok: unknown, message: string): asserts ok {
    if (!ok)
        throw new Error(message);
}

function checkSame(actual: string, expected: string, message: string): void {
    check(actual === expected, `${message}\n  got      ${JSON.stringify(actual)}\n  expected ${JSON.stringify(expected)}`);
}

function read(content: string): CsvTable {
    const { table, problem } = parseCsv(content);
    check(table !== null, 'no table: ' + JSON.stringify(problem));
    return table;
}

// Diagram of three tables: a rabbit has a type, and a talk names its speaker

const ROW_HEIGHT = 24;

/** A box with a title and a row of a name, a type and a description for each column of its table. */
function schemaBox(id: string, x: number, link: string, rows: string[]): DiagramNode {
    const node = createNode('box', { x, y: 0 }, null);
    const cells = rows.flatMap((name, index) => [
        { ...createCell(index + 1, 0, name), align: 'left' as const },
        createCell(index + 1, 1, 'int'),
        createCell(index + 1, 2, `${name} of ${id}`),
    ]);
    return {
        ...node,
        id,
        link,
        x,
        y: 0,
        width: 240,
        height: 30 + rows.length * ROW_HEIGHT,
        columnLines: [80, 120],
        rowLines: rows.map((_, index) => 30 + index * ROW_HEIGHT),
        cells: [{ ...createCell(0, 0, id), columnSpan: 3 }, ...cells],
    };
}

/** An arrow from a row of a box to a row of another. */
function arrow(id: string, from: string, fromRow: number, to: string, toRow: number, side?: LineSide): DiagramLine {
    const start = { nodeId: from, x: 0, y: 0, cell: { row: fromRow, column: side === undefined ? 0 : 1 } };
    const end = { nodeId: to, x: 0, y: 0, cell: { row: toRow, column: 2 }, side: 'right' as const };
    return { ...createLine(side === undefined ? start : { ...start, side }, end, 'arrow'), id };
}

const RABBITS = 'Id,Name,Type\n1,콩이,1\n2,"달,이",2\n3,별이,9\n';
const TYPES = 'Id,Name,Price\n1,루비,10\n2,사파이어,20\n';
const TALKS = 'Speaker,Text\n1,"안녕,\n반가워"\n';

function createTables(): Diagram {
    return {
        nodes: [
            schemaBox('Rabbit', 400, 'Data/Rabbit.csv', ['Id', 'Name', 'Type (FK)']),
            schemaBox('RabbitType', 0, 'Data/RabbitType.csv', ['Id', 'Name', 'Price']),
            schemaBox('Talk', 800, 'Data/Talk.csv', ['Speaker (FK)', 'Text']),
        ],
        lines: [arrow('type', 'Rabbit', 3, 'RabbitType', 1)],
    };
}

const CONTENTS: Record<string, string> = { Rabbit: RABBITS, RabbitType: TYPES, Talk: TALKS };

/** Tables by the names of their boxes, where those left out cannot be read. */
function givesTables(contents: Record<string, string>) {
    const tables = new Map(Object.entries(contents).map(([name, content]) => [name, read(content)]));
    return (node: DiagramNode) => tables.get(node.id) ?? null;
}

function findNode(diagram: Diagram, id: string): DiagramNode {
    return diagram.nodes.find((node) => node.id === id)!;
}

tableTests.set('A CSV file keeps every character outside the edited cells', async () => {
    const content = '\uFEFFId,"Name", Note \r\n1,"a ""b"", c","두\r\n줄"\r\n\r\n2, x ,\r\n3,"y",z';
    const table = read(content);
    checkSame(formatCsv(table), content, 'untouched');
    checkSame(getColumnNames(table).join('|'), 'Id|Name|Note', 'column names');
    checkSame(table.rows[0].cells.map((cell) => cell.text).join('|'), '1|a "b", c|두\n줄', 'values');
    check(table.lineEnd === '\r\n' && !table.endsWithLineEnd && table.hasByteOrderMark, 'form of the file');

    // Only the edited cell changes, with quotes where it needs them.
    checkSame(formatCsv(setCell(table, 2, 2, 'w')), content.slice(0, -1) + 'w', 'plain value');
    checkSame(formatCsv(setCell(table, 1, 2, 'a,"b"\nc')), content.replace('2, x ,', '2, x ,"a,""b""\r\nc"'), 'quoted');
    check(setCell(table, 1, 1, ' x ') === table, 'the same value is no edit');

    // A last line without a line end stays the last line without one.
    const added = formatCsv(insertRow(table, 3, ['4', '', '새 줄']));
    checkSame(added, content + '\r\n4,,새 줄', 'added at the end');
    checkSame(formatCsv(removeRow(read('A,B\n1,2\n3,4\n'), 1)), 'A,B\n1,2\n', 'removed');
    checkSame(formatCsv(moveRow(read('A\n1\n2\n3\n'), 2, 0)), 'A\n3\n1\n2\n', 'moved');
    checkSame(formatCsv(moveRow(read('A\n1\n2'), 1, 0)), 'A\n2\n1', 'moved without a last line end');
    checkSame(formatCsv(insertRow(read('A,B\n'), 0, ['1'])), 'A,B\n1,\n', 'first row');
});

tableTests.set('Columns of a CSV file change without rewriting the other cells', async () => {
    const table = read('Id,"Name",C\n1,"a,b",\n2,"c",3\n');
    checkSame(formatCsv(insertColumn(table, 1, 'New')), 'Id,New,"Name",C\n1,,"a,b",\n2,,"c",3\n', 'insert');
    checkSame(formatCsv(renameColumn(table, 1, 'Title')), 'Id,Title,C\n1,"a,b",\n2,"c",3\n', 'rename');
    checkSame(formatCsv(removeColumn(table, 1)), 'Id,C\n1,\n2,3\n', 'remove');
    checkSame(formatCsv(moveColumn(table, 2, 0)), 'C,Id,"Name"\n,1,"a,b"\n3,2,"c"\n', 'move');

    // An empty cell left alone in its row would be an empty line, which is no row.
    const single = formatCsv(removeColumn(read('A,B\n1,\n2,3\n'), 0));
    checkSame(single, 'B\n""\n3\n', 'single column');
    check(read(single).rows.length === 2, 'both rows stay');
});

tableTests.set('A file that is no table tells the line that breaks it', async () => {
    const describe = (content: string) => JSON.stringify(parseCsv(content).problem);
    checkSame(describe('A,B\n1,2\n\n3\n'), '{"kind":"cell-count","line":4,"expected":2,"actual":1}', 'cells');
    checkSame(describe('A,B\n"1\n2",3\n4,"5\n6,7\n'), '{"kind":"open-quote","line":4}', 'quote');
    checkSame(describe('\n \n'), '{"kind":"empty"}', 'empty');
    checkSame(describe('A,B\n'), 'null', 'only a header');
});

tableTests.set('An arrow from a row marked (FK) to a row of another table relates the two columns', async () => {
    const diagram = createTables();
    const getTable = givesTables(CONTENTS);
    const relationsOf = (source: Diagram, id: string) => readRelations(source, findNode(source, id), getTable);
    const describe = (source: Diagram, id: string) => {
        const { references, issues } = relationsOf(source, id);
        return [
            ...references.map((found) => `${found.column}>${found.targetId}.${found.targetColumn}`),
            ...issues.map((issue) => `${issue.kind}:${issue.column}`),
        ].join();
    };
    checkSame(describe(diagram, 'Rabbit'), 'Type>RabbitType.Id', 'both signs');
    checkSame(describe(diagram, 'Talk'), 'no-line:Speaker', 'only the mark');
    checkSame(describe(diagram, 'RabbitType'), '', 'the other end has no reference');

    const unmarked = { ...diagram, lines: [...diagram.lines, arrow('name', 'Rabbit', 2, 'RabbitType', 2)] };
    checkSame(describe(unmarked, 'Rabbit'), 'Type>RabbitType.Id,no-mark:Name', 'only the arrow');
    const toTitle = { ...diagram, lines: [arrow('type', 'Rabbit', 3, 'RabbitType', 0)] };
    checkSame(describe(toTitle, 'Rabbit'), 'no-target:Type', 'an arrow to the title');

    // While a table is being read, nothing is wrong yet.
    const pending = readRelations(diagram, findNode(diagram, 'Rabbit'), (node) => {
        return node.id === 'Rabbit' ? read(RABBITS) : undefined;
    });
    check(pending.references.length === 0 && pending.issues.length === 0, 'pending');

    // A box that describes the rows of its table has no columns to relate or compare.
    const settings = schemaBox('Village', 0, 'Data/Village.csv', ['StartGold', 'Owner (FK)']);
    const byRow = { nodes: [settings], lines: [] };
    const village = read('Key,Value\nStartGold,10\n');
    const { references, issues } = readRelations(byRow, settings, () => village);
    check(references.length + issues.length === 0, 'rows have no relations');
    checkSame(JSON.stringify(compareColumns(getSchemaRows(byRow, settings), village)),
        '{"onlyInBox":[],"onlyInTable":[]}', 'rows are not compared');

    const difference = compareColumns(getSchemaRows(diagram, findNode(diagram, 'Rabbit')), read('Id,Name,Age\n'));
    checkSame(JSON.stringify(difference), '{"onlyInBox":["Type"],"onlyInTable":["Age"]}', 'difference');
});

tableTests.set('A mark that names a table relates its column without an arrow', async () => {
    const getTable = givesTables(CONTENTS);
    const box = (rows: string[]) => schemaBox('Talk', 800, 'Data/Talk.csv', rows);
    const place = (talk: DiagramNode, lines: DiagramLine[] = [], extra: DiagramNode[] = []): Diagram => {
        const { nodes } = createTables();
        return { nodes: [...nodes.filter((node) => node.id !== 'Talk'), talk, ...extra], lines };
    };
    const describe = (diagram: Diagram, get: Parameters<typeof readRelations>[2] = getTable) => {
        const { references, issues } = readRelations(diagram, findNode(diagram, 'Talk'), get);
        return [
            ...references.map((found) => `${found.column}>${found.targetId}.${found.targetColumn}`),
            ...issues.map((issue) => `${issue.kind}:${issue.column}`),
        ].join();
    };
    for (const mark of ['(FK: Rabbit)', '(fk:rabbit.csv)', '(FK : Rabbit )'])
        checkSame(describe(place(box([`Speaker ${mark}`, 'Text']))), 'Speaker>Rabbit.Id', mark);

    const named = box(['Speaker (FK: Rabbit)', 'Text']);
    checkSame(describe(place(box(['Speaker (FK: )', 'Text']))), 'no-line:Speaker', 'no name');
    checkSame(describe(place(box(['Speaker (FK: Nobody)', 'Text']))), 'unknown-table:Speaker', 'unknown name');
    checkSame(describe(place(named), givesTables({ Talk: TALKS })), 'no-target:Speaker', 'unreadable table');
    checkSame(describe(place(named), (node) => (node.id === 'Talk' ? read(TALKS) : undefined)), '', 'pending');

    // Another box of the same file is the same table, and another file of the same name is not.
    const again = schemaBox('Again', 0, 'Data/Rabbit.csv', ['Id']);
    checkSame(describe(place(named, [], [again])), 'Speaker>Rabbit.Id', 'the same file twice');
    const other = schemaBox('Other', 0, 'Old/Rabbit.csv', ['Id']);
    checkSame(describe(place(named, [], [other])), 'unknown-table:Speaker', 'two files of one name');

    // An arrow may tell the column, but does not change the table.
    checkSame(describe(place(named, [arrow('a', 'Talk', 1, 'Rabbit', 2)])), 'Speaker>Rabbit.Name', 'arrow to a column');
    checkSame(describe(place(named, [arrow('a', 'Talk', 1, 'RabbitType', 1)])),
        'Speaker>Rabbit.Id,other-table:Speaker', 'arrow to another table');

    // Both tables open together, and a row in use is found, from any box of the table.
    const diagram = place(named, [], [again]);
    const joined = (id: string) => getJoinedTables(diagram, findNode(diagram, id)).map((node) => node.id).join();
    checkSame([joined('Talk'), joined('Rabbit'), joined('RabbitType')].join('|'), 'Rabbit,Again|Talk|', 'joined');
    const usesOf = (id: string, contents: Record<string, string>) => {
        const { uses, unread } = findRowUses(diagram, findNode(diagram, id), 0, givesTables(contents));
        return [...uses.map(({ node, column, count }) => `${node.id}.${column}:${count}`), ...unread.map((node) => node.id)].join();
    };
    checkSame(usesOf('Rabbit', { ...CONTENTS, Again: RABBITS }), 'Talk.Speaker:1', 'in use');
    checkSame(usesOf('Again', { ...CONTENTS, Again: RABBITS }), 'Talk.Speaker:1', 'in use, from the other box');
    checkSame(usesOf('Rabbit', { Rabbit: RABBITS }), 'Talk', 'unread');

    // The name of the column changes without the mark.
    const renamed = changeBox(diagram, 'Talk', read(TALKS), { kind: 'rename', index: 0, name: 'Who' }).diagram;
    checkSame(findNode(renamed, 'Talk').cells[1].text, 'Who (FK: Rabbit)', 'renamed');
});

tableTests.set('Links to CSV files make boxes data tables', async () => {
    const linkOf = (link: string, type: 'box' | 'ellipse' = 'box') => {
        return getTableLink({ ...createNode(type, { x: 0, y: 0 }, null), link });
    };
    check(linkOf('../Data/Rabbit.csv') === '../Data/Rabbit.csv' && linkOf(' C:/a/B.CSV ') === 'C:/a/B.CSV', 'paths');
    check(linkOf('https://example.com/a.csv') === null && linkOf('a.csv.txt') === null && linkOf('') === null, 'others');
    check(linkOf('a.csv', 'ellipse') === null, 'only boxes');
});

tableTests.set('Rows of another table are found by their values and names', async () => {
    const names = getRowNames(read('Id,Price,Name\n1,5,루비\n2,6,루비 반지\n3,7,\n4,8,진주\n5,9,진주\n'), 'Id');
    checkSame([...names].map(([value, name]) => `${value}:${name}`).join(), '1:루비,2:루비 반지,3:,4:진주,5:진주', 'names');
    checkSame([...getRowNames(read('Id,Price,Text\n1,5,가\n'), 'Id')].join(), '1,가', 'first column with words');
    checkSame([...getRowNames(read('Id,Price\n1,5\n'), 'Id')].join(), '1,', 'only numbers');

    const resolve = (text: string) => String(resolveReference(text, names));
    checkSame(['1', ' 루비 ', '', '99', '진주', '없음'].map(resolve).join(), '1,1,,99,null,null', 'typed text');
    checkSame(searchRowNames('루비', names).map(([value]) => value).join(), '1,2', 'search by name');
    checkSame(searchRowNames('2', names).map(([value]) => value).join(), '2', 'search by value');
    check(countMissing(read('Type\n1\n9\n\n""\n'), 'Type', names) === 1, 'an empty value is not missing');
});

tableTests.set('Rows that other tables point at are found before they are deleted', async () => {
    const diagram = createTables();
    const type = findNode(diagram, 'RabbitType');
    const usesOf = (contents: Record<string, string>, row: number) => {
        const { uses, unread } = findRowUses(diagram, type, row, givesTables(contents));
        return [...uses.map(({ node, column, count }) => `${node.id}.${column}:${count}`), ...unread.map(({ id }) => id)].join();
    };
    checkSame(usesOf(CONTENTS, 0), 'Rabbit.Type:1', 'in use');
    checkSame(usesOf({ ...CONTENTS, Rabbit: 'Id,Name,Type\n1,a,2\n' }, 0), '', 'not in use');
    checkSame(usesOf({ ...CONTENTS, RabbitType: TYPES + '1,또 루비,1\n' }, 0), '', 'another row with the value');
    checkSame(usesOf({ RabbitType: TYPES }, 0), 'Rabbit', 'a table that cannot be read');
});

/** Names in the first cells of a box, with the heights of their rows. */
function describeRows(node: DiagramNode): string {
    check(isValidGrid(node), 'valid grid');
    return node.cells.filter((cell) => cell.column === 0)
        .sort((first, second) => first.row - second.row)
        .map((cell) => `${cell.text}:${getCellRect(node, cell).height}`)
        .join();
}

tableTests.set('Changing columns changes the rows of the box and keeps lines on their rows', async () => {
    const diagram = createTables();
    const table = read(RABBITS);
    const change = (value: ColumnChange, source = diagram) => {
        const result = changeBox(source, 'Rabbit', table, value);
        return { ...result, node: findNode(result.diagram, 'Rabbit') };
    };
    const startRow = (result: Diagram, id = 'type') => {
        const line = result.lines.find((candidate) => candidate.id === id)!;
        const node = findNode(result, line.start.nodeId!);
        return node.cells[resolveEndCell(node, line.start)].row;
    };

    // The box grows by the new row, and the others keep their heights.
    const inserted = change({ kind: 'insert', index: 1, name: 'Age' });
    checkSame(describeRows(inserted.node), 'Rabbit:30,Id:24,Age:24,Name:24,Type (FK):24', 'insert');
    check(inserted.node.height === findNode(diagram, 'Rabbit').height + ROW_HEIGHT, 'height');
    check(inserted.node.cells.find((cell) => cell.text === 'Age')?.align === 'left', 'looks like its neighbor');
    check(startRow(inserted.diagram) === 4, 'line on its row');
    checkSame(describeRows(change({ kind: 'insert', index: 0, name: 'Key' }).node).slice(0, 17), 'Rabbit:30,Key:24,', 'first');

    // A line at the bottom of the last row must not go to the row added below, which would change what it means.
    const bottom = { ...diagram, lines: [arrow('type', 'Rabbit', 3, 'RabbitType', 1, 'bottom')] };
    const below = change({ kind: 'insert', index: 3, name: 'Age' }, bottom);
    check(startRow(below.diagram) === 3, 'line at the bottom ' + startRow(below.diagram));
    const raised = change({ kind: 'move', from: 2, to: 0 }, bottom);
    checkSame(describeRows(raised.node), 'Rabbit:30,Type (FK):24,Id:24,Name:24', 'move');
    check(startRow(raised.diagram) === 1, 'line of the moved row ' + startRow(raised.diagram));

    // Renaming keeps the mark, the styles and the description.
    const styled = findNode(diagram, 'Rabbit');
    const runs = [{ ...PLAIN_STYLE, text: 'Ty', bold: true }, { ...PLAIN_STYLE, text: 'pe (FK)' }];
    const cells = styled.cells.map((cell) => (cell.text === 'Type (FK)' ? { ...cell, runs } : cell));
    const nodes = diagram.nodes.map((node) => (node === styled ? { ...node, cells } : node));
    const renamed = change({ kind: 'rename', index: 2, name: 'Kind' }, { ...diagram, nodes }).node.cells
        .find((cell) => cell.text === 'Kind (FK)');
    checkSame(renamed?.runs?.map((run) => `${run.text}${run.bold ? '*' : ''}`).join('|') ?? '', 'Kind*| (FK)', 'rename');
    check(change({ kind: 'rename', index: 2, name: 'Kind' }).node.cells
        .some((cell) => cell.text === 'Type (FK) of Rabbit'), 'description');

    // The line of a removed row goes with it, because it would mean another column.
    const removed = change({ kind: 'remove', index: 2 });
    checkSame(describeRows(removed.node), 'Rabbit:30,Id:24,Name:24', 'remove');
    checkSame(removed.removedLines.map((line) => line.id).join(), 'type', 'removed line');
    check(removed.diagram.lines.length === 0 && diagram.lines.length === 1, 'only in the result');

    // Boxes that do not describe the column stay as they are.
    const missing = changeBox(diagram, 'Rabbit', read('Id,Age\n'), { kind: 'remove', index: 1 });
    check(missing.keptBecause === 'no-row' && missing.diagram === diagram, 'column that the box leaves out');
    const other = changeBox(diagram, 'Rabbit', read('Key,Value\n'), { kind: 'insert', index: 1, name: 'A' });
    check(other.keptBecause === 'other-rows' && other.diagram === diagram, 'box of rows');
    const order = changeBox(diagram, 'Rabbit', read('Id,Age,Name\n'), { kind: 'move', from: 1, to: 2 });
    check(order.keptBecause === 'no-row', 'move of a column that the box leaves out');
});

/** Files on a disk that the editor reads and writes as through the main process. */
function stubFiles(contents: Record<string, string>, answers: UnsavedChoice[] = []) {
    const files = new Map(Object.entries(contents).map(([name, content]) => [`C:/work/Data/${name}.csv`, content]));
    const synced = new Map<string, string>();
    const listeners = new Set<(path: string) => void>();
    const asked: string[] = [];
    const writes: string[] = [];
    const state = { failure: null as string | null, dirty: [] as boolean[], isClosed: false };
    window.desktopApi = {
        isEmbedded: false,
        onFileChanged: () => () => undefined,
        onCloseRequested: () => () => undefined,
        setLanguage: () => undefined,
        setDirty: (isDirty: boolean) => state.dirty.push(isDirty),
        listFolder: async () => [],
        watchTextFile: () => undefined,
        onTextFileChanged: () => () => undefined,
        closeFile: () => undefined,
        saveFile: async ({ path }: SaveRequest) => ({ status: 'saved', path }),
        readTable: async (link: string): Promise<TableFileResult> => {
            const path = link.startsWith('C:/') ? link : `C:/work/${link}`;
            const content = files.get(path);

            if (content === undefined)
                return { status: 'missing' };

            synced.set(path, content);
            return { status: 'text', path, content };
        },
        saveTable: async ({ path, content, overwrite }: SaveRequest) => {
            await Promise.resolve();

            if (state.failure !== null)
                throw new Error(state.failure);

            if (!overwrite && files.get(path) !== synced.get(path))
                return { status: 'conflict', content: files.get(path)! };

            files.set(path, content);
            synced.set(path, content);
            writes.push(path);
            return { status: 'saved', path };
        },
        closeTables: () => { state.isClosed = true; },
        onTableChanged: (listener: (path: string) => void) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        askUnsavedChanges: async (isConflict: boolean, names?: string[]) => {
            asked.push(`${isConflict} ${names?.join()}`);
            return answers.shift() ?? 'cancel';
        },
    } as Partial<DesktopApi> as Window['desktopApi'];
    return {
        state,
        asked,
        writes,
        read: (name: string) => files.get(`C:/work/Data/${name}.csv`)!,
        /** Another program writes a file. Without `tells`, the editor has not noticed yet. */
        change: (name: string, content: string | null, tells = true) => {
            const path = `C:/work/Data/${name}.csv`;

            if (content === null)
                files.delete(path);
            else
                files.set(path, content);

            if (tells)
                listeners.forEach((listener) => listener(path));
        },
    };
}

const settle = (time = 20) => new Promise((resolve) => setTimeout(resolve, time));
const RABBIT_KEY = 'c:/work/data/rabbit.csv';
const getOpen = (key = RABBIT_KEY) => useTableStore.getState().tables[key];

function loadTables(diagram = createTables()): void {
    const document = { summary: '', detail: '', pages: [{ id: 'page', name: '페이지 1', diagram }] };
    loadDocument(document, 'C:/work/erd.ttd');
}

/** Runs a test with the tables of the diagram open, and closes them after it. */
async function withTables(files: ReturnType<typeof stubFiles>, test: () => Promise<void>): Promise<void> {
    loadTables();
    const stop = startTables();

    try {
        await openTables(['Data/Rabbit.csv', 'Data/RabbitType.csv']);
        await test();
    } finally {
        stop();
        files.state.failure = null;
    }
}

tableTests.set('Every edit of a data table is saved at once and undone in the table alone', async () => {
    const files = stubFiles(CONTENTS);
    await withTables(files, async () => {
        const { past } = useEditorStore.getState();
        setCellText(RABBIT_KEY, 0, 1, '콩, 이', null);
        await settle();
        checkSame(files.read('Rabbit'), RABBITS.replace('콩이', '"콩, 이"'), 'saved');
        check(!hasPendingWork(), 'nothing waits');

        undoTable(RABBIT_KEY);
        await settle();
        checkSame(files.read('Rabbit'), RABBITS, 'undone');
        redoTable(RABBIT_KEY);
        await settle();
        check(files.read('Rabbit').includes('"콩, 이"'), 'redone');
        check(useEditorStore.getState().past === past, 'the history of the diagram stays');

        // A text that names a row of the other table is written as its value.
        const names = getRowNames(read(TYPES), 'Id');
        check(setCellText(RABBIT_KEY, 2, 2, '사파이어', names), 'name of a row');
        check(!setCellText(RABBIT_KEY, 2, 2, '없는 이름', names), 'no row');
        await settle();
        check(files.read('Rabbit').endsWith('3,별이,2\n'), 'value ' + files.read('Rabbit'));
        checkSame(useTableStore.getState().rejectedText ?? '', '없는 이름', 'told');

        // The number of a removed row is not given again.
        removeTableRow(RABBIT_KEY, 2);
        addTableRow(RABBIT_KEY, 2);
        await settle();
        check(files.read('Rabbit').endsWith('"달,이",2\n4,,\n'), 'new number ' + files.read('Rabbit'));
    });
    check(files.state.isClosed, 'files let go');
});

tableTests.set('Changes of a CSV file by another program show at once and are never written over unasked', async () => {
    const files = stubFiles(CONTENTS);
    await withTables(files, async () => {
        files.change('Rabbit', RABBITS.replace('콩이', '팥이'));
        await settle();
        check(getOpen().table!.rows[0].cells[1].text === '팥이' && getOpen().notice === null, 'shown');

        // An edit before the editor notices the change.
        files.change('Rabbit', RABBITS.replace('콩이', '밤이'), false);
        setCellText(RABBIT_KEY, 1, 1, '내 값', null);
        await settle();
        check(getOpen().notice?.kind === 'conflict' && hasPendingWork(), 'conflict');
        check(files.read('Rabbit').includes('밤이') && !files.read('Rabbit').includes('내 값'), 'not written');

        // More edits wait for the choice as well.
        setCellText(RABBIT_KEY, 2, 1, '또 내 값', null);
        await settle();
        check(!files.read('Rabbit').includes('내 값'), 'still not written');
        await saveTable(RABBIT_KEY, true);
        check(files.read('Rabbit').includes('또 내 값') && getOpen().notice === null, 'written over on request');

        files.change('Rabbit', RABBITS, false);
        setCellText(RABBIT_KEY, 1, 1, '버릴 값', null);
        await settle();
        await reloadTable(RABBIT_KEY, true);
        checkSame(formatCsv(getOpen().table!), RABBITS, 'loaded on request');
        check(!hasPendingWork(), 'nothing waits');

        // A change while a cell is open waits until the cell closes.
        startDraft({ key: RABBIT_KEY, row: 0, column: 1, text: '콩이', isUntouched: true, names: null });
        files.change('Rabbit', RABBITS.replace('콩이', '깨비'));
        await settle();
        check(getOpen().table!.rows[0].cells[1].text === '콩이' && getOpen().notice?.kind === 'conflict', 'cell open');
        cancelDraft();
        await settle();
        check(getOpen().table!.rows[0].cells[1].text === '깨비' && getOpen().notice === null, 'cell closed');

        // A file that breaks tells why, and shows again once it is fixed.
        files.change('Rabbit', 'Id,Name\n1\n');
        await settle();
        check(getOpen().table === null && getOpen().problem?.kind === 'cell-count', 'broken');
        files.change('Rabbit', RABBITS);
        await settle();
        check(getOpen().table !== null, 'fixed');
        files.change('Rabbit', null);
        await settle();
        check(useTableStore.getState().sources['Data/Rabbit.csv'].status === 'missing', 'gone');
    });
});

tableTests.set('Closing saves the open cell and asks about a table that cannot be saved', async () => {
    const files = stubFiles(CONTENTS, ['cancel', 'save', 'discard']);
    await withTables(files, async () => {
        const type = (text: string) => {
            startDraft({ key: RABBIT_KEY, row: 0, column: 1, text: '콩이', isUntouched: true, names: null });
            setDraftText(text);
        };
        type('열린 칸');
        check(hasPendingWork(), 'an open cell waits');
        check(await settleUnsavedChanges(), 'goes on');
        check(files.read('Rabbit').includes('열린 칸') && files.asked.length === 0, 'saved without asking');

        // Another program changed the file: the user stays, and then writes over it.
        files.change('Rabbit', RABBITS, false);
        type('내 값');
        check(!(await settleUnsavedChanges()), 'stays');
        checkSame(files.asked.join('|'), 'true Rabbit.csv', 'question');
        checkSame(files.read('Rabbit'), RABBITS, 'nothing written');
        check(await settleUnsavedChanges(), 'goes on after writing');
        check(files.read('Rabbit').includes('내 값'), 'written over');

        // A failed save, whose changes the user gives up for another document.
        files.state.failure = 'disk full';
        type('잃을 값');
        await newDocument();
        checkSame(files.asked.at(-1)!, 'false Rabbit.csv', 'question about the failure');
        check(Object.keys(useTableStore.getState().tables).length === 0 && !hasPendingWork(), 'closed');
        check(!files.read('Rabbit').includes('잃을 값'), 'given up');
    });
});

tableTests.set('Columns change in the file first, and not at all when it cannot be saved', async () => {
    const files = stubFiles(CONTENTS);
    await withTables(files, async () => {
        const insert = () => saveColumns(RABBIT_KEY, (table) => {
            return changeColumns(table, { kind: 'insert', index: 3, name: 'Age' });
        });
        files.state.failure = 'disk full';
        const failed = await insert();
        check(failed.status === 'failed' && failed.message === 'disk full', 'failure');
        check(findColumn(getOpen().table!, 'Age') < 0 && getOpen().notice === null, 'table stays');
        files.state.failure = null;

        files.change('Rabbit', RABBITS.replace('콩이', '팥이'), false);
        check((await insert()).status === 'conflict', 'conflict');
        await settle();
        check(findColumn(getOpen().table!, 'Age') < 0 && getOpen().table!.rows[0].cells[1].text === '팥이', 'new content');

        check((await insert()).status === 'saved', 'saved');
        check(files.read('Rabbit').startsWith('Id,Name,Type,Age\n1,팥이,1,\n'), 'file ' + files.read('Rabbit'));
        undoTable(RABBIT_KEY);
        await settle();
        check(files.read('Rabbit').startsWith('Id,Name,Type\n1,팥이,1\n'), 'undone');
    });
});

tableTests.set('The bottom panel edits the table of the selected box with the keyboard', async () => {
    const files = stubFiles(CONTENTS);
    const container = document.createElement('div');
    container.style.cssText = 'position: absolute; top: 0; left: 0; width: 1400px; height: 900px';
    document.body.append(container);
    useEditorStore.setState({ isBottomPanelOpen: true, isPropertyPanelOpen: false });
    setDataTableShown(true);
    loadTables();
    const root = createRoot(container);
    root.render(createElement(App));
    await settle(40);

    const input = () => container.querySelector<HTMLTextAreaElement>('.data-grid-input')!;
    const cell = (row: number, column: number) => {
        const drawn = container.querySelector(`.data-grid-row[aria-rowindex="${row + 2}"]`)!;
        return drawn.querySelectorAll<HTMLElement>('.data-grid-cell')[column];
    };
    const press = async (key: string, init: KeyboardEventInit = {}) => {
        const isTaken = !input().dispatchEvent(new KeyboardEvent('keydown', {
            key, code: key, bubbles: true, cancelable: true, ...init,
        }));
        await settle();
        return isTaken;
    };
    const type = async (text: string) => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input(), text);
        input().dispatchEvent(new Event('input', { bubbles: true }));
        await settle();
    };
    const point = async (target: Element, eventType = 'mousedown') => {
        target.dispatchEvent(new MouseEvent(eventType, { bubbles: true, cancelable: true, button: 0 }));
        await settle();
    };
    const button = (label: string) => {
        return [...document.querySelectorAll<HTMLButtonElement>('button')].find((candidate) => {
            return candidate.getAttribute('aria-label') === label || candidate.textContent === label;
        })!;
    };
    const click = async (label: string) => {
        check(button(label) !== undefined, 'button ' + label);
        button(label).click();
        await settle(40);
    };
    const heading = () => container.querySelector('.memo-section-heading')!.textContent!;
    const setInput = (selector: string, text: string) => {
        const field = document.querySelector<HTMLInputElement>(selector)!;
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, text);
        field.dispatchEvent(new Event('input', { bubbles: true }));
    };

    try {
        setSelection({ nodeIds: ['Rabbit'], lineIds: [] });
        await settle(60);
        check(heading().includes('데이터 표') && heading().includes('3행'), 'heading ' + heading());
        check(heading().includes('없는 행을 가리키는 값 1개'), 'missing ' + heading());
        checkSame(cell(0, 2).textContent!, '1 루비', 'name of the row');
        check(cell(2, 2).classList.contains('is-missing') && cell(2, 2).title === 'RabbitType에 없는 행입니다.', 'missing');

        // Typing replaces a value, and Enter goes down.
        await point(cell(0, 1));
        await type('솜이');
        check(files.writes.join() === '' && input().classList.contains('is-editing'), 'still open');
        check(files.state.dirty.at(-1) === true, 'the window asks before it closes');
        await press('Enter');
        check(files.read('Rabbit').includes('1,솜이,1'), 'saved');
        check(cell(1, 1).classList.contains('is-active') && files.state.dirty.at(-1) === false, 'next row');

        // Escape leaves the value as it was.
        await press('F2');
        check(input().value === '달,이', 'opened with its value');
        await type('버림');
        await press('Escape');
        check(cell(1, 1).textContent === '달,이' && files.writes.length === 1, 'left as it was');

        // A name picks the row of the other table, and the file gets its number.
        await press('ArrowDown');
        await press('Tab');
        await type('사파');
        const options = [...document.querySelectorAll('.row-name-option')].map((option) => option.textContent);
        checkSame(options.join(), '2사파이어', 'options');
        await press('Enter');
        check(files.read('Rabbit').endsWith('3,별이,2\n'), 'number ' + files.read('Rabbit'));
        check(cell(2, 2).textContent === '2 사파이어' && !heading().includes('없는 행'), 'name shown');
        await type('없는 이름');
        await press('Enter');
        check(input().classList.contains('is-editing') && heading().includes('‘없는 이름’'), 'refused');
        await press('Escape');

        // Undo in the table leaves the diagram alone.
        await press('z', { code: 'KeyZ', ctrlKey: true });
        check(files.read('Rabbit').endsWith('3,별이,9\n'), 'undone');
        check(useEditorStore.getState().past.length === 0, 'diagram untouched');

        // Rows move with Alt, and new rows get the next number.
        await press('ArrowUp', { altKey: true });
        check(files.read('Rabbit').indexOf('3,별이') < files.read('Rabbit').indexOf('2,"달,이"'), 'moved');
        await click('아래에 행 추가');
        check(files.read('Rabbit').includes('3,별이,9\n4,,\n2,'), 'added ' + files.read('Rabbit'));
        await click('행 삭제');
        check(!files.read('Rabbit').includes('4,,'), 'deleted');

        // Row numbers and column names drag. Rows move at once, and columns ask first.
        const drag = async (target: Element, x: number, y: number, ending = 'mouseup') => {
            const rect = target.getBoundingClientRect();
            const from = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
            const send = (to: EventTarget, type: string, clientX: number, clientY: number, buttons: number) => {
                to.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, buttons }));
            };
            send(target, 'mousedown', from.x, from.y, 1);
            await settle();
            send(window, 'mousemove', from.x + x, from.y + y, 1);
            await settle();
            const hasLine = container.querySelector('.data-grid-drop-line') !== null;

            if (ending === 'mouseup')
                send(window, 'mouseup', from.x + x, from.y + y, 0);
            else
                await press(ending);

            await settle(40);
            check(container.querySelector('.is-dragged') === null, 'drag over');
            return hasLine;
        };
        const number = (row: number) => container.querySelectorAll('.data-grid-number')[row];
        const columnName = (column: number) => container.querySelectorAll('.data-grid-name')[column];
        const beforeDrag = files.read('Rabbit');
        const firstLines = () => files.read('Rabbit').split('\n').slice(1, 4).map((line) => line[0]).join('');
        const order = firstLines();
        check(!await drag(number(0), 0, 2), 'a small move is a click');
        check(!await drag(number(0), 0, 8), 'no line at its own place');
        check(files.read('Rabbit') === beforeDrag, 'nothing moved');
        check(await drag(number(0), 0, 40, 'Escape'), 'line');
        check(files.read('Rabbit') === beforeDrag, 'Escape gives up');
        check(await drag(number(0), 0, 62), 'line at the last edge');
        checkSame(firstLines(), order[1] + order[2] + order[0], 'dragged down');
        await drag(number(2), 0, -200);
        check(files.read('Rabbit') === beforeDrag, 'dragged back up');

        await drag(columnName(2), -400, 0);
        check(document.querySelector('dialog')!.textContent!.includes('Type,Id,Name'), 'dragged column in the dialog');
        check(files.read('Rabbit') === beforeDrag, 'asks before moving a column');
        check(document.activeElement === button('적용'), 'ready to apply');
        await click('취소');

        // Adding a column asks first, and then changes the file and the box.
        await click('오른쪽에 열 추가');
        check(button('적용').disabled, 'needs a name');
        setInput('dialog input', 'Name');
        await settle();
        check(button('적용').disabled, 'needs a new name');
        setInput('dialog input', 'Age');
        await settle();
        check(document.querySelector('dialog')!.textContent!.includes('Id,Name,Type,Age'), 'header after');
        await click('적용');
        check(document.querySelector('dialog') === null, 'dialog closed');
        check(files.read('Rabbit').startsWith('Id,Name,Type,Age\n'), 'column in the file');
        const rabbit = () => findNode(useEditorStore.getState().diagram, 'Rabbit');
        checkSame(describeRows(rabbit()), 'Rabbit:30,Id:24,Name:24,Type (FK):24,Age:24', 'row in the box');
        undo();
        await settle();
        check(heading().includes('CSV에만 있는 열: Age'), 'difference ' + heading());

        // Deleting a row that another table points at asks first.
        setSelection({ nodeIds: ['RabbitType'], lineIds: [] });
        await settle(60);
        await point(cell(0, 1));
        await click('행 삭제');
        check(document.querySelector('dialog')!.textContent!.includes('Rabbit의 Type: 1행'), 'uses');
        await click('취소');
        check(files.read('RabbitType') === TYPES, 'kept');

        // An open cell is saved when another box is selected.
        await type('루비 토끼');
        setSelection({ nodeIds: ['Talk'], lineIds: [] });
        await settle(60);
        check(files.read('RabbitType').includes('1,루비 토끼,10'), 'saved on leaving');
        check(heading().includes('Speaker: 어느 표를 가리키는지 알 수 없습니다.'), 'issue ' + heading());

        // The memo shows instead, and stays the choice for the next box.
        await click('메모 보기');
        check(heading().startsWith('메모') && container.querySelector('.data-grid') === null, 'memo');
        setSelection({ nodeIds: ['Rabbit'], lineIds: [] });
        await settle();
        check(container.querySelector('.data-grid') === null, 'memo of the next box');
        await click('데이터 표 보기');
        check(container.querySelector('.data-grid') !== null, 'table again');

        // With the panel closed or on the memo, a button in the property panel leads to the table.
        const hasOpenButton = () => [...container.querySelectorAll('button')].some((element) => {
            return element.textContent === '데이터 표 열기';
        });
        useEditorStore.setState({ isPropertyPanelOpen: true });
        await settle();
        check(!hasOpenButton(), 'no button beside the table');
        await click('메모 보기');
        check(hasOpenButton(), 'button beside the memo');
        toggleBottomPanel();
        await settle();
        check(hasOpenButton() && container.querySelector('.data-grid') === null, 'button with the panel closed');
        await click('데이터 표 열기');
        check(container.querySelector('.data-grid') !== null && !hasOpenButton(), 'opened');
    } finally {
        markSaved(getDocument(useEditorStore.getState()), 'C:/work/erd.ttd');
        root.unmount();
        container.remove();
        setDataTableShown(true);
        useEditorStore.setState({ isBottomPanelOpen: false, isPropertyPanelOpen: true });
        window.desktopApi = { isEmbedded: false } as DesktopApi;
    }
});
