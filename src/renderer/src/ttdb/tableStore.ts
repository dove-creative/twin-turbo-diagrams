import { create } from 'zustand';
import type { TableFileResult } from '../../../shared/desktopApi';
import { useEditorStore } from '../store/editorStore';
import { getErrorMessage } from '../store/fileActions';
import { registerPendingWork } from '../store/pendingWork';
import {
    formatCsv,
    getColumnNames,
    getValue,
    insertRow,
    moveRow,
    parseCsv,
    removeRow,
    setCell,
    type CsvProblem,
    type CsvTable,
} from './csv';
import { resolveReference, type RowNames } from './relations';

// Tables of the CSV files that the boxes of the document link to. Every edit is saved at once, and changes that
// another program makes to a file show up at once, as those of the document itself do. Each table has its own history.

/** What a link of a box leads to. */
export type TableSource =
    | { status: 'loading' }
    /** `key` names the table among the open ones, as several links may lead to one file. */
    | { status: 'open'; key: string }
    | Exclude<TableFileResult, { status: 'text' }>;

/** Problem with keeping a table and its file in step. */
export type TableNotice =
    /** Another program changed the file while the editor had an edit that was not saved. */
    | { kind: 'conflict' }
    | { kind: 'save-failed'; message: string };

export interface OpenTable {
    path: string;
    /** `null` while the text of the file is no table. */
    table: CsvTable | null;
    problem: CsvProblem | null;
    /** Table as last read from the file or written to it. */
    savedTable: CsvTable | null;
    past: CsvTable[];
    future: CsvTable[];
    /** Largest number seen in the `Id` column, so that the number of a removed row is not given again. */
    largestId: number;
    notice: TableNotice | null;
}

/** Cell whose value the user is typing. */
export interface CellDraft {
    key: string;
    row: number;
    column: number;
    text: string;
    /** Whether the text is still the value of the cell, as it was when the editing started. */
    isUntouched: boolean;
    /** Rows that the cell may point at, or `null` for a cell that points at none. */
    names: RowNames | null;
}

export interface TableStoreState {
    sources: Record<string, TableSource>;
    tables: Record<string, OpenTable>;
    draft: CellDraft | null;
    /** Text that was given up because it names no row of the table that its cell points at. */
    rejectedText: string | null;
}

export type TableSaveResult = { status: 'saved' } | { status: 'conflict' } | { status: 'failed'; message: string };

const HISTORY_LIMIT = 200;
const EMPTY_STATE: TableStoreState = { sources: {}, tables: {}, draft: null, rejectedText: null };

export const useTableStore = create<TableStoreState>(() => EMPTY_STATE);

const getState = useTableStore.getState;
const setState = useTableStore.setState;

/**
 * Last work on the file of each table, which the next one waits for. Reads take their turn as well, so that a save does
 * not write over a change that is just being read.
 */
const fileWork = new Map<string, Promise<unknown>>();

// Following the document

/** Follows the document of the editor and the files of its tables. Returns a function that stops it. */
export function startTables(): () => void {
    // An embedded editor has no access to other files.
    if (window.desktopApi.isEmbedded)
        return () => {};

    const stopDocument = useEditorStore.subscribe((state, previous) => {
        if (state.loadCount !== previous.loadCount)
            closeTables();
        // Relative links lead elsewhere once the document is saved in another folder. The open tables stay.
        else if (state.filePath !== previous.filePath)
            forgetLinks();
    });
    const stopChanges = window.desktopApi.onTableChanged((path) => void handleFileChanged(getKey(path)));
    const stopWork = registerPendingWork({
        isPending: hasUnsavedTables,
        settle: settleTables,
        subscribe: useTableStore.subscribe,
    });

    return () => {
        stopDocument();
        stopChanges();
        stopWork();
        closeTables();
    };
}

function closeTables(): void {
    fileWork.clear();
    setState(EMPTY_STATE);
    window.desktopApi.closeTables();
}

function forgetLinks(): void {
    settleDraft();
    setState({ sources: {} });
}

function getKey(path: string): string {
    return path.toLowerCase();
}

// Reading

