import { create } from 'zustand';
import {
    DEFAULT_LINE_LENGTH,
    DEFAULT_NODE_SIZES,
    DEFAULT_NODE_TEXTS,
    DEFAULT_TITLED_BOX_SIZE,
    GRID_SIZE,
    MAX_ZOOM,
    MIN_ZOOM,
} from '../model/constants';
import { growParentsOf, settleIntoContainers } from '../model/containment';
import {
    addLine,
    addNodes,
    copyFragment,
    createEmptyDiagram,
    createLine,
    createNode,
    createTitledBox,
    findTopmostNodeAt,
    getTopLevelIds,
    insertFragment,
    measureDiagram,
    moveItems,
    removeItems,
    updateLines,
    updateNode,
    type DiagramFragment,
} from '../model/diagram';
import { getCenter, snapPointToGrid, snapToGrid } from '../model/geometry';
import {
    createSingleCell,
    findCellIndex,
    getCellIndexesInRange,
    getCellRange,
    getColumnCount,
    getRowCount,
    hasGrid,
    type CellRange,
} from '../model/grid';
import {
    insertGridLine,
    mergeGridCells,
    removeGridLines,
    splitGridCells,
    updateCells,
    type CellPatch,
    type GridAxis,
} from '../model/gridEditing';
import { hasSameStyle, hasSameText, withTextRuns, type TextStyleName } from '../model/richText';
import { measureTextNode } from '../model/textMeasure';
import type {
    CellRef,
    Diagram,
    DiagramLine,
    DiagramNode,
    GridCell,
    NodeType,
    Point,
    TextAlign,
    TextRun,
    TextStyle,
    VerticalAlign,
} from '../model/types';

export type Tool = 'select' | 'hand' | 'arrow' | 'line';
export type ToggleStyle = TextStyleName | 'dashed';
export type HelpTopic = 'usage' | 'shortcuts';

/** Problem with keeping the editor and its file in step, shown above the canvas. */
export type FileNotice =
    /** Another program changed the file while the editor had unsaved changes. `content` is the file's text. */
    | { kind: 'conflict'; content: string }
    /** Another program left the file in a state that the editor cannot read. */
    | { kind: 'unreadable'; message: string }
    | { kind: 'save-failed'; message: string };

/** Items of the shape panel. Every item but the line creates a node; a titled box is a box with two rows. */
export type PaletteItem = NodeType | 'titled-box' | 'line';
export type NodeItem = Exclude<PaletteItem, 'line'>;

/** Shape panel items in order. The number keys from 1 add them. */
export const PALETTE_ITEMS: readonly PaletteItem[] = ['box', 'titled-box', 'text', 'line'];

/** Keys that add shape panel items under the pointer. `T` starts a text with its editor open. */
export const PALETTE_KEYS: Record<PaletteItem, string> = { box: '1', 'titled-box': '2', text: 'T', line: '4' };

/** Cells selected inside a box, from the first clicked cell to the last. */
export interface CellSelection {
    anchor: CellRef;
    focus: CellRef;
}

export interface Selection {
    nodeIds: string[];
    lineIds: string[];
    /** Cells of the only selected node. Without them, the whole node is selected. */
    cells?: CellSelection;
}

/** Maps canvas coordinates to screen coordinates: `screen = canvas * zoom + offset`. */
export interface Viewport {
    x: number;
    y: number;
    zoom: number;
}

export interface EditorState {
    diagram: Diagram;
    /** The diagram as last saved or loaded. The document is dirty while `diagram` differs from it. */
    savedDiagram: Diagram | null;
    filePath: string | null;
    /** A proposed .ttd path for an imported, still unsaved document. */
    suggestedPath: string | null;
    past: Diagram[];
    future: Diagram[];
    /** Diagram before an ongoing drag or field edit, which becomes one history step when it ends. */
    gestureBase: Diagram | null;
    selection: Selection;
    tool: Tool;
    viewport: Viewport;
    canvasSize: { width: number; height: number };
    editingNodeId: string | null;
    /** Cell of the edited node whose text is being edited. */
    editingCell: CellRef | null;
    /** Text node created for immediate editing. It disappears if the edit ends empty. */
    pendingTextNodeId: string | null;
    /** Styles of the text selected in the open text editor, which its style changes apply to. */
    textEditorStyle: TextStyle | null;
    /** Node whose link is being set by clicking another node. */
    linkPickSourceId: string | null;
    isShapePanelOpen: boolean;
    isPropertyPanelOpen: boolean;
    /** Topic of the open help dialog. */
    helpTopic: HelpTopic | null;
    fileNotice: FileNotice | null;
}

