import { create } from 'zustand';
import type { ExportTarget } from '../../../shared/desktopApi';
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
    alignOrigin,
    copyFragment,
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
import type { DrawioPage } from '../model/drawio/xml';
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
import { getNextFontSize, hasSameStyle, hasSameText, withTextRuns, type TextStyleName } from '../model/richText';
import { createDocument, createPage, getNewPageName, isEmptyDiagram } from '../model/pages';
import { measureTextNode } from '../model/textMeasure';
import type {
    LineEnd,
    LineStyle,
    CellRef,
    Diagram,
    DiagramDocument,
    DiagramLine,
    DiagramNode,
    DiagramPage,
    GridCell,
    NodeType,
    Point,
    Rect,
    TextAlign,
    TextRun,
    TextStyle,
    VerticalAlign,
} from '../model/types';
import {
    clampSize,
    loadPreferences,
    MEMO_HEIGHT,
    BOTTOM_PANEL_HEIGHT,
    FILE_EXPLORER_WIDTH,
    pickPreferences,
    PROPERTY_PANEL_WIDTH,
    savePreferences,
    type Preferences,
} from './preferences';

export type Tool = 'select' | 'hand' | 'arrow' | 'line';
export type ToggleStyle = TextStyleName | 'dashed';
export type HelpTopic = 'usage' | 'shortcuts';

/** File chosen to open or import, which waits in the import dialog. */
export type ImportSource =
    | { kind: 'drawio'; path: string; pages: DrawioPage[] }
    | { kind: 'ttd'; path: string; document: DiagramDocument };

export interface ImportRequest {
    /** `open` makes a draw.io file a new document, and `import` brings one page of a file into this one. */
    mode: 'open' | 'import';
    source: ImportSource;
}

/** One side of a history step: the pages as they were there, and the pages to show on each side of the step. */
export interface HistoryEntry {
    pages: DiagramPage[];
    /** Page to show when the history comes back to this side, which is the page that the step changed. */
    pageId: string;
    /** Page to show on the other side of the step. */
    otherPageId: string;
    /** The step moved the content of the pages to the origin when the file was opened. */
    isOriginAlignment?: boolean;
}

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

/** Shape panel items in order: the shapes, then the text below them. */
export const PALETTE_ITEMS: readonly PaletteItem[] = ['box', 'titled-box', 'line', 'text'];

/** Keys that add shape panel items under the pointer. `T` starts a text with its editor open. */
export const PALETTE_KEYS: Record<PaletteItem, string> = { box: '1', 'titled-box': '2', line: '3', text: 'T' };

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
    /** Content of the active page, which every edit on the canvas changes. */
    diagram: Diagram;
    /**
     * Pages in tab order. The entry of the active page keeps the diagram it had when it last became active or changed
     * as a page, and `diagram` is its current content. `getPages` gives the pages with that content.
     */
    pages: DiagramPage[];
    pageId: string;
    /** Pages as last saved or loaded. The document is dirty while its pages differ from them. */
    savedPages: DiagramPage[] | null;
    filePath: string | null;
    /** A proposed .ttd path for an imported, still unsaved document. */
    suggestedPath: string | null;
    past: HistoryEntry[];
    future: HistoryEntry[];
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
    /** Whether the bottom panel over the canvas is open. It takes the memo over from the property panel. */
    isBottomPanelOpen: boolean;
    /** Topic of the open help dialog. */
    helpTopic: HelpTopic | null;
    /** File shown in the import dialog. */
    importRequest: ImportRequest | null;
    /** Chosen image file whose export waits for the choice between the active page and all pages. */
    exportTarget: ExportTarget | null;
    fileNotice: FileNotice | null;
    /** Style of new arrows, which the user sets from a line. */
    lineStyle: LineStyle;
    /** Whether the canvas draws its grid. Shapes snap to the grid either way. */
    isGridVisible: boolean;
    propertyPanelWidth: number;
    /** Height of the detail box of the memo, or `null` while it grows with its text. */
    memoHeight: number | null;
    bottomPanelHeight: number;
    fileExplorerWidth: number;
}

export const EMPTY_SELECTION: Selection = { nodeIds: [], lineIds: [] };

const HISTORY_LIMIT = 200;
const initialPages = createDocument().pages;

