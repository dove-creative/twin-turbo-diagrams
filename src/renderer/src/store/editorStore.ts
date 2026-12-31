import { create } from 'zustand';
import type { ExportTarget } from '../../../shared/desktopApi';
import { resolveLanguage, type LanguageSetting } from '../../../shared/language';
import { getMessages, setLanguage } from '../i18n/messages';
import { searchBoxes, type BoxSearchResult } from '../model/boxSearch';
import {
    DEFAULT_LINE_LENGTH,
    DEFAULT_NODE_SIZES,
    DEFAULT_TITLED_BOX_SIZE,
    GRID_SIZE,
    MAX_ZOOM,
    MIN_ZOOM,
} from '../model/constants';
import { getCellMargin, keepPadding, setCellPadding, type PaddingContext, type PaddingPatch, growParentsOf, settleIntoContainers } from '../model/containment';
import {
    addLine,
    addNodes,
    alignOrigin,
    collectWithDescendants,
    copyFragment,
    createLine,
    createNode,
    createTitledBox,
    findTopmostNodeAt,
    getDefaultNodeText,
    getTopLevelIds,
    insertFragment,
    measureDiagram,
    moveItems,
    removeItems,
    reparentNodes,
    updateLine,
    updateLines,
    updateNode,
    updateNodes,
    type DiagramFragment,
} from '../model/diagram';
import type { DrawioPage } from '../model/drawio/xml';
import { withLineLabel } from '../model/lineLabels';
import { createImage, holdsText, type PictureMove, type PictureSize } from '../model/pictures';
import { getArrowFrame, isSlantedArrow, resetArrowShape, withArrowFrame } from '../model/blockArrow';
import { getCenter, snapPointToGrid, snapToGrid, unionRects } from '../model/geometry';
import {
    createSingleCell,
    findCellIndex,
    getCellIndexAt,
    getCellIndexesInRange,
    getCellRange,
    getCellRect,
    getColumnCount,
    getRowCount,
    hasGrid,
    type CellRange,
} from '../model/grid';
import {
    canSeparateGridLines,
    getBoxMerge,
    getMovableLines,
    insertCellBeside,
    insertGridLine,
    mergeBoxes,
    mergeGridCells,
    removeGridLines,
    reorderGridLines,
    separateGridLines,
    splitGridCells,
    updateCells,
    type CellPatch,
    type GridAxis,
    type MovableLines,
} from '../model/gridEditing';
import { getNextFontSize, hasSameStyle, hasSameText, withTextRuns, type TextStyleName } from '../model/richText';
import {
    createDocument,
    createPage,
    EMPTY_MEMO,
    getNewPageName,
    hasMemo,
    hasSameMemo,
    isEmptyDiagram,
    pickMemo,
} from '../model/pages';
import { describeSelection } from '../model/selectionReference';
import { fitTextNode, fitToText, measureTextNode } from '../model/textMeasure';
import type {
    LabelPlace,
    LabelRef,
    LineEnd,
    LineSide,
    LineStyle,
    CellRef,
    Diagram,
    DiagramDocument,
    DiagramLine,
    DiagramNode,
    DiagramPage,
    GridCell,
    Memo,
    MemoOwner,
    NodeType,
    PictureFit,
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
import { slideGridLines } from './gridSlide';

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

/** One side of a history step: the document as it was there, and the pages to show on each side of the step. */
export interface HistoryEntry {
    document: DiagramDocument;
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

/**
 * Items of the shape panel. Every item but the line creates a node; a titled box is a box with two rows. An image needs
 * a file, so it comes from a paste or a drop instead.
 */
export type PaletteItem = Exclude<NodeType, 'image'> | 'titled-box' | 'line';
export type NodeItem = Exclude<PaletteItem, 'line'>;

/** Shape panel items in order: the shapes, the marks, the figures and the text. */
export const PALETTE_ITEMS: readonly PaletteItem[] = [
    'box', 'titled-box', 'line', 'start', 'end', 'choice', 'ellipse', 'diamond', 'arrow', 'text',
];

/** Keys that add shape panel items under the pointer. `T` starts a text with its editor open. */
export const PALETTE_KEYS: Record<PaletteItem, string> = {
    box: '1',
    'titled-box': '2',
    line: '3',
    start: '4',
    end: '5',
    choice: '6',
    ellipse: '7',
    diamond: '8',
    arrow: '9',
    text: 'T',
};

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
    /** Memo of the whole document, which every page shares. */
    documentMemo: Memo;
    /** How many documents this window has loaded, which tells the fields of one document from those of the next. */
    loadCount: number;
    /** Document as last saved or loaded. The editor has unsaved changes while its document differs from it. */
    savedDocument: DiagramDocument | null;
    filePath: string | null;
    /** A proposed .ttd path for an imported, still unsaved document. */
    suggestedPath: string | null;
    past: HistoryEntry[];
    future: HistoryEntry[];
    /** Content before an ongoing drag or field edit, which becomes one history step when it ends. */
    gestureBase: Pick<EditorState, 'diagram' | 'documentMemo'> | null;
    selection: Selection;
    tool: Tool;
    viewport: Viewport;
    canvasSize: { width: number; height: number };
    editingNodeId: string | null;
    /** Cell of the edited node whose text is being edited. */
    editingCell: CellRef | null;
    /** Label of a line whose text is being edited. It may have no text yet. */
    editingLabel: LabelRef | null;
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
    isPreferencesOpen: boolean;
    helpTopic: HelpTopic | null;
    /** File shown in the import dialog. */
    importRequest: ImportRequest | null;
    /** Chosen image file whose export waits for the choice between the active page and all pages. */
    exportTarget: ExportTarget | null;
    fileNotice: FileNotice | null;
    /** Path just copied, which the top bar tells for a moment. A new object for every copy restarts the notice. */
    pathCopyNotice: { path: string } | null;
    /** Language of the editor's own text, which the user sets for every window of the app. */
    language: LanguageSetting;
    /** Style of new arrows, which the user sets from a line with end markers. */
    lineStyle: LineStyle;
    /** Style of new plain lines, which the user sets from a line without end markers. */
    plainLineStyle: LineStyle;
    /** Padding of a new box in pixels, or `null` for none. */
    boxPaddingX: number | null;
    boxPaddingY: number | null;
    /** Line style that the user copied to paste onto other lines. It lasts until the window closes. */
    copiedLineStyle: LineStyle | null;
    /** Two boxes, selected together and both with memos, that wait for the user to pick the memo that stays. */
    boxMergeChoice: { firstId: string; secondId: string } | null;
    boxSearch: BoxSearchState;
    /** Whether the canvas draws its grid. Shapes snap to the grid either way. */
    isGridVisible: boolean;
    propertyPanelWidth: number;
    /** Height of the detail box of the memo, or `null` while it grows with its text. */
    memoHeight: number | null;
    bottomPanelHeight: number;
    fileExplorerWidth: number;
}

/** Search for boxes in the corner of the canvas. The query stays for the next search after it closes. */
export interface BoxSearchState {
    isOpen: boolean;
    query: string;
    /** Index of the result shown, or -1 while the search shows none. */
    index: number;
    /** How many times the search was asked for the keyboard, so that each request focuses it again. */
    focusRequests: number;
}

export const EMPTY_SELECTION: Selection = { nodeIds: [], lineIds: [] };

const HISTORY_LIMIT = 200;
const initialDocument = createDocument();
const [initialPage] = initialDocument.pages;

export const useEditorStore = create<EditorState>(() => ({
    diagram: initialPage.diagram,
    pages: initialDocument.pages,
    pageId: initialPage.id,
    documentMemo: EMPTY_MEMO,
    loadCount: 0,
    savedDocument: initialDocument,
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
    editingLabel: null,
    pendingTextNodeId: null,
    textEditorStyle: null,
    linkPickSourceId: null,
    isPreferencesOpen: false,
    helpTopic: null,
    importRequest: null,
    exportTarget: null,
    fileNotice: null,
    pathCopyNotice: null,
    copiedLineStyle: null,
    boxMergeChoice: null,
    boxSearch: { isOpen: false, query: '', index: -1, focusRequests: 0 },
    // The panels open as they were left, with the other settings of the app.
    ...loadPreferences(),
}));

const getState = useEditorStore.getState;
const setState = useEditorStore.setState;

// The editor's text follows the language preference from the first drawing on.
applyLanguage(getState().language);
useEditorStore.subscribe((state, previous) => {
    if (state.language !== previous.language)
        applyLanguage(state.language);
});

function applyLanguage(setting: LanguageSetting): void {
    setLanguage(resolveLanguage(setting, navigator.languages));
}

/** Step at which each selected node joined the selection. Nodes that joined in one step share it. */
let selectionSteps = new Map<string, number>();
let selectionStepCount = 0;

useEditorStore.subscribe((state, previous) => {
    if (state.selection.nodeIds === previous.selection.nodeIds)
        return;

    selectionStepCount++;
    selectionSteps = new Map(state.selection.nodeIds.map((id) => [id, selectionSteps.get(id) ?? selectionStepCount]));
});

/** Counts the given selected nodes as selected together, as a marquee selects them over several moves. */
export function joinSelectionSteps(nodeIds: string[]): void {
    selectionStepCount++;

    for (const id of nodeIds) {
        if (selectionSteps.has(id))
            selectionSteps.set(id, selectionStepCount);
    }
}

let clipboard: DiagramFragment | null = null;
/** File of the document that the copied shapes come from, which the paths of their pictures start at. */
let clipboardPath: string | null = null;
/**
 * Offset of the last paste, how many pastes in a row took it and the copies they made, so that repeated pastes step
 * aside.
 */
let lastPaste: { offset: Point; count: number; copyIds: Set<string> } | null = null;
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

/** The document with its current content. */
export function getDocument(
    state: Pick<EditorState, 'diagram' | 'pages' | 'pageId' | 'documentMemo'>,
): DiagramDocument {
    return { ...state.documentMemo, pages: getPages(state) };
}

export function getActivePage(state: Pick<EditorState, 'diagram' | 'pages' | 'pageId'>): DiagramPage {
    const page = state.pages.find((candidate) => candidate.id === state.pageId)!;
    return { ...page, diagram: state.diagram };
}

/** Whether a text editor is open on the canvas. */
export function isEditingText(state: Pick<EditorState, 'editingNodeId' | 'editingLabel'>): boolean {
    return state.editingNodeId !== null || state.editingLabel !== null;
}

export function isDirty(state: EditorState): boolean {
    const { savedDocument, pages } = state;

    if (savedDocument === null || savedDocument.pages.length !== pages.length)
        return true;

    if (!hasSameMemo(savedDocument, state.documentMemo))
        return true;

    return pages.some((page, index) => {
        const saved = savedDocument.pages[index];
        const diagram = page.id === state.pageId ? state.diagram : page.diagram;
        return page.id !== saved.id || page.name !== saved.name || diagram !== saved.diagram;
    });
}

/** Adds a step to the history: before it, the document as `before` holds it, and after it, the page `nextPageId`. */
function pushHistory(before: EditorState, nextPageId: string): HistoryEntry[] {
    const entry = { document: getDocument(before), pageId: before.pageId, otherPageId: nextPageId };
    return [...before.past, entry].slice(-HISTORY_LIMIT);
}

/** The current side of a step that `entry` is the other side of. */
function reverseEntry(state: EditorState, entry: HistoryEntry): HistoryEntry {
    return {
        document: getDocument(state),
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
        editingLabel: null,
        pendingTextNodeId: null,
        linkPickSourceId: null,
    });

    const viewport = pageViewports.get(page.id);

    if (viewport === undefined)
        fitToContent();
    else
        setState({ viewport });
}

