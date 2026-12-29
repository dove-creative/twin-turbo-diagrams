import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useMessages } from '../i18n/useMessages';
import { buildNodeMap } from '../model/diagram';
import { describeNode } from '../model/selectionReference';
import type { CellRef, DiagramNode } from '../model/types';
import { useEditorStore } from '../store/editorStore';
import { IconButton } from '../ui/IconButton';
import {
    ArrowDownIcon,
    ArrowUpIcon,
    MinusIcon,
    PlusIcon,
    RedoIcon,
    RenameIcon,
    SwapColumnsIcon,
    UndoIcon,
} from '../ui/icons';
import { TextFileView } from '../ui/TextFileView';
import { findColumn, type CsvProblem, type CsvTable } from './csv';
import {
    compareColumns,
    countMissing,
    findRowUses,
    getJoinedTables,
    getRowNames,
    getSchemaRows,
    getTableLink,
    readRelations,
} from './relations';
import type { ColumnChange } from './schemaSync';
import { ColumnDialog, RemoveRowDialog, type RowRemoval } from './TableDialogs';
import { TableGrid, type ColumnTarget } from './TableGrid';
import {
    addTableRow,
    clearRejectedText,
    commitDraft,
    findTable,
    moveTableRow,
    openTables,
    redoTable,
    reloadTable,
    removeTableRow,
    saveTable,
    undoTable,
    useTableStore,
    type OpenTable,
} from './tableStore';

type OpenDialog =
    | { kind: 'remove-row'; removal: RowRemoval }
    | { kind: 'column'; change: ColumnChange['kind']; place?: number };

/**
 * Part of the bottom panel for a box that links to a CSV file: the name of the box with what its table lacks, and the
 * table to edit. `link` is the link of the box, and `children` the buttons that switch to the other views.
 */
export function DataTableSection({ node, link, children }: { node: DiagramNode; link: string; children: ReactNode }) {
    const messages = useMessages();
    const text = messages.dataTable;
    const diagram = useEditorStore((state) => state.diagram);
    const filePath = useEditorStore((state) => state.filePath);
    const sources = useTableStore((state) => state.sources);
    const tables = useTableStore((state) => state.tables);
    const rejectedText = useTableStore((state) => state.rejectedText);
    const source = sources[link];
    const open = findTable({ sources, tables }, link);
    const table = open?.table ?? null;
    const links = [...new Set([link, ...getJoinedTables(diagram, node).map((joined) => getTableLink(joined)!)])];
    const linkList = links.join('\n');

    // The tables around this one give the names of the rows that it points at, and tell which rows are in use.
    useEffect(() => void openTables(linkList.split('\n')), [linkList, filePath]);

    const getTable = (candidate: DiagramNode): CsvTable | null | undefined => {
        const found = findTable({ sources, tables }, getTableLink(candidate) ?? '');
        return found === undefined ? undefined : found?.table ?? null;
    };
    const relations = useMemo(() => readRelations(diagram, node, getTable), [diagram, node, sources, tables]);
    const difference = useMemo(() => {
        return table === null ? null : compareColumns(getSchemaRows(diagram, node), table);
    }, [diagram, node, table]);
    const targets = useMemo(() => {
        const nodeMap = buildNodeMap(diagram);
        return new Map(relations.references.map(({ column, targetId, targetColumn }): [number, ColumnTarget] => {
            const target = nodeMap.get(targetId)!;
            const names = getRowNames(getTable(target)!, targetColumn);
            return [findColumn(table!, column), { tableName: describeNode(target), columnName: targetColumn, names }];
        }));
    }, [relations]);
    const missingCount = useMemo(() => relations.references.reduce((count, { column }) => {
        return count + countMissing(table!, column, targets.get(findColumn(table!, column))!.names);
    }, 0), [targets]);

    let content;

    if (filePath === null)
        content = <TableMessage text={text.unsavedDocument} />;
    else if (source === undefined || source.status === 'loading')
        content = <TableMessage text={text.loading} />;
    else if (source.status !== 'open')
        content = (
            <>
                <TableMessage text={text.unavailable[source.status]}>
                    <button type="button" className="button" onClick={() => void openTables([link])}>
                        {text.readAgain}
                    </button>
                </TableMessage>
                {source.status === 'not-utf8' && <TextFileView path={source.path} label={link} />}
            </>
        );
    else if (open && table === null)
        content = (
            <>
                <TableMessage text={describeProblem(open.problem!)} />
                <TextFileView path={open.path} label={link} />
            </>
        );
    else if (open && table !== null)
        content = (
            <DataTable
                key={source.key}
                tableKey={source.key}
                open={open}
                table={table}
                node={node}
                targets={targets}
                getTable={getTable}
            />
        );

    function describeProblem(problem: CsvProblem): string {
        switch (problem.kind) {
            case 'empty':
                return text.problems.empty;

            case 'open-quote':
                return text.problems.openQuote(problem.line);

            case 'cell-count':
                return text.problems.cellCount(problem.line, problem.expected, problem.actual);
        }
    }

    return (
        <>
            <div className="memo-section-heading data-table-heading">
                <h2>{text.title}</h2>
                <span className="memo-section-target" title={link}>{describeNode(node)}</span>
                {table !== null && <span className="memo-section-target">{text.rowCount(table.rows.length)}</span>}
                {rejectedText !== null && (
                    <p className="data-table-warning" role="alert">{text.rejected(rejectedText)}</p>
                )}
                {missingCount > 0 && <p className="data-table-warning">{text.missing(missingCount)}</p>}
                {relations.issues.map(({ kind, column }) => (
                    <p key={column} className="data-table-warning">{text.issues[kind](column)}</p>
                ))}
                {difference !== null && difference.onlyInBox.length > 0 && (
                    <p className="data-table-warning">{text.onlyInBox(difference.onlyInBox.join(', '))}</p>
                )}
                {difference !== null && difference.onlyInTable.length > 0 && (
                    <p className="data-table-warning">{text.onlyInTable(difference.onlyInTable.join(', '))}</p>
                )}
                {children}
            </div>
            <div className="memo-section-body data-table-body">{content}</div>
        </>
    );
}