export const EMPTY_SELECTION: Selection = { nodeIds: [], lineIds: [] };

const HISTORY_LIMIT = 200;
const initialDiagram = createEmptyDiagram();

export const useEditorStore = create<EditorState>(() => ({
    diagram: initialDiagram,
    savedDiagram: initialDiagram,
    filePath: null,
    suggestedPath: null,
    past: [],
    future: [],
    gestureBase: null,
    selection: EMPTY_SELECTION,
    tool: 'select',
    viewport: { x: 0, y: 0, zoom: 1 },
    canvasSize: { width: 0, height: 0 },
    editingNodeId: null,
    editingCell: null,
    pendingTextNodeId: null,
    textEditorStyle: null,
    linkPickSourceId: null,
    // The shape panel starts collapsed. The top bar button and the number keys still reach its shapes.
    isShapePanelOpen: false,
    isPropertyPanelOpen: true,
    helpTopic: null,
    fileNotice: null,
}));

const getState = useEditorStore.getState;
const setState = useEditorStore.setState;

let clipboard: DiagramFragment | null = null;
let pasteCount = 0;
/** Pointer position in pixels from the canvas's top left corner, or `null` while the pointer is elsewhere. */
let canvasPointer: Point | null = null;

export function isDirty(state: EditorState): boolean {
    return state.diagram !== state.savedDiagram;
}

// Document

export function loadDocument(diagram: Diagram, filePath: string | null, suggestedPath: string | null = null): void {
    setState({
        diagram,
        savedDiagram: suggestedPath === null ? diagram : null,
        filePath,
        suggestedPath,
        past: [],
        future: [],
        gestureBase: null,
        selection: EMPTY_SELECTION,
        tool: 'select',
        editingNodeId: null,
        editingCell: null,
        pendingTextNodeId: null,
        linkPickSourceId: null,
        fileNotice: null,
    });
    fitToContent();
}

/**
 * Shows the file's content after another program changed it. The view stays where it is, and the change is one
 * history step, so that undo brings back what the editor showed before.
 */
export function reloadDiagram(next: Diagram): void {
    const { diagram, past, linkPickSourceId } = getState();
    const hasLinkSource = next.nodes.some((node) => node.id === linkPickSourceId);
    setState({
        diagram: next,
        savedDiagram: next,
        past: [...past, diagram].slice(-HISTORY_LIMIT),
        future: [],
        linkPickSourceId: hasLinkSource ? linkPickSourceId : null,
        fileNotice: null,
    });
    pruneSelection();
}

export function setFileNotice(notice: FileNotice | null): void {
    setState({ fileNotice: notice });
}

export function markSaved(diagram: Diagram, filePath: string): void {
    setState({ savedDiagram: diagram, filePath, suggestedPath: null, fileNotice: null });
}

// History

export function commitDiagram(next: Diagram): void {
    const { diagram, past } = getState();

    if (next === diagram)
        return;

    setState({ diagram: next, past: [...past, diagram].slice(-HISTORY_LIMIT), future: [] });
}

export function beginGesture(): void {
    setState({ gestureBase: getState().diagram });
}

export function updateGesture(next: Diagram): void {
    setState({ diagram: next });
}

export function endGesture(): void {
    const { gestureBase, diagram, past } = getState();

    if (gestureBase === null)
        return;

    if (gestureBase === diagram) {
        setState({ gestureBase: null });
        return;
    }

    setState({ gestureBase: null, past: [...past, gestureBase].slice(-HISTORY_LIMIT), future: [] });
}