export const useEditorStore = create<EditorState>(() => ({
    diagram: initialPages[0].diagram,
    pages: initialPages,
    pageId: initialPages[0].id,
    savedPages: initialPages,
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
    helpTopic: null,
    importRequest: null,
    exportTarget: null,
    fileNotice: null,
    // The panels open as they were left, with the other settings of the app.
    ...loadPreferences(),
}));

const getState = useEditorStore.getState;
const setState = useEditorStore.setState;

let clipboard: DiagramFragment | null = null;
let pasteCount = 0;
/** Pointer position in pixels from the canvas's top left corner, or `null` while the pointer is elsewhere. */
let canvasPointer: Point | null = null;
/** Views of the pages shown before, so that going back to a page shows it as it was left. */
const pageViewports = new Map<string, Viewport>();

/** Pages with the current content of the active page. */
export function getPages(state: Pick<EditorState, 'diagram' | 'pages' | 'pageId'>): DiagramPage[] {
    return state.pages.map((page) => {
        return page.id === state.pageId && page.diagram !== state.diagram ? { ...page, diagram: state.diagram } : page;
    });
}

export function getActivePage(state: Pick<EditorState, 'diagram' | 'pages' | 'pageId'>): DiagramPage {
    const page = state.pages.find((candidate) => candidate.id === state.pageId)!;
    return { ...page, diagram: state.diagram };
}

export function isDirty(state: EditorState): boolean {
    const { savedPages, pages } = state;

    if (savedPages === null || savedPages.length !== pages.length)
        return true;

    return pages.some((page, index) => {
        const saved = savedPages[index];
        const diagram = page.id === state.pageId ? state.diagram : page.diagram;
        return page.id !== saved.id || page.name !== saved.name || diagram !== saved.diagram;
    });
}

/** Adds a step to the history: before it, the pages with `diagram` on the active page, and after it, `nextPageId`. */
function pushHistory(state: EditorState, diagram: Diagram, nextPageId: string): HistoryEntry[] {
    const entry = { pages: getPages({ ...state, diagram }), pageId: state.pageId, otherPageId: nextPageId };
    return [...state.past, entry].slice(-HISTORY_LIMIT);
}

/** The current side of a step that `entry` is the other side of. */
function reverseEntry(state: EditorState, entry: HistoryEntry): HistoryEntry {
    return {
        pages: getPages(state),
        pageId: entry.otherPageId,
        otherPageId: entry.pageId,
        ...(entry.isOriginAlignment ? { isOriginAlignment: true } : {}),
    };
}

/**
 * Shows the pages with one of them active. Leaving a page keeps its view and ends the selection and the edits on it.
 * A page shown for the first time fits its content in the view.
 */
function showPages(pages: DiagramPage[], pageId: string): void {
    const state = getState();
    const page = pages.find((candidate) => candidate.id === pageId) ?? pages[0];

    if (page.id === state.pageId) {
        setState({ pages, diagram: page.diagram });
        return;
    }

    pageViewports.set(state.pageId, state.viewport);
    setState({
        pages,
        pageId: page.id,
        diagram: page.diagram,
        selection: EMPTY_SELECTION,
        editingNodeId: null,
        editingCell: null,
        pendingTextNodeId: null,
        linkPickSourceId: null,
    });

    const viewport = pageViewports.get(page.id);

    if (viewport === undefined)
        fitToContent();
    else
        setState({ viewport });
}

// Document

