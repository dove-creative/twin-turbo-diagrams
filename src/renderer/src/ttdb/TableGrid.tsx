import {
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type ClipboardEvent,
    type KeyboardEvent,
    type MouseEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { joinClassNames } from '../dom';
import { useMessages } from '../i18n/useMessages';
import type { CellRef } from '../model/types';
import { getColumnNames, getValue, type CsvTable } from './csv';
import { searchRowNames, type RowNames } from './relations';
import {
    cancelDraft,
    commitDraft,
    moveTableRow,
    redoTable,
    setCellText,
    setDraftText,
    settleDraft,
    startDraft,
    undoTable,
    useTableStore,
} from './tableStore';

// Cells of a data table. A text box lies over the active cell and always has the focus: unseen while the user moves
// between the cells, and as the editor of the cell once the user types. So a letter that an input method composes goes
// into the cell from its first key on. Only the rows in view are drawn.

/** Column whose values point at the rows of another table. */
export interface ColumnTarget {
    tableName: string;
    columnName: string;
    names: RowNames;
}

interface TableGridProps {
    tableKey: string;
    table: CsvTable;
    label: string;
    /** Columns that point at other tables, by their indexes. */
    targets: ReadonlyMap<number, ColumnTarget>;
    /** Cell that the keys and the toolbar act on. Its row is -1 in a table without rows. */
    active: CellRef;
    onActivate: (cell: CellRef) => void;
    onRenameColumn: (column: number) => void;
    /** Asks to move a column that was dragged to the index `to`, or `null` while columns cannot change. */
    onMoveColumn: ((from: number, to: number) => void) | null;
}

/** Row or column pressed at its number or name, which moves once the mouse goes far enough. */
interface Press {
    kind: 'row' | 'column';
    from: number;
    startX: number;
    startY: number;
}

const ROW_HEIGHT = 26;
const HEADER_HEIGHT = 28;
const ROW_NUMBER_WIDTH = 48;
const COLUMN_WIDTH = { min: 64, max: 320 };
/** Width that the editor of a narrow cell takes at least. */
const MIN_EDITOR_WIDTH = 160;
/** Rows drawn above and below those in view, so that scrolling shows no gaps. */
const EXTRA_ROWS = 6;
/** Rows whose texts decide the widths of the columns. */
const MEASURED_ROWS = 500;
/** Rows of another table that the list below a cell shows at once. */
const MAX_LISTED_ROWS = 200;
const LIST_HEIGHT = 220;
/** Distance that the mouse goes before a press on a row number or a column name drags it. */
const DRAG_DISTANCE = 4;
/** Distance from the edges of the table within which a drag scrolls it, and how far it scrolls each time. */
const DRAG_SCROLL = { margin: 24, step: 10, interval: 30 };

export function TableGrid({
    tableKey,
    table,
    label,
    targets,
    active,
    onActivate,
    onRenameColumn,
    onMoveColumn,
}: TableGridProps) {
    const messages = useMessages().dataTable;
    const draft = useTableStore((state) => (state.draft?.key === tableKey ? state.draft : null));
    const scrollerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const [scrollTop, setScrollTop] = useState(0);
    const [height, setHeight] = useState(0);
    // Row of the other table picked with the arrow keys or the mouse, or `null` for the best match of the text.
    const [picked, setPicked] = useState<number | null>(null);
    const [press, setPress] = useState<Press | null>(null);
    // Edge between two rows or columns to which the pressed one goes, or `null` until it is dragged.
    const [dropEdge, setDropEdge] = useState<number | null>(null);
    const columnNames = useMemo(() => getColumnNames(table), [table]);
    const columnWidths = useMemo(() => measureColumns(table, targets), [table, targets]);
    const columnEdges = columnWidths.reduce((edges, width) => [...edges, edges.at(-1)! + width], [ROW_NUMBER_WIDTH]);
    const width = columnEdges.at(-1)!;
    const rowCount = table.rows.length;
    const firstRow = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - EXTRA_ROWS);
    const lastRow = Math.min(rowCount, Math.ceil((scrollTop + height) / ROW_HEIGHT) + EXTRA_ROWS);
    const gridTemplateColumns = [ROW_NUMBER_WIDTH, ...columnWidths].map((size) => `${size}px`).join(' ');
    const isEditing = draft !== null;
    const names = draft?.names ?? null;
    const options = useMemo(() => {
        return names === null || draft === null ? [] : searchRowNames(draft.isUntouched ? '' : draft.text, names);
    }, [names, draft]);
    const optionIndex = picked ?? findBestOption();

    useEffect(() => {
        const scroller = scrollerRef.current!;
        const observer = new ResizeObserver(() => setHeight(scroller.clientHeight));
        observer.observe(scroller);
        return () => observer.disconnect();
    }, []);

    // Another box or the memo may take the place of the table while a cell is open.
    useEffect(() => settleDraft, []);

    useEffect(() => setPicked(null), [draft?.text, isEditing]);

    // The drag goes on over several draws of the table, so its listeners read what the last one had.
    const latest = useRef({ table, columnEdges, active, onActivate, onMoveColumn });
    latest.current = { table, columnEdges, active, onActivate, onMoveColumn };

    useEffect(() => {
        if (press === null)
            return;

        const scroller = scrollerRef.current!;
        const isRow = press.kind === 'row';
        let mouse: { x: number; y: number } | null = null;
        let draggedTable: CsvTable | null = null;
        const stop = (): void => setPress(null);

        const findEdge = ({ x, y }: { x: number; y: number }): number => {
            const rect = scroller.getBoundingClientRect();

            if (isRow) {
                const top = y - rect.top - scroller.clientTop - HEADER_HEIGHT + scroller.scrollTop;
                return Math.min(latest.current.table.rows.length, Math.max(0, Math.round(top / ROW_HEIGHT)));
            }

            const left = x - rect.left - scroller.clientLeft + scroller.scrollLeft;
            const distances = latest.current.columnEdges.map((edge) => Math.abs(edge - left));
            return distances.indexOf(Math.min(...distances));
        };

        const handleMove = (event: globalThis.MouseEvent): void => {
            // The button may have come up outside the window.
            if ((event.buttons & 1) === 0) {
                stop();
                return;
            }

            const distance = Math.hypot(event.clientX - press.startX, event.clientY - press.startY);

            if (mouse === null && distance < DRAG_DISTANCE)
                return;

            mouse = { x: event.clientX, y: event.clientY };
            draggedTable ??= latest.current.table;
            setDropEdge(findEdge(mouse));
        };

        const handleUp = (event: globalThis.MouseEvent): void => {
            if (event.button !== 0)
                return;

            stop();

            // Another program may have changed the rows and columns meanwhile, so the numbers mean others now.
            if (mouse === null || draggedTable !== latest.current.table)
                return;

            const edge = findEdge({ x: event.clientX, y: event.clientY });
            const to = edge > press.from ? edge - 1 : edge;

            if (to === press.from)
                return;

            if (isRow) {
                moveTableRow(tableKey, press.from, to);
                latest.current.onActivate({ row: to, column: latest.current.active.column });
            } else {
                latest.current.onMoveColumn?.(press.from, to);
            }
        };

        const handleKey = (event: globalThis.KeyboardEvent): void => {
            // Keys would change the table under the drag.
            event.preventDefault();
            event.stopPropagation();

            if (event.key === 'Escape')
                stop();
        };

        const scroll = (): void => {
            if (mouse === null)
                return;

            const rect = scroller.getBoundingClientRect();
            const { margin, step: distance } = DRAG_SCROLL;
            const getStep = (at: number, start: number, end: number): number => {
                return at < start + margin ? -distance : at > end - margin ? distance : 0;
            };

            if (isRow)
                scroller.scrollTop += getStep(mouse.y, rect.top + HEADER_HEIGHT, rect.top + scroller.clientHeight);
            else
                scroller.scrollLeft += getStep(mouse.x, rect.left + ROW_NUMBER_WIDTH, rect.left + scroller.clientWidth);

            setDropEdge(findEdge(mouse));
        };

        const timer = window.setInterval(scroll, DRAG_SCROLL.interval);
        window.addEventListener('mousemove', handleMove);
        window.addEventListener('mouseup', handleUp);
        window.addEventListener('keydown', handleKey, true);
        window.addEventListener('blur', stop);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener('mousemove', handleMove);
            window.removeEventListener('mouseup', handleUp);
            window.removeEventListener('keydown', handleKey, true);
            window.removeEventListener('blur', stop);
            setDropEdge(null);
        };
    }, [press, tableKey]);

    // Brings the active cell into view, out from under the names of the columns and the numbers of the rows.
    useLayoutEffect(() => {
        const scroller = scrollerRef.current!;

        if (active.row < 0)
            return;

        const top = active.row * ROW_HEIGHT;
        const left = columnEdges[active.column];
        const viewHeight = scroller.clientHeight - HEADER_HEIGHT;

        if (top < scroller.scrollTop)
            scroller.scrollTop = top;
        else if (top + ROW_HEIGHT > scroller.scrollTop + viewHeight)
            scroller.scrollTop = top + ROW_HEIGHT - viewHeight;

        if (left - ROW_NUMBER_WIDTH < scroller.scrollLeft)
            scroller.scrollLeft = left - ROW_NUMBER_WIDTH;
        else if (columnEdges[active.column + 1] > scroller.scrollLeft + scroller.clientWidth)
            scroller.scrollLeft = columnEdges[active.column + 1] - scroller.clientWidth;
    }, [active.row, active.column, isEditing]);

    // A cell opened with its value has the caret at the end of it, or the whole value selected to search for another.
    useLayoutEffect(() => {
        const input = inputRef.current!;

        if (draft?.isUntouched)
            input.setSelectionRange(draft.names === null ? input.value.length : 0, input.value.length);
    }, [isEditing]);

    /** Row of the other table that the text means, or -1. Text without a match in full means the first row listed. */
    function findBestOption(): number {
        const typed = draft?.text.trim() ?? '';
        const byValue = options.findIndex(([value]) => value === typed);

        if (byValue >= 0 || typed === '' || draft?.isUntouched)
            return byValue;

        const byName = options.findIndex(([, name]) => name === typed);
        return byName >= 0 ? byName : Math.min(0, options.length - 1);
    }

    const focus = (): void => inputRef.current?.focus({ preventScroll: true });

    const move = (rows: number, columns: number): void => {
        onActivate({
            row: Math.min(rowCount - 1, Math.max(Math.min(0, rowCount - 1), active.row + rows)),
            column: Math.min(columnNames.length - 1, Math.max(0, active.column + columns)),
        });
    };

    /** Goes to the next or the last cell in reading order. Returns `false` at the ends of the table. */
    const step = (direction: 1 | -1): boolean => {
        const column = active.column + direction;

        if (column >= 0 && column < columnNames.length)
            move(0, direction);
        else if (active.row + direction >= 0 && active.row + direction < rowCount)
            onActivate({ row: active.row + direction, column: direction > 0 ? 0 : columnNames.length - 1 });
        else
            return false;

        return true;
    };

    const edit = ({ row, column }: CellRef): void => {
        const text = table.rows[row]?.cells[column]?.text;

        if (text !== undefined) {
            const target = targets.get(column);
            startDraft({ key: tableKey, row, column, text, isUntouched: true, names: target?.names ?? null });
        }
    };

    /** Writes the cell being edited, with the row picked from the list if there is one. */
    const finish = (): boolean => {
        const option = options[optionIndex];

        if (option !== undefined && (picked !== null || !draft?.isUntouched))
            setDraftText(option[0]);

        return commitDraft();
    };

    const handleDraftKey = (event: KeyboardEvent<HTMLTextAreaElement>): boolean => {
        switch (event.key) {
            case 'Escape':
                cancelDraft();
                return true;

            case 'Enter':
                if (event.altKey && names === null) {
                    const input = event.currentTarget;
                    input.setRangeText('\n', input.selectionStart, input.selectionEnd, 'end');
                    setDraftText(input.value);
                } else if (finish()) {
                    move(event.shiftKey ? -1 : 1, 0);
                }

                return true;

            case 'Tab':
                if (finish())
                    step(event.shiftKey ? -1 : 1);

                return true;

            case 'ArrowUp':
            case 'ArrowDown': {
                if (names === null)
                    return false;

                const next = optionIndex + (event.key === 'ArrowDown' ? 1 : -1);
                setPicked(options.length === 0 ? null : Math.min(options.length - 1, Math.max(0, next)));
                return true;
            }

            default:
                return false;
        }
    };

    const handleGridKey = (event: KeyboardEvent<HTMLTextAreaElement>): boolean => {
        const hasModifier = event.ctrlKey || event.metaKey;
        const page = Math.max(1, Math.floor(height / ROW_HEIGHT) - 2);

        // Letter shortcuts go by the place of the key, so they also work while a Korean input mode is on.
        if (hasModifier && (event.code === 'KeyZ' || event.code === 'KeyY')) {
            if (event.code === 'KeyY' || event.shiftKey)
                redoTable(tableKey);
            else
                undoTable(tableKey);

            return true;
        }

        switch (event.key) {
            case 'ArrowUp':
            case 'ArrowDown': {
                const direction = event.key === 'ArrowUp' ? -1 : 1;

                if (event.altKey)
                    moveTableRow(tableKey, active.row, active.row + direction);

                move(hasModifier ? direction * rowCount : direction, 0);
                return true;
            }

            case 'ArrowLeft':
            case 'ArrowRight':
                move(0, (event.key === 'ArrowLeft' ? -1 : 1) * (hasModifier ? columnNames.length : 1));
                return true;

            case 'Home':
            case 'End': {
                const direction = event.key === 'Home' ? -1 : 1;
                move(hasModifier ? direction * rowCount : 0, direction * columnNames.length);
                return true;
            }

            case 'PageUp':
            case 'PageDown':
                move(event.key === 'PageUp' ? -page : page, 0);
                return true;

            case 'Tab':
                return step(event.shiftKey ? -1 : 1);

            case 'Enter':
            case 'F2':
                edit(active);
                return true;

            case 'Delete':
            case 'Backspace':
                setCellText(tableKey, active.row, active.column, '', null);
                return true;

            // Gives the keyboard back to the canvas.
            case 'Escape':
                event.currentTarget.blur();
                return true;

            default:
                return false;
        }
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
        if (event.nativeEvent.isComposing)
            return;

        if (isEditing ? handleDraftKey(event) : handleGridKey(event))
            event.preventDefault();
    };

    const handleChange = (text: string): void => {
        if (isEditing) {
            setDraftText(text);
        } else if (active.row >= 0) {
            const target = targets.get(active.column);
            startDraft({ key: tableKey, ...active, text, isUntouched: false, names: target?.names ?? null });
        }
    };

    const handleCopy = (event: ClipboardEvent, cuts: boolean): void => {
        const text = table.rows[active.row]?.cells[active.column]?.text;

        if (isEditing || text === undefined)
            return;

        event.preventDefault();
        event.clipboardData.setData('text/plain', text);

        if (cuts)
            setCellText(tableKey, active.row, active.column, '', null);
    };

    const handlePaste = (event: ClipboardEvent): void => {
        if (isEditing || active.row < 0)
            return;

        event.preventDefault();
        // Spreadsheets end the text of a copied cell with a line break.
        const text = event.clipboardData.getData('text/plain').replace(/\r?\n$/, '');
        const target = targets.get(active.column);
        setCellText(tableKey, active.row, active.column, text, target?.names ?? null);
    };

    /** Goes to a cell under the mouse, without taking the focus off the text box. */
    const handleCellMouseDown = (event: MouseEvent, cell: CellRef): void => {
        if (event.button === 0 && !(isEditing && draft.row === cell.row && draft.column === cell.column))
            goTo(event, cell);
    };

    /** Goes to a row or column pressed at its number or name, which a drag then moves. */
    const handlePress = (event: MouseEvent, kind: Press['kind'], from: number): void => {
        if (event.button !== 0)
            return;

        const cell = kind === 'row' ? { row: from, column: active.column } : { row: active.row, column: from };

        if (goTo(event, cell) && (kind === 'row' || onMoveColumn !== null))
            setPress({ kind, from, startX: event.clientX, startY: event.clientY });
    };

    const goTo = (event: MouseEvent, cell: CellRef): boolean => {
        event.preventDefault();
        const isWritten = commitDraft();

        if (isWritten)
            onActivate(cell);

        focus();
        return isWritten;
    };

    const isDragged = (kind: Press['kind'], index: number): boolean => {
        return dropEdge !== null && press?.kind === kind && press.from === index;
    };

    /** Line at the edge where the dragged row or column goes. Its own two edges leave it in place, so they have none. */
    const getDropLine = (kind: Press['kind']) => {
        if (dropEdge === null || press?.kind !== kind || dropEdge === press.from || dropEdge === press.from + 1)
            return null;

        const style = kind === 'row' ? { top: dropEdge * ROW_HEIGHT - 1 } : { left: columnEdges[dropEdge] - 1 };
        return <div className={`data-grid-drop-line is-${kind}`} style={style} />;
    };

    return (
        <div
            ref={scrollerRef}
            className={joinClassNames('data-grid', dropEdge !== null && 'is-dragging')}
            role="grid"
            aria-label={label}
            aria-rowcount={rowCount + 1}
            aria-colcount={columnNames.length}
            onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
        >
            <div className="data-grid-header" role="row" style={{ gridTemplateColumns, width, height: HEADER_HEIGHT }}>
                <div className="data-grid-corner" />
                {columnNames.map((name, column) => {
                    const target = targets.get(column);
                    const title = target && messages.pointsAt(target.tableName, target.columnName);
                    return (
                        <div
                            key={column}
                            role="columnheader"
                            className={joinClassNames(
                                'data-grid-name',
                                column === active.column && 'is-active',
                                isDragged('column', column) && 'is-dragged',
                            )}
                            title={`${title === undefined ? name : `${name} → ${title}`}\n${messages.dragColumn}`}
                            onMouseDown={(event) => handlePress(event, 'column', column)}
                            onDoubleClick={() => onRenameColumn(column)}
                        >
                            {name}
                            {target && <span className="data-grid-target"> → {target.tableName}</span>}
                        </div>
                    );
                })}
                {getDropLine('column')}
            </div>
            <div className="data-grid-rows" style={{ width, height: rowCount * ROW_HEIGHT }}>
                {table.rows.slice(firstRow, lastRow).map(({ cells }, index) => {
                    const row = firstRow + index;
                    return (
                        <div
                            key={row}
                            className={joinClassNames('data-grid-row', isDragged('row', row) && 'is-dragged')}
                            role="row"
                            aria-rowindex={row + 2}
                            style={{ gridTemplateColumns, top: row * ROW_HEIGHT, height: ROW_HEIGHT }}
                        >
                            <div
                                className={joinClassNames('data-grid-number', row === active.row && 'is-active')}
                                title={messages.dragRow}
                                onMouseDown={(event) => handlePress(event, 'row', row)}
                            >
                                {row + 1}
                            </div>
                            {cells.map(({ text }, column) => {
                                const isActive = row === active.row && column === active.column;
                                const target = targets.get(column);
                                const value = getValue(table, row, column);
                                const name = target?.names.get(value);
                                const isMissing = target !== undefined && value !== '' && name === undefined;
                                return (
                                    <div
                                        key={column}
                                        role="gridcell"
                                        className={joinClassNames(
                                            'data-grid-cell',
                                            isActive && 'is-active',
                                            isMissing && 'is-missing',
                                            isDragged('column', column) && 'is-dragged',
                                        )}
                                        title={isMissing ? messages.missingRow(target.tableName) : undefined}
                                        onMouseDown={(event) => handleCellMouseDown(event, { row, column })}
                                        onDoubleClick={() => edit({ row, column })}
                                    >
                                        {text.replaceAll('\n', ' ↵ ')}
                                        {name && <span className="data-grid-row-name"> {name}</span>}
                                    </div>
                                );
                            })}
                        </div>
                    );
                })}
                {getDropLine('row')}
                {getDropLine('column')}
                <textarea
                    ref={inputRef}
                    className={joinClassNames('data-grid-input', isEditing && 'is-editing')}
                    rows={1}
                    spellCheck={false}
                    aria-label={messages.cell(columnNames[active.column], active.row + 1)}
                    aria-expanded={isEditing && names !== null}
                    value={draft?.text ?? ''}
                    style={getInputStyle()}
                    onChange={(event) => handleChange(event.target.value)}
                    onKeyDown={handleKeyDown}
                    onCopy={(event) => handleCopy(event, false)}
                    onCut={(event) => handleCopy(event, true)}
                    onPaste={handlePaste}
                    onBlur={settleDraft}
                />
            </div>
            {isEditing && names !== null && (
                <RowNameList
                    anchor={inputRef}
                    options={options}
                    index={optionIndex}
                    emptyText={/^\d*$/.test(draft.text.trim()) ? null : messages.noMatch}
                    onPick={([value]) => {
                        setDraftText(value);
                        commitDraft();
                        focus();
                    }}
                />
            )}
        </div>
    );

    function getInputStyle() {
        const lineCount = isEditing ? draft.text.split('\n').length : 1;
        const cellWidth = columnWidths[active.column];
        return {
            left: columnEdges[active.column],
            top: Math.max(0, active.row) * ROW_HEIGHT,
            width: isEditing ? Math.max(MIN_EDITOR_WIDTH, cellWidth) : cellWidth,
            height: ROW_HEIGHT + (Math.min(lineCount, 8) - 1) * 18,
        };
    }
}