export function cancelGesture(): void {
    const { gestureBase } = getState();

    if (gestureBase !== null)
        setState({ diagram: gestureBase, gestureBase: null });
}

export function undo(): void {
    const { past, future, diagram, gestureBase } = getState();

    if (gestureBase !== null || past.length === 0)
        return;

    setState({
        diagram: past[past.length - 1],
        past: past.slice(0, -1),
        future: [diagram, ...future],
        editingNodeId: null,
        editingCell: null,
    });
    pruneSelection();
}

export function redo(): void {
    const { past, future, diagram, gestureBase } = getState();

    if (gestureBase !== null || future.length === 0)
        return;

    setState({
        diagram: future[0],
        past: [...past, diagram],
        future: future.slice(1),
        editingNodeId: null,
        editingCell: null,
    });
    pruneSelection();
}

function pruneSelection(): void {
    const { diagram, selection } = getState();
    const nodeIds = new Set(diagram.nodes.map((node) => node.id));
    const lineIds = new Set(diagram.lines.map((line) => line.id));
    setState({
        selection: {
            nodeIds: selection.nodeIds.filter((id) => nodeIds.has(id)),
            lineIds: selection.lineIds.filter((id) => lineIds.has(id)),
        },
    });
}

// Selection

export function setSelection(selection: Selection): void {
    setState({ selection });
}

export function clearSelection(): void {
    setState({ selection: EMPTY_SELECTION });
}

/** Selects a block of cells inside a box, from the anchor cell to the focus cell. */
export function selectCells(nodeId: string, anchor: CellRef, focus: CellRef = anchor): void {
    setState({ selection: { nodeIds: [nodeId], lineIds: [], cells: { anchor, focus } } });
}

/** The selected block of cells and its box, while cells of a box with several cells are selected. */
export function getSelectedCells(
    diagram: Diagram,
    selection: Selection,
): { node: DiagramNode; range: CellRange } | null {
    if (selection.cells === undefined || selection.nodeIds.length !== 1 || selection.lineIds.length > 0)
        return null;

    const node = diagram.nodes.find((candidate) => candidate.id === selection.nodeIds[0]);
    const { anchor, focus } = selection.cells;

    if (node === undefined || !hasGrid(node) || findCellIndex(node, anchor) < 0 || findCellIndex(node, focus) < 0)
        return null;

    return { node, range: getCellRange(node, anchor, focus) };
}

export function selectAll(): void {
    const { diagram } = getState();
    setState({
        selection: {
            nodeIds: diagram.nodes.map((node) => node.id),
            lineIds: diagram.lines.map((line) => line.id),
        },
    });
}

// Tools and panels

export function setTool(tool: Tool): void {
    setState({ tool, linkPickSourceId: null });
}

export function toggleShapePanel(): void {
    setState({ isShapePanelOpen: !getState().isShapePanelOpen });
}

export function togglePropertyPanel(): void {
    setState({ isPropertyPanelOpen: !getState().isPropertyPanelOpen });
}

export function openHelp(topic: HelpTopic): void {
    setState({ helpTopic: topic });
}

export function closeHelp(): void {
    setState({ helpTopic: null });
}

// Viewport

export function setViewport(viewport: Viewport): void {
    setState({ viewport });
}

export function setCanvasSize(width: number, height: number): void {
    setState({ canvasSize: { width, height } });
}

export function zoomAt(screenPoint: Point, requestedZoom: number): void {
    const { viewport } = getState();
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, requestedZoom));
    const canvasX = (screenPoint.x - viewport.x) / viewport.zoom;
    const canvasY = (screenPoint.y - viewport.y) / viewport.zoom;
    setState({ viewport: { zoom, x: screenPoint.x - canvasX * zoom, y: screenPoint.y - canvasY * zoom } });
}

export function zoomBy(factor: number): void {
    const { canvasSize, viewport } = getState();
    zoomAt({ x: canvasSize.width / 2, y: canvasSize.height / 2 }, viewport.zoom * factor);
}

export function resetZoom(): void {
    const { canvasSize } = getState();
    zoomAt({ x: canvasSize.width / 2, y: canvasSize.height / 2 }, 1);
}