function TableMessage({ text, children }: { text: string; children?: ReactNode }) {
    return (
        <div className="empty-state">
            <p>{text}</p>
            {children}
        </div>
    );
}

interface DataTableProps {
    tableKey: string;
    open: OpenTable;
    table: CsvTable;
    node: DiagramNode;
    targets: ReadonlyMap<number, ColumnTarget>;
    getTable: (node: DiagramNode) => CsvTable | null | undefined;
}

/** The table with the buttons that change its rows and columns. */
function DataTable({ tableKey, open, table, node, targets, getTable }: DataTableProps) {
    const messages = useMessages().dataTable;
    const diagram = useEditorStore((state) => state.diagram);
    const [activeCell, setActiveCell] = useState<CellRef>({ row: 0, column: 0 });
    const [dialog, setDialog] = useState<OpenDialog | null>(null);
    const rowCount = table.rows.length;
    const columnCount = table.header.cells.length;
    // Another program, an undo or a removed row may leave the table smaller than it was.
    const active = {
        row: Math.min(activeCell.row, rowCount - 1),
        column: Math.min(activeCell.column, columnCount - 1),
    };

    /** Does something with the table once the cell being edited is written. */
    const act = (action: () => void) => (): void => {
        if (commitDraft())
            action();
    };

    const addRow = act(() => {
        addTableRow(tableKey, active.row + 1);
        setActiveCell({ row: active.row + 1, column: active.column });
    });

    const removeRow = act(() => {
        const { uses, unread } = findRowUses(diagram, node, active.row, getTable);

        if (uses.length > 0 || unread.length > 0)
            setDialog({ kind: 'remove-row', removal: { row: active.row, uses, unread } });
        else
            removeTableRow(tableKey, active.row);
    });

    const moveRow = (direction: 1 | -1) => act(() => {
        moveTableRow(tableKey, active.row, active.row + direction);
        setActiveCell({ row: active.row + direction, column: active.column });
    });

    const openColumnDialog = (change: ColumnChange['kind'], place?: number) => act(() => {
        // Columns change only in a table that is in step with its file.
        if (useTableStore.getState().tables[tableKey]?.notice === null)
            setDialog({ kind: 'column', change, place });
    });

    const isRowActive = active.row >= 0;
    const isInStep = open.notice === null;

    return (
        <>
            {/* Buttons leave the focus in the table, so that the keys go on working there. */}
            <div
                className="data-table-toolbar"
                role="toolbar"
                aria-label={messages.toolbar}
                onMouseDown={(event) => event.preventDefault()}
            >
                <span className="data-table-toolbar-label">{messages.row}</span>
                <IconButton label={messages.addRow} onClick={addRow}><PlusIcon size={15} /></IconButton>
                <IconButton label={messages.removeRow} isDisabled={!isRowActive} onClick={removeRow}>
                    <MinusIcon size={15} />
                </IconButton>
                <IconButton label={messages.moveRowUp} isDisabled={active.row <= 0} onClick={moveRow(-1)}>
                    <ArrowUpIcon size={15} />
                </IconButton>
                <IconButton
                    label={messages.moveRowDown}
                    isDisabled={!isRowActive || active.row === rowCount - 1}
                    onClick={moveRow(1)}
                >
                    <ArrowDownIcon size={15} />
                </IconButton>
                <span className="data-table-toolbar-label">{messages.column}</span>
                <IconButton label={messages.addColumn} isDisabled={!isInStep} onClick={openColumnDialog('insert')}>
                    <PlusIcon size={15} />
                </IconButton>
                <IconButton
                    label={messages.removeColumn}
                    isDisabled={!isInStep || columnCount <= 1}
                    onClick={openColumnDialog('remove')}
                >
                    <MinusIcon size={15} />
                </IconButton>
                <IconButton label={messages.renameColumn} isDisabled={!isInStep} onClick={openColumnDialog('rename')}>
                    <RenameIcon size={15} />
                </IconButton>
                <IconButton
                    label={messages.moveColumn}
                    isDisabled={!isInStep || columnCount <= 1}
                    onClick={openColumnDialog('move')}
                >
                    <SwapColumnsIcon size={15} />
                </IconButton>
                <span className="data-table-toolbar-space" />
                <IconButton
                    label={messages.undo}
                    isDisabled={open.past.length === 0}
                    onClick={act(() => undoTable(tableKey))}
                >
                    <UndoIcon size={15} />
                </IconButton>
                <IconButton
                    label={messages.redo}
                    isDisabled={open.future.length === 0}
                    onClick={act(() => redoTable(tableKey))}
                >
                    <RedoIcon size={15} />
                </IconButton>
            </div>
            <TableNoticeBar tableKey={tableKey} open={open} />
            <TableGrid
                tableKey={tableKey}
                table={table}
                label={describeNode(node)}
                targets={targets}
                active={active}
                onActivate={(cell) => {
                    clearRejectedText();
                    setActiveCell(cell);
                }}
                onRenameColumn={(column) => {
                    setActiveCell({ row: active.row, column });
                    openColumnDialog('rename')();
                }}
                onMoveColumn={!isInStep ? null : (from, to) => {
                    setActiveCell({ row: active.row, column: from });
                    openColumnDialog('move', to)();
                }}
            />
            {dialog?.kind === 'remove-row' && (
                <RemoveRowDialog tableKey={tableKey} removal={dialog.removal} onClose={() => setDialog(null)} />
            )}
            {dialog?.kind === 'column' && (
                <ColumnDialog
                    tableKey={tableKey}
                    table={table}
                    node={node}
                    kind={dialog.change}
                    column={active.column}
                    place={dialog.place}
                    onClose={() => setDialog(null)}
                />
            )}
        </>
    );
}

/** Tells about a problem with keeping the table and its file in step, and offers the ways out. */
function TableNoticeBar({ tableKey, open }: { tableKey: string; open: OpenTable }) {
    const messages = useMessages();

    switch (open.notice?.kind) {
        case undefined:
            return null;

        case 'conflict':
            return (
                <div className="data-table-notice" role="alert">
                    <span>{messages.dataTable.conflict}</span>
                    <button type="button" className="button" onClick={() => void reloadTable(tableKey, true)}>
                        {messages.fileNotice.reload}
                    </button>
                    <button type="button" className="button" onClick={() => void saveTable(tableKey, true)}>
                        {messages.fileNotice.overwrite}
                    </button>
                </div>
            );

        case 'save-failed':
            return (
                <div className="data-table-notice" role="alert">
                    <span>{messages.dataTable.saveFailed} {open.notice.message}</span>
                    <button type="button" className="button" onClick={() => void saveTable(tableKey)}>
                        {messages.fileNotice.saveAgain}
                    </button>
                </div>
            );
    }
}