/** Reads the files of links that are not open yet, and tries again those that could not be read. */
export async function openTables(links: readonly string[]): Promise<void> {
    const { filePath } = useEditorStore.getState();

    if (filePath === null)
        return;

    await Promise.all(links.map(async (link) => {
        const source = getState().sources[link];

        if (source === undefined || (source.status !== 'loading' && source.status !== 'open'))
            await readLink(link, filePath);
    }));
}

async function readLink(link: string, documentPath: string): Promise<void> {
    const loading: TableSource = { status: 'loading' };
    setSource(link, loading);
    const result = await readFile(link, documentPath);

    // The link led somewhere else meanwhile, as in another document.
    if (getState().sources[link] !== loading)
        return;

    if (result.status !== 'text') {
        setSource(link, result);
        return;
    }

    const key = getKey(result.path);
    takeContent(key, result.path, result.content, false);
    setSource(link, { status: 'open', key });
}

async function readFile(link: string, documentPath: string): Promise<TableFileResult> {
    try {
        return await window.desktopApi.readTable(link, documentPath);
    } catch {
        return { status: 'missing' };
    }
}

/** Shows the content of a file. An edit that is not saved stays unless the content `replaces` it. */
function takeContent(key: string, path: string, content: string, replaces: boolean): void {
    const open = getState().tables[key];

    if (open !== undefined && !replaces && isUnsaved(open)) {
        if (open.savedTable !== null && formatCsv(open.savedTable) !== content)
            updateTable(key, { notice: { kind: 'conflict' } });

        return;
    }

    // Content that the editor shows already keeps its table, and with it the history.
    if (open !== undefined && open.table !== null && formatCsv(open.table) === content) {
        updateTable(key, { savedTable: open.table, notice: null });
        return;
    }

    const { table, problem } = parseCsv(content);
    const past = open?.past ?? [];
    const next: OpenTable = {
        path,
        table,
        problem,
        savedTable: table,
        past: open?.table ? pushTable(past, open.table) : past,
        future: [],
        largestId: Math.max(open?.largestId ?? 0, getLargestId(table)),
        notice: null,
    };
    setState(({ tables }) => ({ tables: { ...tables, [key]: next } }));
}

async function handleFileChanged(key: string): Promise<void> {
    // A save in progress tells about the change itself, or else comes first.
    await fileWork.get(key);
    const open = getState().tables[key];

    if (open === undefined)
        return;

    // Unsaved work in the editor is never replaced without asking.
    if (isUnsaved(open) || getState().draft?.key === key)
        updateTable(key, { notice: { kind: 'conflict' } });
    else
        await reloadTable(key, false);
}

/** Shows the file's content after another program changed it. Work that is not saved stays unless it `replaces` it. */
export function reloadTable(key: string, replaces: boolean): Promise<void> {
    return queueFileWork(key, () => readAgain(key, replaces));
}

async function readAgain(key: string, replaces: boolean): Promise<void> {
    const open = getState().tables[key];
    const { filePath } = useEditorStore.getState();

    if (open === undefined || filePath === null)
        return;

    const result = await readFile(open.path, filePath);

    if (getState().tables[key] === undefined)
        return;

    const hasDraft = getState().draft?.key === key;

    if (hasDraft && !replaces) {
        updateTable(key, { notice: { kind: 'conflict' } });
        return;
    }

    if (hasDraft)
        setState({ draft: null });

    if (result.status === 'text') {
        takeContent(key, open.path, result.content, replaces);
        return;
    }

    if (isUnsaved(getState().tables[key]) && !replaces)
        return;

    // The links to the file tell why it does not show.
    setState(({ sources, tables }) => ({
        sources: Object.fromEntries(Object.entries(sources).map(([link, source]) => {
            return [link, source.status === 'open' && source.key === key ? result : source];
        })),
        tables: Object.fromEntries(Object.entries(tables).filter(([candidate]) => candidate !== key)),
    }));
}

function setSource(link: string, source: TableSource): void {
    setState(({ sources }) => ({ sources: { ...sources, [link]: source } }));
}

function updateTable(key: string, patch: Partial<OpenTable>): void {
    setState(({ tables }) => {
        return tables[key] === undefined ? {} : { tables: { ...tables, [key]: { ...tables[key], ...patch } } };
    });
}