export function fitToContent(): void {
    const { diagram, canvasSize } = getState();
    const { bounds } = measureDiagram(diagram);

    if (bounds === null || canvasSize.width === 0 || canvasSize.height === 0) {
        setState({ viewport: { x: 40, y: 40, zoom: 1 } });
        return;
    }

    const margin = 60;
    const zoom = Math.min(
        1,
        Math.max(MIN_ZOOM, Math.min(
            (canvasSize.width - margin * 2) / Math.max(bounds.width, 1),
            (canvasSize.height - margin * 2) / Math.max(bounds.height, 1),
        )),
    );
    setState({
        viewport: {
            zoom,
            x: (canvasSize.width - bounds.width * zoom) / 2 - bounds.x * zoom,
            y: (canvasSize.height - bounds.height * zoom) / 2 - bounds.y * zoom,
        },
    });
}

/** Canvas point at the center of the visible area. */
export function getViewportCenter(): Point {
    const { canvasSize, viewport } = getState();
    return {
        x: (canvasSize.width / 2 - viewport.x) / viewport.zoom,
        y: (canvasSize.height / 2 - viewport.y) / viewport.zoom,
    };
}

export function setCanvasPointer(point: Point | null): void {
    canvasPointer = point;
}

/** Canvas point under the pointer while the pointer is over the canvas, and the center of the view otherwise. */
export function getPointerOrViewportCenter(): Point {
    if (canvasPointer === null)
        return getViewportCenter();

    const { viewport } = getState();
    return { x: (canvasPointer.x - viewport.x) / viewport.zoom, y: (canvasPointer.y - viewport.y) / viewport.zoom };
}

export function focusNode(nodeId: string): void {
    const { diagram, canvasSize, viewport } = getState();
    const node = diagram.nodes.find((candidate) => candidate.id === nodeId);

    if (node === undefined)
        return;

    const center = getCenter(node);
    setState({
        selection: { nodeIds: [nodeId], lineIds: [] },
        viewport: {
            ...viewport,
            x: canvasSize.width / 2 - center.x * viewport.zoom,
            y: canvasSize.height / 2 - center.y * viewport.zoom,
        },
    });
}

// Nodes

export function insertNode(item: NodeItem, center: Point, parentId: string | null): string {
    const { diagram } = getState();
    const size = item === 'text'
        ? measureTextNode(createSingleCell('text', DEFAULT_NODE_TEXTS.text)[0])
        : item === 'titled-box' ? DEFAULT_TITLED_BOX_SIZE : DEFAULT_NODE_SIZES[item];
    let position = snapPointToGrid({ x: center.x - size.width / 2, y: center.y - size.height / 2 });

    // Keep repeated inserts from landing exactly on top of each other.
    for (let attempt = 0; attempt < 50; attempt++) {
        if (!diagram.nodes.some((node) => node.x === position.x && node.y === position.y))
            break;

        position = { x: position.x + GRID_SIZE * 2, y: position.y + GRID_SIZE * 2 };
    }

    const node: DiagramNode = item === 'titled-box'
        ? createTitledBox(position, parentId)
        : { ...createNode(item, position, parentId), ...size };
    commitDiagram(settleIntoContainers(addNodes(diagram, [node]), [node.id]));
    setState({ selection: { nodeIds: [node.id], lineIds: [] } });
    return node.id;
}

/** Adds a shape panel item centered on a point. A node goes into the topmost container at that point. */
export function insertPaletteItem(item: PaletteItem, center: Point): void {
    if (item === 'line') {
        insertLine(center);
        return;
    }

    const container = findTopmostNodeAt(getState().diagram, center, { containersOnly: true });
    insertNode(item, center, container?.id ?? null);
}