/** Shows the pages of another state of the document, as `showPages` does, with its memo. */
function showDocument(document: DiagramDocument, pageId: string): void {
    setState({ documentMemo: pickMemo(document) });
    showPages(document.pages, pageId);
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
        documentMemo: pickMemo(document),
        loadCount: getState().loadCount + 1,
        savedDocument: suggestedPath === null ? document : null,
        filePath,
        suggestedPath,
        past: [],
        future: [],
        gestureBase: null,
        selection: EMPTY_SELECTION,
        tool: 'select',
        editingNodeId: null,
        editingCell: null,
        editingLabel: null,
        pendingTextNodeId: null,
        linkPickSourceId: null,
        fileNotice: null,
        boxSearch: { ...getState().boxSearch, index: -1 },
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

    const entry: HistoryEntry = {
        document: getDocument(state),
        pageId: state.pageId,
        otherPageId: state.pageId,
        isOriginAlignment: true,
    };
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
        savedDocument: next,
        past: pushHistory(state, page.id),
        future: [],
        linkPickSourceId: hasLinkSource ? state.linkPickSourceId : null,
        fileNotice: null,
    });
    showDocument(next, page.id);
    pruneSelection();
}

export function setFileNotice(notice: FileNotice | null): void {
    setState({ fileNotice: notice });
}