/** Table that a link leads to, `null` when it cannot be read, or `undefined` while it is being read. */
export function findTable(
    { sources, tables }: Pick<TableStoreState, 'sources' | 'tables'>,
    link: string,
): OpenTable | null | undefined {
    const source = sources[link];

    if (source === undefined || source.status === 'loading')
        return undefined;

    return source.status === 'open' ? tables[source.key] ?? null : null;
}

// Saving

function isUnsaved(open: OpenTable): boolean {
    return open.table !== open.savedTable;
}

export function hasUnsavedTables(): boolean {
    const { draft, tables } = getState();
    return draft !== null || Object.values(tables).some(isUnsaved);
}

/** Saves a table after its earlier saves. Resolves to whether the file holds the table. */
export function saveTable(key: string, overwrite = false): Promise<boolean> {
    return queueFileWork(key, async () => {
        const open = getState().tables[key];

        if (open === undefined || open.table === null || !isUnsaved(open))
            return true;

        // Only the user decides which of two versions stays.
        if (open.notice?.kind === 'conflict' && !overwrite)
            return false;

        const result = await writeTable(open.path, open.table, overwrite);

        if (result.status === 'saved')
            updateTable(key, { savedTable: open.table, notice: null });
        else
            updateTable(key, { notice: getNotice(result) });

        return result.status === 'saved';
    });
}

function queueFileWork<T>(key: string, work: () => Promise<T>): Promise<T> {
    const queued = (fileWork.get(key) ?? Promise.resolve()).then(work);
    fileWork.set(key, queued);
    return queued;
}

async function writeTable(path: string, table: CsvTable, overwrite: boolean): Promise<TableSaveResult> {
    try {
        return await window.desktopApi.saveTable({ path, content: formatCsv(table), overwrite });
    } catch (error) {
        return { status: 'failed', message: getErrorMessage(error) };
    }
}

function getNotice(result: Exclude<TableSaveResult, { status: 'saved' }>): TableNotice {
    return result.status === 'conflict' ? { kind: 'conflict' } : { kind: 'save-failed', message: result.message };
}

/** Saves the cell being edited and every table, and asks about those that cannot be saved. */
async function settleTables(): Promise<boolean> {
    settleDraft();
    await Promise.all(Object.keys(getState().tables).map((key) => saveTable(key)));
    const unsaved = Object.entries(getState().tables).filter(([, open]) => isUnsaved(open));

    if (unsaved.length === 0)
        return true;

    const isConflict = unsaved.some(([, { notice }]) => notice?.kind === 'conflict');
    const names = unsaved.map(([, { path }]) => path.split(/[\\/]/).pop()!);
    const choice = await window.desktopApi.askUnsavedChanges(isConflict, names);

    if (choice !== 'save')
        return choice === 'discard';

    return (await Promise.all(unsaved.map(([key]) => saveTable(key, true)))).every(Boolean);
}

// Editing

/** Shows an edited table and saves it, as one step of its history. */
function commitTable(key: string, next: CsvTable): void {
    const open = getState().tables[key];

    if (open === undefined || open.table === null || next === open.table)
        return;

    updateTable(key, {
        table: next,
        past: pushTable(open.past, open.table),
        future: [],
        largestId: Math.max(open.largestId, getLargestId(next)),
    });
    void saveTable(key);
}

function pushTable(past: CsvTable[], table: CsvTable): CsvTable[] {
    return [...past, table].slice(-HISTORY_LIMIT);
}

export function undoTable(key: string): void {
    stepHistory(key, 'past', 'future');
}

export function redoTable(key: string): void {
    stepHistory(key, 'future', 'past');
}

function stepHistory(key: string, from: 'past' | 'future', to: 'past' | 'future'): void {
    const open = getState().tables[key];
    const table = open?.[from].at(-1);

    if (open === undefined || open.table === null || table === undefined)
        return;

    updateTable(key, { table, [from]: open[from].slice(0, -1), [to]: pushTable(open[to], open.table) });
    void saveTable(key);
}

/**
 * Writes typed text into a cell. For a cell that points at another table, the text may name the row, and only the
 * value of the row goes into the file. Returns `false` for text that names no row, which changes nothing.
 */