/** Adds an empty text node and opens its editor. The node and its text become one history step. */
export function createTextAndEdit(point: Point, parentId: string | null): void {
    const { diagram } = getState();
    const cells = createSingleCell('text', '');
    const size = measureTextNode(cells[0]);
    const position = { x: snapToGrid(point.x), y: snapToGrid(point.y - size.height / 2) };
    const node: DiagramNode = { ...createNode('text', position, parentId), cells, ...size };
    const added = addNodes(diagram, [node]);

    beginGesture();
    // A text inside a box settles into the cell under it.
    updateGesture(parentId === null ? added : settleIntoContainers(added, [node.id]));
    setState({
        selection: { nodeIds: [node.id], lineIds: [] },
        editingNodeId: node.id,
        editingCell: { row: 0, column: 0 },
        pendingTextNodeId: node.id,
    });
}

/** Adds an empty text at the pointer, inside the box under it, and opens its editor. */
export function addTextAtPointer(): void {
    const point = getPointerOrViewportCenter();
    const container = findTopmostNodeAt(getState().diagram, point, { containersOnly: true });
    createTextAndEdit(point, container?.id ?? null);
}

/**
 * Opens the text editor on a cell of a node: the given cell, the first selected cell, or the node's first cell.
 * In a box with several cells, the edited cell becomes the selected cell.
 */
export function startEditing(nodeId: string, cell?: CellRef): void {
    const { diagram, selection } = getState();
    const node = diagram.nodes.find((candidate) => candidate.id === nodeId);

    if (node === undefined)
        return;

    const selectedCell = selection.nodeIds[0] === nodeId ? selection.cells?.anchor : undefined;
    const target = node.cells[Math.max(0, findCellIndex(node, cell ?? selectedCell ?? node.cells[0]))];
    const ref = { row: target.row, column: target.column };
    setState({
        editingNodeId: nodeId,
        editingCell: ref,
        selection: { nodeIds: [nodeId], lineIds: [], ...(hasGrid(node) ? { cells: { anchor: ref, focus: ref } } : {}) },
    });
}

/** Applies the styled text of the text editor to its cell and closes the editor. */
export function commitNodeText(nodeId: string, cellRef: CellRef, runs: TextRun[]): void {
    const { diagram, pendingTextNodeId } = getState();
    const text = runs.map((run) => run.text).join('');
    const node = diagram.nodes.find((candidate) => candidate.id === nodeId);
    const isPending = pendingTextNodeId === nodeId;
    setState({ editingNodeId: null, editingCell: null, pendingTextNodeId: null });

    if (node === undefined) {
        if (isPending)
            cancelGesture();

        return;
    }

    if (node.type === 'text' && text.trim() === '') {
        if (isPending)
            cancelGesture();
        else
            commitDiagram(removeItems(diagram, [nodeId], []));

        clearSelection();
        return;
    }

    const index = findCellIndex(node, cellRef);

    if (index < 0)
        return;

    const cell = node.cells[index];
    const edited = withTextRuns(cell, runs);
    const cells = node.cells.map((candidate, candidateIndex) => (candidateIndex === index ? edited : candidate));
    const patch: Partial<DiagramNode> = node.type === 'text' ? { cells, ...measureTextNode(edited) } : { cells };

    // Longer text widens a text node, which its container must still hold.
    const next = growParentsOf(updateNode(diagram, nodeId, patch), [nodeId], diagram);

    if (isPending) {
        updateGesture(next);
        endGesture();
        return;
    }

    if (!hasSameText(edited, cell))
        commitDiagram(next);
}

/** The open text editor, which applies text styles to its selected text. */
export interface TextEditorHandle {
    applyStyle(style: TextStyleName, isEnabled: boolean): void;
    applyColor(color: string): void;
}

let activeTextEditor: TextEditorHandle | null = null;

/** Connects the open text editor to the style commands, or disconnects it with `null`. */
export function connectTextEditor(handle: TextEditorHandle | null): void {
    activeTextEditor = handle;

    if (handle === null)
        setState({ textEditorStyle: null });
}

export function setTextEditorStyle(style: TextStyle): void {
    const current = getState().textEditorStyle;

    if (current === null || !hasSameStyle(current, style))
        setState({ textEditorStyle: style });
}

export function updateNodeProperties(nodeId: string, patch: Partial<DiagramNode>): void {
    commitDiagram(updateNode(getState().diagram, nodeId, patch));
}