interface RowNameListProps {
    anchor: { current: HTMLElement | null };
    options: [value: string, name: string][];
    index: number;
    /** Text to show without options, or `null` for a number, which may stay although no row has it. */
    emptyText: string | null;
    onPick: (option: [value: string, name: string]) => void;
}

/** Rows of another table that a cell may point at. It lies over the panel, above the cell when no space is below. */
function RowNameList({ anchor, options, index, emptyText, onPick }: RowNameListProps) {
    const ref = useRef<HTMLDivElement>(null);
    const first = Math.max(0, Math.min(index - MAX_LISTED_ROWS / 2, options.length - MAX_LISTED_ROWS));

    // The cell moves as the table scrolls, which draws the grid and this list again.
    useLayoutEffect(() => {
        const list = ref.current;
        const rect = anchor.current?.getBoundingClientRect();

        if (list === null || rect === undefined)
            return;

        const isBelow = rect.bottom + Math.min(list.scrollHeight, LIST_HEIGHT) <= window.innerHeight;
        list.style.left = `${rect.left}px`;
        list.style.minWidth = `${rect.width}px`;
        list.style.top = isBelow ? `${rect.bottom}px` : '';
        list.style.bottom = isBelow ? '' : `${window.innerHeight - rect.top}px`;
    });

    useLayoutEffect(() => {
        ref.current?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
    }, [index, options]);

    if (options.length === 0 && emptyText === null)
        return null;

    return createPortal(
        <div
            ref={ref}
            className="row-name-list"
            role="listbox"
            style={{ maxHeight: LIST_HEIGHT }}
            onMouseDown={(event) => event.preventDefault()}
        >
            {options.length === 0 && <div className="row-name-empty">{emptyText}</div>}
            {options.slice(first, first + MAX_LISTED_ROWS).map((option, offset) => (
                <div
                    key={option[0]}
                    role="option"
                    aria-selected={first + offset === index}
                    className={joinClassNames('row-name-option', first + offset === index && 'is-active')}
                    onClick={() => onPick(option)}
                >
                    <span className="row-name-value">{option[0]}</span>
                    {option[1]}
                </div>
            ))}
        </div>,
        document.body,
    );
}

/** Width of each column for its name and the texts of its first rows, within limits. */
function measureColumns(table: CsvTable, targets: ReadonlyMap<number, ColumnTarget>): number[] {
    const rows = table.rows.slice(0, MEASURED_ROWS);
    return getColumnNames(table).map((name, column) => {
        const target = targets.get(column);
        const texts = rows.map(({ cells }) => {
            const { text } = cells[column];
            const rowName = target?.names.get(text.trim());
            return rowName ? `${text} ${rowName}` : text;
        });
        const widest = [target ? `${name} → ${target.tableName}` : name, ...texts]
            .reduce((width, text) => Math.max(width, estimateWidth(text)), 0);
        return Math.min(COLUMN_WIDTH.max, Math.max(COLUMN_WIDTH.min, Math.ceil(widest) + 20));
    });
}

/** Rough width of a text in the font of the table, where Korean and other wide letters take about twice the space. */
function estimateWidth(text: string): number {
    let width = 0;

    for (const letter of text.slice(0, 80))
        width += letter > '\u2e80' ? 13 : 7.4;

    return width;
}