export function loadDocument(
    document: DiagramDocument,
    filePath: string | null,
    suggestedPath: string | null = null,
): void {
    const [page] = document.pages;
    pageViewports.clear();
    setState({
        diagram: page.diagram,
        pages: document.pages,
        pageId: page.id,
        savedPages: suggestedPath === null ? document.pages : null,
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
 * Moves the content of every page to the origin, as `alignOrigin` does, in one history step that undo can take back.
 * Opening a file does it, so that coordinates in files start at the same place. It is an edit like any other, so the
 * document gets saved with the new coordinates.
 */
export function alignPageOrigins(): void {
    const state = getState();
    const pages = getPages(state);
    const aligned = pages.map((page) => {
        const diagram = alignOrigin(page.diagram);
        return diagram === page.diagram ? page : { ...page, diagram };
    });

    if (aligned.every((page, index) => page === pages[index]))
        return;

    const entry: HistoryEntry = { pages, pageId: state.pageId, otherPageId: state.pageId, isOriginAlignment: true };
    setState({ past: [...state.past, entry].slice(-HISTORY_LIMIT), future: [] });
    showPages(aligned, state.pageId);

    // Views kept for other pages show the content where it was.
    pageViewports.clear();
    fitToContent();
}

/** Whether undo has just taken back the alignment of a file's origin, which redo would do again. */
export function hasUndoneOriginAlignment(state: EditorState): boolean {
    return state.future[0]?.isOriginAlignment === true;
}

/**
 * Shows the file's content after another program changed it. The active page and the view stay where they are, and
 * the change is one history step, so that undo brings back what the editor showed before.
 */
export function reloadDocument(next: DiagramDocument): void {
    const state = getState();
    const page = next.pages.find((candidate) => candidate.id === state.pageId) ?? next.pages[0];
    const hasLinkSource = page.diagram.nodes.some((node) => node.id === state.linkPickSourceId);
    setState({
        savedPages: next.pages,
        past: pushHistory(state, state.diagram, page.id),
        future: [],
        linkPickSourceId: hasLinkSource ? state.linkPickSourceId : null,
        fileNotice: null,
    });
    showPages(next.pages, page.id);
    pruneSelection();
}

export function setFileNotice(notice: FileNotice | null): void {
    setState({ fileNotice: notice });
}

export function markSaved(pages: DiagramPage[], filePath: string): void {
    setState({ savedPages: pages, filePath, suggestedPath: null, fileNotice: null });
}

// History

export function commitDiagram(next: Diagram): void {
    const state = getState();

    if (next === state.diagram)
        return;

    setState({ diagram: next, past: pushHistory(state, state.diagram, state.pageId), future: [] });
}

export function beginGesture(): void {
    setState({ gestureBase: getState().diagram });
}

export function updateGesture(next: Diagram): void {
    setState({ diagram: next });
}

export function endGesture(): void {
    const state = getState();
    const { gestureBase } = state;

    if (gestureBase === null)
        return;

    if (gestureBase === state.diagram) {
        setState({ gestureBase: null });
        return;
    }

    setState({ gestureBase: null, past: pushHistory(state, gestureBase, state.pageId), future: [] });
}

export function cancelGesture(): void {
    const { gestureBase } = getState();

    if (gestureBase !== null)
        setState({ diagram: gestureBase, gestureBase: null });
}

/** Goes back one step and shows the page that the step changed. */
export function undo(): void {
    const state = getState();
    const { past, future, gestureBase } = state;
    const entry = past.at(-1);

    if (gestureBase !== null || entry === undefined)
        return;

    setState({
        past: past.slice(0, -1),
        future: [reverseEntry(state, entry), ...future],
        editingNodeId: null,
        editingCell: null,
    });
    showPages(entry.pages, entry.pageId);
    pruneSelection();
}

export function redo(): void {
    const state = getState();
    const { past, future, gestureBase } = state;
    const [entry] = future;

    if (gestureBase !== null || entry === undefined)
        return;

    setState({
        past: [...past, reverseEntry(state, entry)],
        future: future.slice(1),
        editingNodeId: null,
        editingCell: null,
    });
    showPages(entry.pages, entry.pageId);
    pruneSelection();
}

// Pages

/** Changes the pages as one history step. */
function commitPages(pages: DiagramPage[], pageId: string): void {
    const state = getState();
    setState({ past: pushHistory(state, state.diagram, pageId), future: [] });
    showPages(pages, pageId);
}

function getPageIndex(state: EditorState, pageId: string): number {
    return state.pages.findIndex((page) => page.id === pageId);
}

export function switchPage(pageId: string): void {
    const state = getState();

    if (pageId !== state.pageId && state.gestureBase === null && getPageIndex(state, pageId) >= 0)
        showPages(getPages(state), pageId);
}

/** Shows the page `step` places after the active one, if there is one. */
export function switchPageBy(step: number): void {
    const state = getState();
    const page = state.pages[getPageIndex(state, state.pageId) + step];

    if (page !== undefined)
        switchPage(page.id);
}

/** Adds an empty page after the active one and shows it. */
export function addPage(): void {
    const state = getState();
    const pages = getPages(state);
    const page = createPage(getNewPageName(pages));
    const index = getPageIndex(state, state.pageId) + 1;
    commitPages([...pages.slice(0, index), page, ...pages.slice(index)], page.id);
}

/** Adds a copy of a page after it and shows the copy. */
export function duplicatePage(pageId: string): void {
    const state = getState();
    const pages = getPages(state);
    const index = getPageIndex(state, pageId);

    if (index < 0)
        return;

    const page = createPage(`${pages[index].name} 사본`, pages[index].diagram);
    commitPages([...pages.slice(0, index + 1), page, ...pages.slice(index + 1)], page.id);
}

/** Deletes a page, unless it is the only one. Deleting the active page shows the page that takes its place. */
export function deletePage(pageId: string): void {
    const state = getState();
    const index = getPageIndex(state, pageId);

    if (index < 0 || state.pages.length < 2)
        return;

    const pages = getPages(state).filter((page) => page.id !== pageId);
    commitPages(pages, pageId === state.pageId ? pages[Math.min(index, pages.length - 1)].id : state.pageId);
}

export function renamePage(pageId: string, name: string): void {
    const state = getState();
    const trimmed = name.trim();
    const page = state.pages.find((candidate) => candidate.id === pageId);

    if (page === undefined || trimmed === '' || trimmed === page.name)
        return;

    const pages = getPages(state).map((entry) => entry.id === pageId ? { ...entry, name: trimmed } : entry);
    commitPages(pages, state.pageId);
}

/** Moves a page `step` places along the tabs. */
export function movePage(pageId: string, step: number): void {
    const state = getState();
    const index = getPageIndex(state, pageId);
    const target = index + step;

    if (index < 0 || target < 0 || target >= state.pages.length)
        return;

    const pages = getPages(state);
    const [page] = pages.splice(index, 1);
    pages.splice(target, 0, page);
    commitPages(pages, state.pageId);
}

/** A page of another file to bring into the document. */
export type PageSource = Pick<DiagramPage, 'name' | 'diagram'>;

/**
 * Brings pages of another file into the document as new pages after the active one, in their order, and shows the
 * first of them. An empty active page gives its place to the first page. One undo step takes them all back.
 */
export function importPages(sources: readonly PageSource[]): void {
    if (sources.length === 0)
        return;

    const state = getState();
    const pages = getPages(state);
    const index = getPageIndex(state, state.pageId);
    const replacesActive = isEmptyDiagram(state.diagram);
    const added = sources.map((source, i) => {
        const page = createPage(source.name, source.diagram);
        return replacesActive && i === 0 ? { ...page, id: state.pageId } : page;
    });
    commitPages([...pages.slice(0, replacesActive ? index : index + 1), ...added, ...pages.slice(index + 1)],
        added[0].id);

    // The active page kept the view of the empty page that it was.
    if (replacesActive)
        fitToContent();
}

/**
 * Puts the shapes of another file's page into the middle of the view on the active page, selected. An empty active
 * page takes the whole page instead.
 */
export function pastePage(source: PageSource): void {
    const state = getState();

    if (isEmptyDiagram(state.diagram)) {
        importPages([source]);
        return;
    }

    const { bounds } = measureDiagram(source.diagram);

    if (bounds === null)
        return;

    const center = getViewportCenter();
    const offset = {
        x: snapToGrid(center.x - bounds.x - bounds.width / 2),
        y: snapToGrid(center.y - bounds.y - bounds.height / 2),
    };
    const { nodes, lines } = source.diagram;
    const fragment = copyFragment(source.diagram, nodes.map((node) => node.id), lines.map((line) => line.id));
    const result = insertFragment(state.diagram, fragment, offset);
    commitDiagram(result.diagram);
    setSelection({ nodeIds: result.nodeIds, lineIds: result.lineIds });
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

// The panels that are open stay in the preferences, so that the next window opens them.

export function toggleShapePanel(): void {
    applyPreferences({ isShapePanelOpen: !getState().isShapePanelOpen });
}

export function togglePropertyPanel(): void {
    applyPreferences({ isPropertyPanelOpen: !getState().isPropertyPanelOpen });
}

export function toggleBottomPanel(): void {
    applyPreferences({ isBottomPanelOpen: !getState().isBottomPanelOpen });
}

export function openHelp(topic: HelpTopic): void {
    setState({ helpTopic: topic });
}

export function closeHelp(): void {
    setState({ helpTopic: null });
}

export function openImportDialog(request: ImportRequest): void {
    setState({ importRequest: request });
}

export function closeImportDialog(): void {
    setState({ importRequest: null });
}

export function openExportDialog(target: ExportTarget): void {
    setState({ exportTarget: target });
}

export function closeExportDialog(): void {
    setState({ exportTarget: null });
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

/** Gap between the bottom panel and the edges of the canvas. */
export const BOTTOM_PANEL_INSET = 10;
/** Share of the canvas height that the bottom panel may cover. */
export const BOTTOM_PANEL_HEIGHT_SHARE = 2 / 3;

type BottomPanelLayout = Pick<EditorState, 'isBottomPanelOpen' | 'canvasSize' | 'bottomPanelHeight'>;

/**
 * Part of the canvas that the bottom panel covers, from the canvas's top left corner, or `null` while it is closed.
 * It spans the bottom of the canvas.
 */
export function getBottomPanelRect(layout: BottomPanelLayout): Rect | null {
    if (!layout.isBottomPanelOpen)
        return null;

    const { canvasSize: size, bottomPanelHeight } = layout;
    const height = Math.min(bottomPanelHeight, size.height * BOTTOM_PANEL_HEIGHT_SHARE);
    return {
        x: BOTTOM_PANEL_INSET,
        y: size.height - BOTTOM_PANEL_INSET - height,
        width: Math.max(0, size.width - BOTTOM_PANEL_INSET * 2),
        height,
    };
}

/** Size of the canvas above the bottom panel, which zooming, fitting and new shapes center on. */
function getViewSize(state: EditorState): { width: number; height: number } {
    const panel = getBottomPanelRect(state);
    return panel === null ? state.canvasSize : { width: state.canvasSize.width, height: Math.max(0, panel.y) };
}

export function zoomBy(factor: number): void {
    const state = getState();
    const size = getViewSize(state);
    zoomAt({ x: size.width / 2, y: size.height / 2 }, state.viewport.zoom * factor);
}

export function resetZoom(): void {
    const size = getViewSize(getState());
    zoomAt({ x: size.width / 2, y: size.height / 2 }, 1);
}

export function fitToContent(): void {
    const state = getState();
    const canvasSize = getViewSize(state);
    const { bounds } = measureDiagram(state.diagram);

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
    const state = getState();
    const { viewport } = state;
    const size = getViewSize(state);
    return {
        x: (size.width / 2 - viewport.x) / viewport.zoom,
        y: (size.height / 2 - viewport.y) / viewport.zoom,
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
    const state = getState();
    const { diagram, viewport } = state;
    const node = diagram.nodes.find((candidate) => candidate.id === nodeId);

    if (node === undefined)
        return;

    const center = getCenter(node);
    const size = getViewSize(state);
    setState({
        selection: { nodeIds: [nodeId], lineIds: [] },
        viewport: {
            ...viewport,
            x: size.width / 2 - center.x * viewport.zoom,
            y: size.height / 2 - center.y * viewport.zoom,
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

/** Sets the text size of the selected cells, or of every cell of the selected nodes, in pixels. */
export function setFontSize(fontSize: number): void {
    updateSelectedCells({ fontSize });
}

/**
 * Gives the selected cells the listed text size next above or below their size. Cells of different sizes step from
 * the largest size when growing and from the smallest when shrinking, and then share one size.
 */
export function stepFontSize(direction: 1 | -1): void {
    const { diagram, selection } = getState();
    const sizes = getTargetCells(diagram, selection).map((cell) => cell.fontSize);

    if (sizes.length === 0)
        return;

    const size = getNextFontSize(direction > 0 ? Math.max(...sizes) : Math.min(...sizes), direction);

    if (sizes.some((item) => item !== size))
        setFontSize(size);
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

    const line = createNewLine(
        { nodeId: null, x: start.x, y: start.y },
        { nodeId: null, x: start.x + DEFAULT_LINE_LENGTH, y: start.y },
        'line',
    );
    commitDiagram(addLine(diagram, line));
    setState({ selection: { nodeIds: [], lineIds: [line.id] } });
    return line.id;
}

/** A new line in the default style. An arrow takes the whole style, and a plain line only its marker size. */
export function createNewLine(start: LineEnd, end: LineEnd, kind: 'arrow' | 'line'): DiagramLine {
    const { lineStyle } = getState();
    const line = createLine(start, end, 'none');
    return kind === 'arrow' ? { ...line, ...lineStyle } : { ...line, markerSize: lineStyle.markerSize };
}

// Preferences

/** Makes the style of a line the style of new arrows. A line without end markers is no arrow and is ignored. */
export function setDefaultLineStyle(style: LineStyle): void {
    if (style.startMarker === 'none' && style.endMarker === 'none')
        return;

    const { startMarker, endMarker, markerSize, dashed } = style;
    applyPreferences({ lineStyle: { startMarker, endMarker, markerSize, dashed } });
}

/** Shows or hides the canvas grid. Shapes keep snapping to it. */
export function toggleGrid(): void {
    applyPreferences({ isGridVisible: !getState().isGridVisible });
}

/** Sets the width of the property panel. A drag keeps the width only once it ends, with `isDone`. */
export function setPropertyPanelWidth(width: number, isDone: boolean): void {
    const propertyPanelWidth = clampSize(width, PROPERTY_PANEL_WIDTH);

    if (isDone)
        applyPreferences({ propertyPanelWidth });
    else
        setState({ propertyPanelWidth });
}

/** Sets the height of the detail box, where `null` lets it grow with its text. A drag keeps it once it ends. */
export function setMemoHeight(height: number | null, isDone: boolean): void {
    const memoHeight = height === null ? null : clampSize(height, MEMO_HEIGHT);

    if (isDone)
        applyPreferences({ memoHeight });
    else
        setState({ memoHeight });
}

/** Sets the height of the bottom panel over the canvas. A drag keeps the height only once it ends, with `isDone`. */
export function setBottomPanelHeight(height: number, isDone: boolean): void {
    const bottomPanelHeight = clampSize(height, BOTTOM_PANEL_HEIGHT);

    if (isDone)
        applyPreferences({ bottomPanelHeight });
    else
        setState({ bottomPanelHeight });
}

/** Sets the width of the file explorer in the bottom panel. A drag keeps the width only once it ends, with `isDone`. */
export function setFileExplorerWidth(width: number, isDone: boolean): void {
    const fileExplorerWidth = clampSize(width, FILE_EXPLORER_WIDTH);

    if (isDone)
        applyPreferences({ fileExplorerWidth });
    else
        setState({ fileExplorerWidth });
}

/** Takes preferences that another window of the app saved. Each open window keeps its own panels open or closed. */
export function receivePreferences(preferences: Preferences): void {
    const { isShapePanelOpen, isPropertyPanelOpen, isBottomPanelOpen, ...shared } = preferences;
    setState(shared);
}

function applyPreferences(patch: Partial<Preferences>): void {
    setState(patch);
    savePreferences(pickPreferences(getState()));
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
    await openLinkTarget(getState().diagram.nodes.find((node) => node.id === nodeId)?.link ?? '');
}

/**
 * Opens the link of a box or one written in a memo. `#id` shows the box with that id, and any other link opens in the
 * program that the system gives it.
 */
export async function openLinkTarget(target: string): Promise<void> {
    const { diagram, filePath, suggestedPath } = getState();
    const link = target.trim();

    if (link === '')
        return;

    if (link.startsWith('#')) {
        // A link goes to a box of the same page, or else to the first page that has a box with its id.
        const targetId = link.slice(1);
        const hasTarget = (candidate: Diagram): boolean => candidate.nodes.some((node) => node.id === targetId);
        const page = hasTarget(diagram) ? undefined : getPages(getState()).find((entry) => hasTarget(entry.diagram));

        if (page !== undefined)
            switchPage(page.id);

        if (page !== undefined || hasTarget(diagram))
            focusNode(targetId);
        else
            await window.desktopApi.showError('연결된 상자를 찾을 수 없습니다. 삭제되었을 수 있습니다.');

        return;
    }

    const error = await window.desktopApi.openLink(link, filePath ?? suggestedPath);

    if (error !== null)
        await window.desktopApi.showError(`링크를 열 수 없습니다.\n${error}`);
}