export function updateLineProperties(lineIds: string[], patch: Partial<DiagramLine>): void {
    commitDiagram(updateLines(getState().diagram, lineIds, patch));
}

/** Sets the background of the nodes' cells: the given block of cells, or every cell. */
export function setNodeFill(nodeIds: string[], fill: string, range?: CellRange): void {
    commitDiagram(updateCells(getState().diagram, nodeIds, { fill }, range));
}

/** Shows a fill while a color picker is open. The picker's first change starts one history step. */
export function previewNodeFill(nodeIds: string[], fill: string, range?: CellRange): void {
    if (getState().gestureBase === null)
        beginGesture();

    updateGesture(updateCells(getState().diagram, nodeIds, { fill }, range));
}

// Cells

/** Divides a box into one more column or row, adding it at a position from 0 before the first to the count. */
export function addGridLine(nodeId: string, axis: GridAxis, index: number): void {
    commitDiagram(insertGridLine(getState().diagram, nodeId, axis, index));
    setState({ selection: { nodeIds: [nodeId], lineIds: [] } });
}

/** Removes the columns or rows of the selected cells. */
export function removeSelectedGridLines(axis: GridAxis): void {
    const { diagram, selection } = getState();
    const target = getSelectedCells(diagram, selection);

    if (target === null)
        return;

    const { node, range } = target;
    const [start, end] = axis === 'column' ? [range.column, range.columnEnd] : [range.row, range.rowEnd];
    commitDiagram(removeGridLines(diagram, node.id, axis, start, end));
    setState({ selection: { nodeIds: [node.id], lineIds: [] } });
}

export function mergeSelectedCells(): void {
    const { diagram, selection } = getState();
    const target = getSelectedCells(diagram, selection);

    if (target === null)
        return;

    const next = mergeGridCells(diagram, target.node.id, target.range);
    const merged = next.nodes.find((node) => node.id === target.node.id)!;
    commitDiagram(next);

    // Merging every cell leaves a box with one cell, which has no cells to select.
    if (hasGrid(merged)) {
        const { row, column } = target.range;
        const cell = merged.cells.find((candidate) => candidate.row <= row && candidate.column <= column
            && candidate.row + candidate.rowSpan > row && candidate.column + candidate.columnSpan > column)!;
        selectCells(merged.id, { row: cell.row, column: cell.column });
    } else {
        setState({ selection: { nodeIds: [merged.id], lineIds: [] } });
    }
}

export function splitSelectedCells(): void {
    const { diagram, selection } = getState();
    const target = getSelectedCells(diagram, selection);

    if (target === null)
        return;

    const { node, range } = target;
    commitDiagram(splitGridCells(diagram, node.id, range));
    const last = { row: range.rowEnd - 1, column: range.columnEnd - 1 };
    selectCells(node.id, { row: range.row, column: range.column }, last);
}

/** Whether the selected cells include a merged cell. */
export function hasMergedCells(node: DiagramNode, range: CellRange): boolean {
    return getCellIndexesInRange(node, range).some((index) => {
        return node.cells[index].rowSpan > 1 || node.cells[index].columnSpan > 1;
    });
}

/** Whether removing the columns or rows of a block would leave the box with none. */
export function removesEveryLine(node: DiagramNode, range: CellRange, axis: GridAxis): boolean {
    return axis === 'column'
        ? range.columnEnd - range.column >= getColumnCount(node)
        : range.rowEnd - range.row >= getRowCount(node);
}

/**
 * Turns a style on or off for the selection. Each style applies to the selected cells, or to every cell of the
 * selected nodes. A dashed outline also applies to the selected lines. While the text editor is open, a text style
 * applies to its selected text instead.
 */
export function setStyle(style: ToggleStyle, isEnabled: boolean): void {
    if (style !== 'dashed' && activeTextEditor !== null) {
        activeTextEditor.applyStyle(style, isEnabled);
        return;
    }

    if (style !== 'dashed') {
        updateSelectedCells({ [style]: isEnabled });
        return;
    }

    const { diagram, selection } = getState();
    const range = getSelectedCells(diagram, selection)?.range;
    const next = updateCells(diagram, selection.nodeIds, { dashed: isEnabled }, range);
    commitDiagram(updateLines(next, selection.lineIds, { dashed: isEnabled }));
}