export function setPathCopyNotice(notice: { path: string } | null): void {
    setState({ pathCopyNotice: notice });
}

export function markSaved(document: DiagramDocument, filePath: string): void {
    setState({ savedDocument: document, filePath, suggestedPath: null, fileNotice: null });
}

/**
 * Takes the new paths of picture files that went to another folder with the document, on every page and in the history
 * as well, so that undo does not bring the old paths back.
 */
export function movePictures(move: PictureMove): void {
    const { diagram, pages, past, future, gestureBase } = getState();
    const moveEntry = (entry: HistoryEntry) => ({ ...entry, document: move.moveDocument(entry.document) });
    setState({
        diagram: move.moveDiagram(diagram),
        pages: pages.map((page) => ({ ...page, diagram: move.moveDiagram(page.diagram) })),
        past: past.map(moveEntry),
        future: future.map(moveEntry),
        gestureBase: gestureBase && { ...gestureBase, diagram: move.moveDiagram(gestureBase.diagram) },
    });
}

// History

/** Makes a change one history step. `context` tells what the change does to boxes that keep a padding. */
export function commitDiagram(changed: Diagram, context?: PaddingContext): void {
    const state = getState();

    if (changed === state.diagram)
        return;

    const next = keepPadding(changed, state.diagram, context);
    setState({ diagram: next, past: pushHistory(state, state.pageId), future: [] });
}

export function beginGesture(): void {
    const { diagram, documentMemo } = getState();
    setState({ gestureBase: { diagram, documentMemo } });
}

/** Shows a change of the open gesture. `context` tells what it does to boxes that keep a padding. */
export function updateGesture(next: Diagram, context?: PaddingContext): void {
    const { diagram, gestureBase } = getState();
    setState({ diagram: keepPadding(next, gestureBase?.diagram ?? diagram, context) });
}

export function endGesture(): void {
    const state = getState();
    const { gestureBase } = state;

    if (gestureBase === null)
        return;

    if (gestureBase.diagram === state.diagram && hasSameMemo(gestureBase.documentMemo, state.documentMemo)) {
        setState({ gestureBase: null });
        return;
    }

    setState({ gestureBase: null, past: pushHistory({ ...state, ...gestureBase }, state.pageId), future: [] });
}

export function cancelGesture(): void {
    const { gestureBase } = getState();

    if (gestureBase !== null)
        setState({ ...gestureBase, gestureBase: null });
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
        editingLabel: null,
    });
    showDocument(entry.document, entry.pageId);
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
        editingLabel: null,
    });
    showDocument(entry.document, entry.pageId);
    pruneSelection();
}

// Memos

/** Memo of a shape on the active page or of the document. A shape that is not on the page has none. */
export function getMemo(state: Pick<EditorState, 'diagram' | 'documentMemo'>, owner: MemoOwner): Memo | undefined {
    if (owner === null)
        return state.documentMemo;

    const shapes: readonly (DiagramNode | DiagramLine)[] = owner.kind === 'node'
        ? state.diagram.nodes
        : state.diagram.lines;
    return shapes.find((shape) => shape.id === owner.id);
}

function withMemo(diagram: Diagram, { kind, id }: NonNullable<MemoOwner>, patch: Partial<Memo>): Diagram {
    return kind === 'node' ? updateNode(diagram, id, patch) : updateLine(diagram, id, patch);
}

/** Changes a memo as a part of an ongoing field edit. */
export function updateMemo(owner: MemoOwner, patch: Partial<Memo>): void {
    const { diagram, documentMemo } = getState();

    if (owner === null)
        setState({ documentMemo: { ...documentMemo, ...patch } });
    else
        updateGesture(withMemo(diagram, owner, patch));
}

/** Changes a memo as one history step. */
export function commitMemo(owner: MemoOwner, patch: Partial<Memo>): void {
    const state = getState();

    if (owner !== null) {
        commitDiagram(withMemo(state.diagram, owner, patch));
        return;
    }

    const documentMemo = { ...state.documentMemo, ...patch };

    if (!hasSameMemo(documentMemo, state.documentMemo))
        setState({ documentMemo, past: pushHistory(state, state.pageId), future: [] });
}

// Pages