export function setCellText(key: string, row: number, column: number, text: string, names: RowNames | null): boolean {
    const table = getState().tables[key]?.table;
    const value = names === null ? text : resolveReference(text, names);

    if (value === null) {
        setState({ rejectedText: text.trim() });
        return false;
    }

    setState({ rejectedText: null });

    if (table)
        commitTable(key, setCell(table, row, column, value));

    return true;
}

export function startDraft(draft: CellDraft): void {
    setState({ draft, rejectedText: null });
}

export function setDraftText(text: string): void {
    setState(({ draft }) => ({ draft: draft && { ...draft, text, isUntouched: false } }));
}

export function clearRejectedText(): void {
    if (getState().rejectedText !== null)
        setState({ rejectedText: null });
}

/** Writes the cell being edited. Returns `false` when it stays open, because its text names no row. */
export function commitDraft(): boolean {
    const { draft } = getState();

    if (draft === null)
        return true;

    if (!draft.isUntouched && !setCellText(draft.key, draft.row, draft.column, draft.text, draft.names))
        return false;

    closeDraft();
    return true;
}

/** Leaves the cell being edited as it was. */
export function cancelDraft(): void {
    setState({ rejectedText: null });
    closeDraft();
}

/** Ends the editing of a cell from outside it: writes its text, or gives up a text that names no row. */
export function settleDraft(): void {
    if (!commitDraft())
        closeDraft();
}

function closeDraft(): void {
    const { draft, tables } = getState();

    if (draft === null)
        return;

    setState({ draft: null });
    const open = tables[draft.key];

    // The file changed while the cell was open, but the cell did not change, so nothing holds the new content back.
    if (open?.notice?.kind === 'conflict' && !isUnsaved(open))
        void reloadTable(draft.key, false);
}

/** Adds a row before the row at `index`. A table with numbers in its `Id` column gives the row the next number. */
export function addTableRow(key: string, index: number): void {
    const open = getState().tables[key];

    if (open?.table)
        commitTable(key, insertRow(open.table, index, [getNextId(open)]));
}

export function removeTableRow(key: string, index: number): void {
    const table = getState().tables[key]?.table;

    if (table)
        commitTable(key, removeRow(table, index));
}

export function moveTableRow(key: string, from: number, to: number): void {
    const table = getState().tables[key]?.table;

    if (table)
        commitTable(key, moveRow(table, from, to));
}

/** Saves a change to the columns, and shows it once the file holds it. Otherwise the table stays as it is. */
export async function saveColumns(key: string, change: (table: CsvTable) => CsvTable): Promise<TableSaveResult> {
    const result = await queueFileWork(key, async (): Promise<TableSaveResult> => {
        const open = getState().tables[key];

        if (open === undefined || open.table === null || isUnsaved(open))
            return { status: 'conflict' };

        const next = change(open.table);
        const written = await writeTable(open.path, next, false);

        if (written.status === 'saved') {
            updateTable(key, {
                table: next,
                savedTable: next,
                past: pushTable(open.past, open.table),
                future: [],
                largestId: Math.max(open.largestId, getLargestId(next)),
            });
        }

        return written;
    });

    if (result.status === 'conflict')
        await reloadTable(key, false);

    return result;
}

// Row numbers

const ID_COLUMN_PATTERN = /^id$/i;
const ID_PATTERN = /^\d{1,15}$/;

function getIds(table: CsvTable): string[] | null {
    if (!ID_COLUMN_PATTERN.test(getColumnNames(table)[0]))
        return null;

    return table.rows.map((_, row) => getValue(table, row, 0)).filter((id) => id !== '');
}

function getLargestId(table: CsvTable | null): number {
    const ids = table === null ? [] : getIds(table) ?? [];
    return ids.reduce((largest, id) => (ID_PATTERN.test(id) ? Math.max(largest, Number(id)) : largest), 0);
}

/** Number for a new row, or an empty string for a table whose first column holds something other than numbers. */
function getNextId({ table, largestId }: OpenTable): string {
    const ids = table === null ? null : getIds(table);
    return ids === null || ids.some((id) => !ID_PATTERN.test(id)) ? '' : String(largestId + 1);
}