/** The selected cells changed, or every cell of the selected nodes. A text node fits its changed text. */
function changeSelectedCells(diagram: Diagram, selection: Selection, patch: CellPatch): Diagram {
    const range = getSelectedCells(diagram, selection)?.range;
    const next = updateCells(diagram, selection.nodeIds, patch, range);
    const fitted = {
        ...next,
        nodes: next.nodes.map((node) => {
            return node.type === 'text' && selection.nodeIds.includes(node.id)
                ? { ...node, ...measureTextNode(node.cells[0]) }
                : node;
        }),
    };

    // Containers of text nodes may need to grow.
    return growParentsOf(fitted, selection.nodeIds, diagram);
}

function updateSelectedCells(patch: CellPatch): void {
    const { diagram, selection } = getState();
    commitDiagram(changeSelectedCells(diagram, selection, patch));
}

/** The selected cells, or every cell of the selected nodes. */
export function getTargetCells(diagram: Diagram, selection: Selection): GridCell[] {
    const nodes = diagram.nodes.filter((node) => selection.nodeIds.includes(node.id));
    const range = getSelectedCells(diagram, selection)?.range;
    return nodes.flatMap((node) => {
        const indexes = range === undefined ? [...node.cells.keys()] : getCellIndexesInRange(node, range);
        return indexes.map((index) => node.cells[index]);
    });
}

/** Values of a style across the selected cells, or every cell of the selected nodes, and the selected lines. */
export function getStyleValues(diagram: Diagram, selection: Selection, style: ToggleStyle): boolean[] {
    const values = getTargetCells(diagram, selection).map((cell) => cell[style]);

    if (style === 'dashed')
        values.push(...diagram.lines.filter((line) => selection.lineIds.includes(line.id)).map((line) => line.dashed));

    return values;
}

export function toggleStyle(style: ToggleStyle): void {
    const { diagram, selection, textEditorStyle } = getState();

    if (style !== 'dashed' && activeTextEditor !== null && textEditorStyle !== null) {
        setStyle(style, !textEditorStyle[style]);
        return;
    }

    const values = getStyleValues(diagram, selection, style);

    if (values.length > 0)
        setStyle(style, !values.every(Boolean));
}

/** Aligns the text of the selected cells, or of every cell of the selected nodes. */
export function setTextAlign(align: TextAlign): void {
    updateSelectedCells({ align });
}

export function setVerticalAlign(verticalAlign: VerticalAlign): void {
    updateSelectedCells({ verticalAlign });
}

/** Sets the line height of the selected cells in percent of the default line height. */
export function setLineSpacing(lineSpacing: number): void {
    updateSelectedCells({ lineSpacing });
}

/**
 * Colors the text of the selected cells, or of every cell of the selected nodes. While the text editor is open, the
 * color applies to its selected text instead.
 */
export function setTextColor(color: string): void {
    if (activeTextEditor !== null) {
        activeTextEditor.applyColor(color);
        return;
    }

    updateSelectedCells({ color });
}

/** Shows a text color while a color picker is open. The picker's first change starts one history step. */
export function previewTextColor(color: string): void {
    if (activeTextEditor !== null) {
        activeTextEditor.applyColor(color);
        return;
    }

    if (getState().gestureBase === null)
        beginGesture();

    const { diagram, selection } = getState();
    updateGesture(changeSelectedCells(diagram, selection, { color }));
}

// Lines

