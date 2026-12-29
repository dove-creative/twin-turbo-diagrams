import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useMessages } from '../i18n/useMessages';
import { buildNodeMap } from '../model/diagram';
import { describeLine, describeNode } from '../model/selectionReference';
import type { DiagramNode } from '../model/types';
import { commitDiagram, useEditorStore } from '../store/editorStore';
import { IconButton } from '../ui/IconButton';
import { CloseIcon } from '../ui/icons';
import { getColumnNames, getValue, type CsvTable } from './csv';
import type { RowUse } from './relations';
import { changeBox, changeColumns, type ColumnChange } from './schemaSync';
import { removeTableRow, saveColumns } from './tableStore';

// Dialogs that ask before a change that reaches beyond the table: a row that other tables point at, and the columns,
// which the box describes and programs may check.

interface TableDialogProps {
    title: string;
    confirmLabel: string;
    isDisabled?: boolean;
    /** Whether the user has already chosen everything, so that the focus starts at the button that confirms. */
    isDecided?: boolean;
    onConfirm: () => void;
    onClose: () => void;
    children: ReactNode;
}

function TableDialog({
    title,
    confirmLabel,
    isDisabled = false,
    isDecided = false,
    onConfirm,
    onClose,
    children,
}: TableDialogProps) {
    const messages = useMessages();
    const ref = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const dialog = ref.current!;
        dialog.showModal();
        dialog.querySelector<HTMLElement>(isDecided ? '.primary' : 'input, select, .dialog-cancel')?.focus();
        return () => dialog.close();
    }, []);

    return (
        <dialog
            ref={ref}
            className="dialog file-dialog"
            aria-labelledby="table-dialog-title"
            onKeyDown={(event) => event.stopPropagation()}
            onCancel={(event) => {
                event.preventDefault();
                onClose();
            }}
        >
            <form
                className="table-dialog-form"
                onSubmit={(event) => {
                    event.preventDefault();

                    if (!isDisabled)
                        onConfirm();
                }}
            >
                <div className="panel-header">
                    <h2 id="table-dialog-title">{title}</h2>
                    <IconButton label={messages.common.close} onClick={onClose}>
                        <CloseIcon size={16} />
                    </IconButton>
                </div>
                <div className="dialog-body">{children}</div>
                <div className="button-row">
                    <button type="button" className="button dialog-cancel" onClick={onClose}>
                        {messages.common.cancel}
                    </button>
                    <button type="submit" className="button primary" disabled={isDisabled}>{confirmLabel}</button>
                </div>
            </form>
        </dialog>
    );
}

export interface RowRemoval {
    row: number;
    uses: RowUse[];
    /** Boxes that point at this table but whose own tables cannot be read. */
    unread: DiagramNode[];
}

export function RemoveRowDialog({ tableKey, removal, onClose }: {
    tableKey: string;
    removal: RowRemoval;
    onClose: () => void;
}) {
    const messages = useMessages().dataTable.rowDialog;
    const { row, uses, unread } = removal;
    return (
        <TableDialog
            title={messages.title}
            confirmLabel={messages.remove}
            onConfirm={() => {
                removeTableRow(tableKey, row);
                onClose();
            }}
            onClose={onClose}
        >
            {uses.length > 0 && (
                <>
                    <p>{messages.hint}</p>
                    <ul>
                        {uses.map(({ node, column, count }) => (
                            <li key={`${node.id}/${column}`}>{messages.use(describeNode(node), column, count)}</li>
                        ))}
                    </ul>
                </>
            )}
            {unread.length > 0 && <p>{messages.unread(unread.map(describeNode).join(', '))}</p>}
        </TableDialog>
    );
}

export interface ColumnDialogProps {
    tableKey: string;
    table: CsvTable;
    node: DiagramNode;
    kind: ColumnChange['kind'];
    /** Column to change, or the one that a new column follows. */
    column: number;
    /** Index that a column to move was dragged to. */
    place?: number;
    onClose: () => void;
}