/** Changes the pages as one history step. */
function commitPages(pages: DiagramPage[], pageId: string): void {
    const state = getState();
    setState({ past: pushHistory(state, pageId), future: [] });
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

    const page = createPage(getMessages().pages.copyName(pages[index].name), pages[index].diagram);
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

/** Canvas point under the pointer, or `null` while the pointer is off the canvas. */
export function getCanvasPointer(): Point | null {
    if (canvasPointer === null)
        return null;

    const { viewport } = getState();
    return { x: (canvasPointer.x - viewport.x) / viewport.zoom, y: (canvasPointer.y - viewport.y) / viewport.zoom };
}

/** Canvas point under the pointer while the pointer is over the canvas, and the center of the view otherwise. */
export function getPointerOrViewportCenter(): Point {
    return getCanvasPointer() ?? getViewportCenter();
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

// Box search

export function getBoxSearchResults(
    state: Pick<EditorState, 'diagram' | 'pages' | 'pageId' | 'boxSearch'>,
): BoxSearchResult[] {
    return searchBoxes(getPages(state), state.boxSearch.query);
}

/** Opens the box search, or gives it the keyboard again with its query selected. */
export function openBoxSearch(): void {
    const { boxSearch } = getState();
    setState({ boxSearch: { ...boxSearch, isOpen: true, focusRequests: boxSearch.focusRequests + 1 } });
}

export function closeBoxSearch(): void {
    setState({ boxSearch: { ...getState().boxSearch, isOpen: false } });
}

/** Searches for the query and shows the first result on the active page, or else on a page after it. */
export function setBoxSearchQuery(query: string): void {
    const state = getState();
    const results = searchBoxes(getPages(state), query);
    const activeIndex = getPageIndex(state, state.pageId);
    const next = results.findIndex((result) => getPageIndex(state, result.pageId) >= activeIndex);
    const index = results.length === 0 ? -1 : Math.max(0, next);
    setState({ boxSearch: { ...state.boxSearch, query, index } });

    if (index >= 0)
        showBoxSearchResult(results[index]);
}

/** Shows the next result, or the one before it for a negative step, going round at either end. */
export function stepBoxSearch(step: number): void {
    const state = getState();
    const results = getBoxSearchResults(state);
    const { index } = state.boxSearch;

    if (results.length === 0)
        return;

    // A search that shows no result, or one that edits took away, starts again at an end.
    const nextIndex = index < 0 || index >= results.length
        ? (step > 0 ? 0 : results.length - 1)
        : (index + step + results.length) % results.length;
    setState({ boxSearch: { ...state.boxSearch, index: nextIndex } });
    showBoxSearchResult(results[nextIndex]);
}

/** Shows the page of a result, with its box in the middle of the view and selected. */
function showBoxSearchResult({ pageId, nodeId }: BoxSearchResult): void {
    switchPage(pageId);

    if (getState().pageId === pageId)
        focusNode(nodeId);
}

// Nodes

/** A new box with the padding of the preferences in the cell that takes other boxes, below the title if it has one. */
function withDefaultPadding(node: DiagramNode): DiagramNode {
    const { boxPaddingX, boxPaddingY } = getState();

    if (node.type !== 'box')
        return node;

    const last = node.cells.length - 1;
    const cells = node.cells.map((cell, index) => (index < last ? cell : {
        ...cell,
        ...(boxPaddingX === null ? {} : { paddingX: boxPaddingX }),
        ...(boxPaddingY === null ? {} : { paddingY: boxPaddingY }),
    }));
    return { ...node, cells };
}

export function insertNode(item: NodeItem, center: Point, parentId: string | null): string {
    const { diagram } = getState();
    const size = item === 'text'
        ? measureTextNode(createSingleCell('text', getDefaultNodeText('text'))[0])
        : item === 'titled-box' ? DEFAULT_TITLED_BOX_SIZE : DEFAULT_NODE_SIZES[item];
    let position = snapPointToGrid({ x: center.x - size.width / 2, y: center.y - size.height / 2 });

    // Keep repeated inserts from landing exactly on top of each other.
    for (let attempt = 0; attempt < 50; attempt++) {
        if (!diagram.nodes.some((node) => node.x === position.x && node.y === position.y))
            break;

        position = { x: position.x + GRID_SIZE * 2, y: position.y + GRID_SIZE * 2 };
    }

    const created: DiagramNode = item === 'titled-box'
        ? createTitledBox(position, parentId)
        : { ...createNode(item, position, parentId), ...size };
    const node = withDefaultPadding(created);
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
 * In a box with several cells, the edited cell becomes the selected cell. Images and marks have no text to edit.
 */
export function startEditing(nodeId: string, cell?: CellRef): void {
    const { diagram, selection } = getState();
    const node = diagram.nodes.find((candidate) => candidate.id === nodeId);

    if (node === undefined || !holdsText(node))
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
    const changed = { ...node, cells };
    const fitted = node.type === 'text' ? fitTextNode(node, changed) : changed;

    // Longer text makes a text node larger, which its container must still hold.
    const next = growParentsOf(updateNode(diagram, nodeId, fitted), [nodeId], diagram);

    if (isPending) {
        updateGesture(next);
        endGesture();
        return;
    }

    if (!hasSameText(edited, cell))
        commitDiagram(next);
}

/** Opens the text editor on a label of a line and selects the line. */
export function startEditingLabel(lineId: string, place: LabelPlace = 'middle'): void {
    if (getState().diagram.lines.some((line) => line.id === lineId))
        setState({ editingLabel: { lineId, place }, selection: { nodeIds: [], lineIds: [lineId] } });
}

/** Applies the text of the label editor and closes the editor. An empty text removes the label. */
export function commitLineLabel(lineId: string, place: LabelPlace, text: string): void {
    const { diagram } = getState();
    const line = diagram.lines.find((candidate) => candidate.id === lineId);
    setState({ editingLabel: null });

    if (line === undefined)
        return;

    const label = line.labels?.[place];
    const isEmpty = text.trim() === '';

    if (isEmpty ? label !== undefined : label?.text !== text)
        commitDiagram(updateLine(diagram, lineId, withLineLabel(line, place, isEmpty ? null : { ...label, text })));
}

/** Changes the text of a label as a part of an ongoing field edit. */
export function updateLineLabel(lineId: string, place: LabelPlace, text: string): void {
    const { diagram } = getState();
    const line = diagram.lines.find((candidate) => candidate.id === lineId);

    if (line !== undefined)
        updateGesture(updateLine(diagram, lineId, withLineLabel(line, place, { ...line.labels?.[place], text })));
}

/** Ends a field edit of a label. A label left empty goes away, with the place it was dragged to. */
export function endLineLabelEdit(lineId: string, place: LabelPlace): void {
    const { diagram } = getState();
    const line = diagram.lines.find((candidate) => candidate.id === lineId);

    if (line?.labels?.[place]?.text.trim() === '')
        updateGesture(updateLine(diagram, lineId, withLineLabel(line, place, null)));

    endGesture();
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

/** Changes lines in one history step. A line made straight gives up the route that the user shaped. */
export function updateLineProperties(lineIds: string[], patch: Partial<DiagramLine>): void {
    const change = patch.straight ? { ...patch, manualRoute: undefined } : patch;
    commitDiagram(updateLines(getState().diagram, lineIds, change));
}

/** Gives the start of each line its end marker and the other way around, in one history step. */
export function swapLineMarkers(lineIds: string[]): void {
    const { diagram } = getState();
    const lines = diagram.lines.map((line) => {
        return lineIds.includes(line.id) ? { ...line, startMarker: line.endMarker, endMarker: line.startMarker } : line;
    });
    commitDiagram({ ...diagram, lines });
}

/** Shows a line color while a color picker is open. The picker's first change starts one history step. */
export function previewLineColor(lineIds: string[], color: string): void {
    if (getState().gestureBase === null)
        beginGesture();

    updateGesture(updateLines(getState().diagram, lineIds, { color }));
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

// Pictures

/** Where a picture goes: a cell of a box. */
export interface PictureCell {
    nodeId: string;
    cell: CellRef;
}

/** The cell that a pasted picture goes into: the first selected cell, or the only cell of the only selected box. */
export function getSelectedPictureCell(diagram: Diagram, selection: Selection): PictureCell | null {
    const selected = getSelectedCells(diagram, selection);

    if (selected !== null) {
        const { node, range } = selected;
        const { row, column } = node.cells[Math.min(...getCellIndexesInRange(node, range))];
        return { nodeId: node.id, cell: { row, column } };
    }

    const [nodeId] = selection.nodeIds;
    const node = selection.nodeIds.length === 1 && selection.lineIds.length === 0
        ? diagram.nodes.find((candidate) => candidate.id === nodeId)
        : undefined;
    return node === undefined || node.type !== 'box' || hasGrid(node) ? null : { nodeId, cell: { row: 0, column: 0 } };
}

/** The cell under a canvas point, which takes a picture dropped there, or `null` away from the boxes. */
export function findPictureCell(diagram: Diagram, point: Point): PictureCell | null {
    const box = findTopmostNodeAt(diagram, point, { containersOnly: true });

    if (box === null)
        return null;

    const { row, column } = box.cells[getCellIndexAt(box, point)];
    return { nodeId: box.id, cell: { row, column } };
}

/** Puts a picture into a cell, in place of the one there. Returns `false` when the cell is gone. */
export function setCellPicture({ nodeId, cell }: PictureCell, path: string): boolean {
    const { diagram } = getState();
    const node = diagram.nodes.find((candidate) => candidate.id === nodeId);
    const current = node?.cells[findCellIndex(node, cell)];

    if (node === undefined || current === undefined)
        return false;

    const picture = { path, fit: current.picture?.fit ?? 'contain' };
    commitDiagram(updateCells(diagram, [nodeId], { picture }, getCellRange(node, cell, cell)));
    return true;
}

/** Changes how the pictures in a block of cells, or in every cell of a box, fill their cells. */
export function setPictureFit(nodeId: string, fit: PictureFit, range?: CellRange): void {
    const { diagram } = getState();
    const node = diagram.nodes.find((candidate) => candidate.id === nodeId);

    if (node === undefined)
        return;

    const indexes = new Set(range === undefined ? node.cells.keys() : getCellIndexesInRange(node, range));
    const cells = node.cells.map((cell, index) => {
        return cell.picture !== undefined && indexes.has(index)
            ? { ...cell, picture: { ...cell.picture, fit } }
            : cell;
    });
    commitDiagram(updateNode(diagram, nodeId, { cells }));
}

/** Takes the pictures out of a block of cells, or of every cell of a box. Their files stay. */
export function removeCellPictures(nodeId: string, range?: CellRange): void {
    commitDiagram(updateCells(getState().diagram, [nodeId], { picture: undefined }, range));
}

/**
 * Adds pictures as images in a row, selected. Dropped pictures center on the point where they were dropped, and pasted
 * ones, without a point, go where pasted shapes go.
 */
export function insertImages(pictures: readonly { path: string; size: PictureSize }[], point?: Point): void {
    const nodes: DiagramNode[] = [];
    let x = 0;

    for (const { path, size } of pictures) {
        const image = createImage(path, size, { x, y: 0 });
        nodes.push(image);
        x = Math.ceil((x + image.width) / GRID_SIZE) * GRID_SIZE + GRID_SIZE * 2;
    }

    const bounds = unionRects(nodes);

    if (bounds === null)
        return;

    if (point === undefined) {
        insertShapes({ nodes, lines: [] }, getPasteOffset(bounds));
        return;
    }

    const offset = snapPointToGrid({ x: point.x - bounds.width / 2, y: point.y - bounds.height / 2 });
    insertShapes({ nodes, lines: [] }, offset, point);
}

// Cells

/** Divides a box into one more column or row, adding it at a position from 0 before the first to the count. */
export function addGridLine(nodeId: string, axis: GridAxis, index: number): void {
    commitDiagram(insertGridLine(getState().diagram, nodeId, axis, index));
    setState({ selection: { nodeIds: [nodeId], lineIds: [] } });
}

/** Adds a cell on one side of a cell, with the rest of its row or column, and selects it. */
export function addCellBeside(nodeId: string, cell: CellRef, side: LineSide): void {
    const result = insertCellBeside(getState().diagram, nodeId, cell, side);

    if (result === null)
        return;

    commitDiagram(result.diagram);
    selectCells(nodeId, result.cell);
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

/**
 * Selects the same block of cells after its columns or rows moved from the index `start` to `to`. `cells` is the
 * selected block before the move.
 */
export function selectMovedCells(
    nodeId: string,
    cells: CellSelection,
    { axis, start }: MovableLines,
    to: number,
): void {
    const move = ({ row, column }: CellRef): CellRef => {
        return axis === 'column' ? { row, column: column + to - start } : { row: row + to - start, column };
    };
    selectCells(nodeId, move(cells.anchor), move(cells.focus));
}

/** Moves the columns or rows of the selected cells one place back or on, past any place where they cannot go. */
export function moveSelectedGridLines(axis: GridAxis, direction: -1 | 1): void {
    const { diagram, selection } = getState();
    const target = getSelectedCells(diagram, selection);
    const lines = target === null ? null : getMovableLines(target.node, target.range, axis);

    if (target === null || lines === null)
        return;

    const to = direction < 0
        ? lines.targets.filter((index) => index < lines.start).at(-1)
        : lines.targets.find((index) => index > lines.start);

    if (to === undefined)
        return;

    const next = reorderGridLines(diagram, target.node.id, lines, to);
    const node = next.nodes.find((candidate) => candidate.id === target.node.id)!;
    commitDiagram(next, { reframedIds: new Set([node.id]) });
    selectMovedCells(node.id, selection.cells!, lines, to);
    slideGridLines(target.node, lines, { node: target.node, index: lines.start }, { node, index: to });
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

/** Rows or columns that the selected cells fill and that can become a box of their own. */
export function getSeparableLines(
    node: DiagramNode,
    range: CellRange,
): { axis: GridAxis; start: number; end: number } | null {
    const axis = getWholeLinesAxis(node, range);

    if (axis === null)
        return null;

    const [start, end] = axis === 'column' ? [range.column, range.columnEnd] : [range.row, range.rowEnd];
    return canSeparateGridLines(node, axis, start, end) ? { axis, start, end } : null;
}

/** Takes the selected rows or columns out of their box into a new box in the same place, and selects it. */
export function separateSelectedCells(): void {
    const { diagram, selection } = getState();
    const target = getSelectedCells(diagram, selection);
    const lines = target === null ? null : getSeparableLines(target.node, target.range);

    if (target === null || lines === null)
        return;

    const result = separateGridLines(diagram, target.node.id, lines.axis, lines.start, lines.end)!;
    commitDiagram(result.diagram);
    setState({ selection: { nodeIds: [result.nodeId], lineIds: [] } });
}

// Merging boxes

/** The two selected boxes, when the selection is just two boxes that can merge. */
export function getSelectedBoxPair(diagram: Diagram, selection: Selection): [DiagramNode, DiagramNode] | null {
    if (selection.nodeIds.length !== 2 || selection.lineIds.length > 0)
        return null;

    const merge = getBoxMerge(diagram, selection.nodeIds[0], selection.nodeIds[1]);
    return merge === null ? null : [merge.first, merge.second];
}

/**
 * Merges the two selected boxes into one. The merged box keeps the memo of the box with a memo, or of the box selected
 * first when both have one. When both have memos and were selected together, the user picks the memo first.
 */
export function mergeSelectedBoxes(): void {
    const { diagram, selection } = getState();
    const pair = getSelectedBoxPair(diagram, selection);

    if (pair === null)
        return;

    const [first, second] = selection.nodeIds;
    const boxesWithMemo = pair.filter(hasMemo);

    if (boxesWithMemo.length === 1) {
        mergeBoxesKeeping(boxesWithMemo[0].id);
        return;
    }

    const firstStep = selectionSteps.get(first) ?? 0;
    const secondStep = selectionSteps.get(second) ?? 0;

    if (boxesWithMemo.length === 2 && firstStep === secondStep) {
        // The choice lists the boxes in reading order, top to bottom or left to right.
        setState({ boxMergeChoice: { firstId: pair[0].id, secondId: pair[1].id } });
        return;
    }

    mergeBoxesKeeping(secondStep < firstStep ? second : first);
}

/** Merges the two selected boxes, keeping the id, memos and link of the given one. */
export function mergeBoxesKeeping(keptId: string): void {
    const { diagram, selection } = getState();
    const otherId = selection.nodeIds.find((id) => id !== keptId);
    setState({ boxMergeChoice: null });

    if (otherId === undefined || getBoxMerge(diagram, keptId, otherId) === null)
        return;

    commitDiagram(mergeBoxes(diagram, keptId, otherId));
    setSelection({ nodeIds: [keptId], lineIds: [] });
}

export function cancelBoxMerge(): void {
    setState({ boxMergeChoice: null });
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
        nodes: next.nodes.map((node, index) => {
            return node.type === 'text' && selection.nodeIds.includes(node.id)
                ? fitTextNode(diagram.nodes[index], node)
                : node;
        }),
    };

    // Containers of text nodes may need to grow.
    return growParentsOf(fitted, selection.nodeIds, diagram);
}

/** Gives a text node the size of its text again, which it then follows. */
export function fitTextSize(nodeId: string): void {
    const { diagram } = getState();
    const node = diagram.nodes.find((candidate) => candidate.id === nodeId);

    if (node === undefined || node.type !== 'text')
        return;

    const next = updateNode(diagram, nodeId, { ...fitToText(node), fixedSize: undefined });
    commitDiagram(growParentsOf(next, [nodeId], diagram));
}

/**
 * Sets the padding of the selected cells, or of every cell of the selected boxes, in pixels. The cells keep it until
 * `null` clears it.
 */
export function setSelectedCellPadding(patch: PaddingPatch): void {
    const { diagram, selection } = getState();
    const range = getSelectedCells(diagram, selection)?.range;
    let next = diagram;

    for (const nodeId of selection.nodeIds) {
        const node = diagram.nodes.find((candidate) => candidate.id === nodeId);

        if (node?.type === 'box') {
            const indexes = range === undefined ? node.cells.keys() : getCellIndexesInRange(node, range);
            next = setCellPadding(next, nodeId, indexes, patch);
        }
    }

    commitDiagram(next);
}

/** Changes the selected arrows in one history step. */
function changeSelectedArrows(change: (node: DiagramNode) => DiagramNode): void {
    const { diagram, selection } = getState();
    const ids: string[] = [];
    const nodes = diagram.nodes.map((node) => {
        if (node.type !== 'arrow' || !selection.nodeIds.includes(node.id))
            return node;

        ids.push(node.id);
        return change(node);
    });

    if (ids.length > 0)
        commitDiagram(growParentsOf({ ...diagram, nodes }, ids, diagram));
}

/** Turns the selected arrows around their middles to an angle, in degrees clockwise from one that points right. */
export function setArrowRotation(rotation: number): void {
    changeSelectedArrows((node) => {
        const turned = withArrowFrame(node, { rotation });

        if (isSlantedArrow(turned))
            return turned;

        // Upright and flat arrows round opposite ways, so that turning back undoes the rounding.
        const round = rotation % 180 === 0 ? Math.ceil : Math.floor;
        const place = (value: number): number => round(value / GRID_SIZE) * GRID_SIZE + 0;
        return { ...turned, x: place(turned.x), y: place(turned.y) };
    });
}

/** Sets the length of the head or the thickness of the shaft of the selected arrows, in percent of their breadth. */
export function setArrowPart(part: 'head' | 'shaft', percent: number): void {
    changeSelectedArrows((node) => withArrowFrame(node, { [part]: getArrowFrame(node).breadth * percent / 100 }));
}

/** Gives the selected arrows the default head and shaft again. */
export function resetArrowShapes(): void {
    changeSelectedArrows(resetArrowShape);
}

function updateSelectedCells(patch: CellPatch): void {
    const { diagram, selection } = getState();
    commitDiagram(changeSelectedCells(diagram, selection, patch));
}

/** The selected cells, or every cell of the selected nodes. Images and marks have no cells to style. */
export function getTargetCells(diagram: Diagram, selection: Selection): GridCell[] {
    const nodes = diagram.nodes.filter((node) => selection.nodeIds.includes(node.id) && holdsText(node));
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

/** A new line in the default style of its kind: the arrow style for an arrow, the plain line style for a line. */
export function createNewLine(start: LineEnd, end: LineEnd, kind: 'arrow' | 'line'): DiagramLine {
    const { lineStyle, plainLineStyle } = getState();
    return { ...createLine(start, end, 'none'), ...(kind === 'arrow' ? lineStyle : plainLineStyle) };
}

/** Whether a line has a marker at either end, which makes it an arrow rather than a plain line. */
export function isArrow(line: LineStyle): boolean {
    return line.startMarker !== 'none' || line.endMarker !== 'none';
}

export function hasLineStyle(line: LineStyle, style: LineStyle): boolean {
    return line.startMarker === style.startMarker && line.endMarker === style.endMarker
        && line.markerSize === style.markerSize && line.dashed === style.dashed
        && line.double === style.double && line.color === style.color && line.straight === style.straight;
}

/** The style that every line shares, or `null` when there are no lines or their styles differ. */
export function getCommonLineStyle(lines: DiagramLine[]): LineStyle | null {
    return lines.length > 0 && lines.every((line) => hasLineStyle(line, lines[0])) ? pickLineStyle(lines[0]) : null;
}

/** The style among the fields of a line, without its other fields. */
function pickLineStyle(line: LineStyle): LineStyle {
    const { startMarker, endMarker, markerSize, dashed, double, color, straight } = line;
    return { startMarker, endMarker, markerSize, dashed, double, color, straight };
}

/**
 * Selected lines that line styles apply to. A selection of lines alone gives every line. A selection with nodes, such
 * as one of everything, gives only its arrows, so that plain lines such as section boundaries keep their look.
 */
export function getStyleTargetLines(diagram: Diagram, selection: Selection): DiagramLine[] {
    const lines = diagram.lines.filter((line) => selection.lineIds.includes(line.id));
    return selection.nodeIds.length === 0 ? lines : lines.filter(isArrow);
}

/** Keeps the style of the selected lines to paste onto other lines. Lines of different styles give no style. */
export function copyLineStyle(): void {
    const { diagram, selection } = getState();
    const style = getCommonLineStyle(getStyleTargetLines(diagram, selection));

    if (style !== null)
        setState({ copiedLineStyle: style });
}

/** Gives the selected lines the copied style in one history step. */
export function pasteLineStyle(): void {
    const { diagram, selection, copiedLineStyle } = getState();

    if (copiedLineStyle === null)
        return;

    const lineIds = getStyleTargetLines(diagram, selection)
        .filter((line) => !hasLineStyle(line, copiedLineStyle))
        .map((line) => line.id);

    if (lineIds.length > 0)
        updateLineProperties(lineIds, copiedLineStyle);
}

// Preferences

/** Sets the padding of boxes added from now on, in pixels, or none with `null`. */
export function setBoxPaddingPreference(patch: PaddingPatch): void {
    applyPreferences({
        ...(patch.paddingX === undefined ? {} : { boxPaddingX: patch.paddingX }),
        ...(patch.paddingY === undefined ? {} : { boxPaddingY: patch.paddingY }),
    });
}

export function openPreferences(): void {
    setState({ isPreferencesOpen: true });
}

export function closePreferences(): void {
    setState({ isPreferencesOpen: false });
}

/** Sets the language of the editor's text in every window of the app. */
export function setLanguagePreference(language: LanguageSetting): void {
    applyPreferences({ language });
}

/**
 * Makes the style of a line the default style of its kind. A line with end markers sets the style of new arrows, and a
 * line without them the style of new plain lines.
 */
export function setDefaultLineStyle(style: LineStyle): void {
    const kept = pickLineStyle(style);
    applyPreferences(isArrow(style) ? { lineStyle: kept } : { plainLineStyle: kept });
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

/** Deletes the selected nodes and lines. With cells selected, it clears their text and pictures instead. */
export function deleteSelection(): void {
    const { diagram, selection } = getState();

    if (selection.nodeIds.length === 0 && selection.lineIds.length === 0)
        return;

    const cells = getSelectedCells(diagram, selection);

    if (cells !== null) {
        // Whole rows or columns go with their cells. Other cells, and a block that fills the box, lose their content.
        const axis = getWholeLinesAxis(cells.node, cells.range);

        if (axis !== null)
            removeSelectedGridLines(axis);
        else
            commitDiagram(updateCells(diagram, [cells.node.id], { text: '', picture: undefined }, cells.range));

        return;
    }

    commitDiagram(removeItems(diagram, selection.nodeIds, selection.lineIds));
    clearSelection();
}

/**
 * Axis of the rows or columns that a block of cells fills from edge to edge, or `null` when it fills neither or
 * removing them would leave the box no cells.
 */
export function getWholeLinesAxis(node: DiagramNode, range: CellRange): GridAxis | null {
    const fillsRows = range.column === 0 && range.columnEnd >= getColumnCount(node);
    const fillsColumns = range.row === 0 && range.rowEnd >= getRowCount(node);

    if (fillsRows && !removesEveryLine(node, range, 'row'))
        return 'row';

    if (fillsColumns && !removesEveryLine(node, range, 'column'))
        return 'column';

    return null;
}

/**
 * Keeps the selection to paste in the editor, and puts a text that names the selected shapes and their file on the
 * clipboard, so that an agent's chat can take it. Returns `false` when nothing is selected.
 */
export function copySelection(): boolean {
    const state = getState();
    const { diagram, selection, filePath } = state;

    if (!keepSelectionToPaste())
        return false;

    const { id, name } = getActivePage(state);
    window.desktopApi.writeClipboardText(describeSelection({
        filePath,
        page: { id, name },
        diagram,
        nodeIds: selection.nodeIds,
        lineIds: selection.lineIds,
        cellRange: getSelectedCells(diagram, selection)?.range,
    }));
    return true;
}

/**
 * Cuts the selection to paste in the editor. The clipboard keeps its text, since the text of the cut shapes would name
 * deleted ones, but not a picture, which would paste instead of the shapes.
 */
export function cutSelection(): void {
    if (!keepSelectionToPaste())
        return;

    window.desktopApi.clearClipboardPicture();
    deleteSelection();
}

/** Keeps a copy of the selected shapes for pasting. Returns `false` when nothing is selected. */
function keepSelectionToPaste(): boolean {
    const { diagram, selection, filePath } = getState();

    if (selection.nodeIds.length === 0 && selection.lineIds.length === 0)
        return false;

    clipboard = copyFragment(diagram, selection.nodeIds, selection.lineIds);
    clipboardPath = filePath;
    lastPaste = null;
    return true;
}

/** The copied nodes and the file of the document that they come from. */
export function getCopiedNodes(): { nodes: DiagramNode[]; filePath: string | null } {
    return { nodes: clipboard?.nodes ?? [], filePath: clipboardPath };
}

/** Takes the new paths of the pictures of the copied shapes, whose files are now beside the document at `filePath`. */
export function moveCopiedPictures(move: PictureMove, filePath: string): void {
    if (clipboard === null)
        return;

    clipboard = { ...clipboard, nodes: move.moveNodes(clipboard.nodes) };
    clipboardPath = filePath;
}

/**
 * Puts the copied shapes with their top left corner at the pointer, or in the middle of the view while the pointer is
 * off the canvas, selected. Pasting again without moving the pointer or the view steps each copy down and right of the
 * one before.
 */
export function pasteClipboard(): void {
    const bounds = clipboard === null ? null : measureDiagram(clipboard).bounds;

    if (clipboard !== null && bounds !== null)
        insertShapes(clipboard, getPasteOffset(bounds));
}

/** How far pasted shapes move from where they were copied. */
function getPasteOffset(bounds: Rect): Point {
    const pointer = getCanvasPointer();
    const center = getViewportCenter();
    return pointer === null
        ? {
            x: snapToGrid(center.x - bounds.x - bounds.width / 2),
            y: snapToGrid(center.y - bounds.y - bounds.height / 2),
        }
        : { x: snapToGrid(pointer.x) - bounds.x, y: snapToGrid(pointer.y) - bounds.y };
}

/**
 * Adds shapes moved by an offset, selected. When their top left corner, or the given point, is inside a box, they go in
 * the cell there, within its margin, and the cell grows to hold them. Adding shapes at the same offset again steps them
 * down and right of the ones before.
 */
function insertShapes(fragment: DiagramFragment, base: Point, point?: Point): void {
    const { diagram } = getState();
    const bounds = measureDiagram(fragment).bounds!;
    const isRepeated = lastPaste !== null && lastPaste.offset.x === base.x && lastPaste.offset.y === base.y;
    const count = isRepeated ? lastPaste!.count + 1 : 0;
    // A copy that steps aside overlaps the copies before it, which do not take it in.
    const copyIds = isRepeated ? lastPaste!.copyIds : new Set<string>();
    const step = GRID_SIZE * 2 * count;
    const offset = { x: base.x + step, y: base.y + step };

    const corner = { x: bounds.x + offset.x, y: bounds.y + offset.y };
    const target = point ?? corner;
    const container = findTopmostNodeAt(diagram, target, { containersOnly: true, excludedIds: copyIds });
    let parentCell: CellRef | undefined;

    if (container !== null) {
        const cell = container.cells[getCellIndexAt(container, target)];
        const rect = getCellRect(container, cell);
        offset.x += Math.max(0, rect.x + getCellMargin(cell, 'x') - corner.x);
        offset.y += Math.max(0, rect.y + getCellMargin(cell, 'y') - corner.y);
        parentCell = hasGrid(container) ? { row: cell.row, column: cell.column } : undefined;
    }

    const result = insertFragment(diagram, fragment, offset);
    // The copies leave the cells they were copied from for the cell under the corner.
    const placed = updateNodes(
        reparentNodes(result.diagram, result.nodeIds, container?.id ?? null),
        result.nodeIds,
        { parentCell },
    );
    commitDiagram(growParentsOf(placed, result.nodeIds));
    setSelection({ nodeIds: result.nodeIds, lineIds: result.lineIds });

    for (const id of collectWithDescendants(placed, result.nodeIds))
        copyIds.add(id);

    lastPaste = { offset: base, count, copyIds };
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
            await window.desktopApi.showError(getMessages().document.linkTargetMissing);

        return;
    }

    const error = await window.desktopApi.openLink(link, filePath ?? suggestedPath);

    if (error !== null)
        await window.desktopApi.showError(`${getMessages().common.cannotOpenLink}\n${error}`);
}