/** Adds a horizontal line centered on a point, such as a section boundary. */
export function insertLine(center: Point): string {
    const { diagram } = getState();
    let start = snapPointToGrid({ x: center.x - DEFAULT_LINE_LENGTH / 2, y: center.y });

    // Keep repeated inserts from landing exactly on top of each other.
    for (let attempt = 0; attempt < 50; attempt++) {
        const isTaken = diagram.lines.some((line) => {
            return line.start.nodeId === null && line.start.x === start.x && line.start.y === start.y;
        });

        if (!isTaken)
            break;

        start = { x: start.x, y: start.y + GRID_SIZE * 2 };
    }

    const line = createLine(
        { nodeId: null, x: start.x, y: start.y },
        { nodeId: null, x: start.x + DEFAULT_LINE_LENGTH, y: start.y },
        'none',
    );
    commitDiagram(addLine(diagram, line));
    setState({ selection: { nodeIds: [], lineIds: [line.id] } });
    return line.id;
}

// Selection editing

/** Deletes the selected nodes and lines. With cells selected, it clears their text instead. */
export function deleteSelection(): void {
    const { diagram, selection } = getState();

    if (selection.nodeIds.length === 0 && selection.lineIds.length === 0)
        return;

    const cells = getSelectedCells(diagram, selection);

    if (cells !== null) {
        commitDiagram(updateCells(diagram, [cells.node.id], { text: '' }, cells.range));
        return;
    }

    commitDiagram(removeItems(diagram, selection.nodeIds, selection.lineIds));
    clearSelection();
}

export function copySelection(): void {
    const { diagram, selection } = getState();

    if (selection.nodeIds.length === 0 && selection.lineIds.length === 0)
        return;

    clipboard = copyFragment(diagram, selection.nodeIds, selection.lineIds);
    pasteCount = 0;
}

export function cutSelection(): void {
    copySelection();
    deleteSelection();
}

export function pasteClipboard(): void {
    if (clipboard === null)
        return;

    pasteCount++;

    const offset = GRID_SIZE * 2 * pasteCount;
    const result = insertFragment(getState().diagram, clipboard, { x: offset, y: offset });
    commitDiagram(growParentsOf(result.diagram, result.nodeIds));
    setSelection({ nodeIds: result.nodeIds, lineIds: result.lineIds });
}

export function duplicateSelection(): void {
    const { diagram, selection } = getState();

    if (selection.nodeIds.length === 0 && selection.lineIds.length === 0)
        return;

    const fragment = copyFragment(diagram, selection.nodeIds, selection.lineIds);
    const result = insertFragment(diagram, fragment, { x: GRID_SIZE * 2, y: GRID_SIZE * 2 });
    commitDiagram(growParentsOf(result.diagram, result.nodeIds));
    setSelection({ nodeIds: result.nodeIds, lineIds: result.lineIds });
}

export function nudgeSelection(dx: number, dy: number): void {
    const { diagram, selection } = getState();
    const nodeIds = getTopLevelIds(diagram, selection.nodeIds);
    commitDiagram(growParentsOf(moveItems(diagram, nodeIds, selection.lineIds, dx, dy), nodeIds, diagram));
}

// Links

export function startLinkPick(nodeId: string): void {
    setState({ linkPickSourceId: nodeId, tool: 'select' });
}

export function cancelLinkPick(): void {
    setState({ linkPickSourceId: null });
}

export function completeLinkPick(targetId: string): void {
    const { linkPickSourceId, diagram } = getState();
    setState({ linkPickSourceId: null });

    if (linkPickSourceId === null || linkPickSourceId === targetId)
        return;

    commitDiagram(updateNode(diagram, linkPickSourceId, { link: `#${targetId}` }));
    setState({ selection: { nodeIds: [linkPickSourceId], lineIds: [] } });
}

export async function openNodeLink(nodeId: string): Promise<void> {
    const { diagram, filePath, suggestedPath } = getState();
    const link = diagram.nodes.find((node) => node.id === nodeId)?.link.trim() ?? '';

    if (link === '')
        return;

    if (link.startsWith('#')) {
        const targetId = link.slice(1);

        if (diagram.nodes.some((node) => node.id === targetId))
            focusNode(targetId);
        else
            await window.desktopApi.showError('연결된 상자를 찾을 수 없습니다. 삭제되었을 수 있습니다.');

        return;
    }

    const error = await window.desktopApi.openLink(link, filePath ?? suggestedPath);

    if (error !== null)
        await window.desktopApi.showError(`링크를 열 수 없습니다.\n${error}`);
}