/** Shows what a change to the columns does to the first line of the file and to the box, and makes it. */
export function ColumnDialog(props: ColumnDialogProps) {
    const { tableKey, table, node, kind, column, onClose } = props;
    const allMessages = useMessages();
    const messages = allMessages.dataTable.columnDialog;
    const diagram = useEditorStore((state) => state.diagram);
    const names = getColumnNames(table);
    const [name, setName] = useState(kind === 'rename' ? names[column] : '');
    const [place, setPlace] = useState(props.place ?? column);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const newName = name.trim();
    const change = getChange();
    const hasName = kind === 'insert' || kind === 'rename';
    const isTaken = hasName && names.some((other, index) => {
        return other === newName && !(kind === 'rename' && index === column);
    });
    const isUnchanged = kind === 'move' ? place === column : kind === 'rename' && newName === names[column];
    const isReady = !isUnchanged && !isTaken && (!hasName || newName !== '');
    const boxChange = changeBox(diagram, node.id, table, change);
    const valueCount = kind === 'remove'
        ? table.rows.filter((_, row) => getValue(table, row, column) !== '').length
        : 0;
    const nodeMap = buildNodeMap(diagram);

    function getChange(): ColumnChange {
        switch (kind) {
            case 'insert':
                return { kind, index: column + 1, name: newName };

            case 'rename':
                return { kind, index: column, name: newName };

            case 'remove':
                return { kind, index: column };

            case 'move':
                return { kind, from: column, to: place };
        }
    }

    const apply = async (): Promise<void> => {
        setIsSaving(true);
        setError(null);
        let before: CsvTable | null = null;
        const result = await saveColumns(tableKey, (current) => {
            before = current;
            return changeColumns(current, change);
        });

        if (result.status === 'saved') {
            // The box changes only once the file has the new columns, so that the two never differ by a failed save.
            if (before !== null)
                commitDiagram(changeBox(useEditorStore.getState().diagram, node.id, before, change).diagram);

            onClose();
            return;
        }

        setIsSaving(false);
        setError(result.status === 'conflict' ? messages.conflict : `${messages.failed}\n${result.message}`);
    };

    return (
        <TableDialog
            title={kind === 'insert' ? messages.titles.insert : `${messages.titles[kind]}: ${names[column]}`}
            confirmLabel={messages.apply}
            isDisabled={!isReady || isSaving}
            isDecided={props.place !== undefined}
            onConfirm={() => void apply()}
            onClose={onClose}
        >
            {hasName && (
                <label className="table-dialog-field">
                    <span className="field-label">{messages.name}</span>
                    <input
                        className="text-input"
                        value={name}
                        spellCheck={false}
                        onChange={(event) => setName(event.target.value)}
                    />
                    {isTaken && <span className="table-dialog-error" role="alert">{messages.takenName}</span>}
                    {newName === '' && <span className="hint">{messages.emptyName}</span>}
                </label>
            )}
            {kind === 'move' && (
                <label className="table-dialog-field">
                    <span className="field-label">{messages.place}</span>
                    <select
                        className="select"
                        value={place}
                        onChange={(event) => setPlace(Number(event.target.value))}
                    >
                        {names.map((_, index) => {
                            const others = names.filter((_name, other) => other !== column);
                            const label = index === 0 ? messages.first : messages.after(others[index - 1]);
                            return <option key={index} value={index}>{label}</option>;
                        })}
                    </select>
                </label>
            )}
            <h3 className="field-label">{messages.header}</h3>
            <dl className="column-header-change">
                <dt>{messages.headerBefore}</dt>
                <dd>{formatHeader(table)}</dd>
                <dt>{messages.headerAfter}</dt>
                <dd>{isReady ? formatHeader(changeColumns(table, change)) : formatHeader(table)}</dd>
            </dl>
            {valueCount > 0 && <p>{messages.lostValues(valueCount)}</p>}
            <h3 className="field-label">{messages.box}</h3>
            <p>{boxChange.keptBecause === null ? messages.changes[kind] : messages.kept[boxChange.keptBecause]}</p>
            {boxChange.removedLines.length > 0 && (
                <>
                    <p>{messages.removedLines}</p>
                    <ul>
                        {boxChange.removedLines.map((line) => <li key={line.id}>{describeLine(line, nodeMap)}</li>)}
                    </ul>
                </>
            )}
            <p className="hint">{messages.warning}</p>
            {error !== null && <p className="table-dialog-error" role="alert">{error}</p>}
        </TableDialog>
    );
}

function formatHeader(table: CsvTable): string {
    return table.header.cells.map((cell) => cell.raw).join(',');
}
