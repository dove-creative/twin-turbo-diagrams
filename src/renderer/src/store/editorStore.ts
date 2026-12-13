import { create } from 'zustand';
import { DEFAULT_LINE_LENGTH, DEFAULT_NODE_SIZES, GRID_SIZE, MAX_ZOOM, MIN_ZOOM } from '../model/constants';
import { growContainers, growParentsOf, settleIntoContainers } from '../model/containment';
import {
    addLine,
    addNodes,
    copyFragment,
    createEmptyDiagram,
    createLine,
    createNode,
    findTopmostNodeAt,
    getTopLevelIds,
    insertFragment,
    measureDiagram,
    moveItems,
    removeItems,
    updateLines,
    updateNode,
    updateNodes,
    type DiagramFragment,
} from '../model/diagram';
import { getCenter, snapPointToGrid, snapToGrid } from '../model/geometry';
import { measureTextNode } from '../model/textMeasure';
import type { Diagram, DiagramLine, DiagramNode, NodeType, Point } from '../model/types';

export type Tool = 'select' | 'hand' | 'arrow' | 'line';
export type ToggleStyle = 'bold' | 'underline' | 'dashed';
export type HelpTopic = 'usage' | 'shortcuts';

/** Problem with keeping the editor and its file in step, shown above the canvas. */
export type FileNotice =
    /** Another program changed the file while the editor had unsaved changes. `content` is the file's text. */
    | { kind: 'conflict'; content: string }
    /** Another program left the file in a state that the editor cannot read. */
    | { kind: 'unreadable'; message: string }
    | { kind: 'save-failed'; message: string };

/** Items of the shape panel. Every item but the line creates a node. */
export type PaletteItem = NodeType | 'line';

/** Shape panel items in order. The number keys from 1 add them. */
export const PALETTE_ITEMS: readonly PaletteItem[] = ['box', 'titled-box', 'text', 'line'];

export interface Selection {
    nodeIds: string[];
    lineIds: string[];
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
    /** Text node created for immediate editing. It disappears if the edit ends empty. */
    pendingTextNodeId: string | null;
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
    pendingTextNodeId: null,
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

export function insertNode(type: NodeType, center: Point, parentId: string | null): string {
    const { diagram } = getState();
    const size = type === 'text' ? measureTextNode('텍스트', false) : DEFAULT_NODE_SIZES[type];
    let position = snapPointToGrid({ x: center.x - size.width / 2, y: center.y - size.height / 2 });

    // Keep repeated inserts from landing exactly on top of each other.
    for (let attempt = 0; attempt < 50; attempt++) {
        if (!diagram.nodes.some((node) => node.x === position.x && node.y === position.y))
            break;

        position = { x: position.x + GRID_SIZE * 2, y: position.y + GRID_SIZE * 2 };
    }

    const node: DiagramNode = { ...createNode(type, position, parentId), ...size };
    commitDiagram(settleIntoContainers(addNodes(diagram, [node]), [node.id]));
    setState({ selection: { nodeIds: [node.id], lineIds: [] } });
    return node.id;
}

/** Adds an empty text node and opens its editor. The node and its text become one history step. */
/** Adds a shape panel item centered on a point. A node goes into the topmost container at that point. */
export function insertPaletteItem(item: PaletteItem, center: Point): void {
    if (item === 'line') {
        insertLine(center);
        return;
    }

    const container = findTopmostNodeAt(getState().diagram, center, { containersOnly: true });
    insertNode(item, center, container?.id ?? null);
}

export function createTextAndEdit(point: Point, parentId: string | null): void {
    const { diagram } = getState();
    const size = measureTextNode('', false);
    const position = { x: snapToGrid(point.x), y: snapToGrid(point.y - size.height / 2) };
    const node: DiagramNode = { ...createNode('text', position, parentId), text: '', ...size };

    beginGesture();
    updateGesture(addNodes(diagram, [node]));
    setState({
        selection: { nodeIds: [node.id], lineIds: [] },
        editingNodeId: node.id,
        pendingTextNodeId: node.id,
    });
}

export function startEditing(nodeId: string): void {
    setState({ editingNodeId: nodeId, selection: { nodeIds: [nodeId], lineIds: [] } });
}

export function commitNodeText(nodeId: string, text: string): void {
    const { diagram, pendingTextNodeId } = getState();
    const node = diagram.nodes.find((candidate) => candidate.id === nodeId);
    const isPending = pendingTextNodeId === nodeId;
    setState({ editingNodeId: null, pendingTextNodeId: null });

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

    const patch: Partial<DiagramNode> = node.type === 'text' ? { text, ...measureTextNode(text, node.bold) } : { text };

    // Longer text widens a text node, which its container must still hold.
    const next = growParentsOf(updateNode(diagram, nodeId, patch), [nodeId], diagram);

    if (isPending) {
        updateGesture(next);
        endGesture();
        return;
    }

    if (text !== node.text)
        commitDiagram(next);
}

export function updateNodeProperties(nodeId: string, patch: Partial<DiagramNode>): void {
    commitDiagram(updateNode(getState().diagram, nodeId, patch));
}

export function updateLineProperties(lineIds: string[], patch: Partial<DiagramLine>): void {
    commitDiagram(updateLines(getState().diagram, lineIds, patch));
}

export type FillPatch = Partial<Pick<DiagramNode, 'fill' | 'titleFill'>>;

export function setNodeFill(nodeIds: string[], patch: FillPatch): void {
    commitDiagram(updateNodes(getState().diagram, nodeIds, patch));
}

/** Shows a fill while a color picker is open. The picker's first change starts one history step. */
export function previewNodeFill(nodeIds: string[], patch: FillPatch): void {
    if (getState().gestureBase === null)
        beginGesture();

    updateGesture(updateNodes(getState().diagram, nodeIds, patch));
}

export function setDivider(nodeId: string, isEnabled: boolean): void {
    const node = getState().diagram.nodes.find((candidate) => candidate.id === nodeId);

    if (node === undefined || node.type !== 'titled-box')
        return;

    // A new divider moves aside from the children that it would cut through.
    const dividerOffset = isEnabled ? snapToGrid(node.width / 2) : null;
    commitDiagram(growContainers(updateNode(getState().diagram, nodeId, { dividerOffset }), [nodeId]));
}

export function setStyle(style: ToggleStyle, isEnabled: boolean): void {
    const { diagram, selection } = getState();
    const nodeIds = new Set(selection.nodeIds);
    let next: Diagram = {
        ...diagram,
        nodes: diagram.nodes.map((node) => {
            if (!nodeIds.has(node.id))
                return node;

            const updated: DiagramNode = { ...node };
            updated[style] = isEnabled;
            return node.type === 'text' && style === 'bold'
                ? { ...updated, ...measureTextNode(node.text, isEnabled) }
                : updated;
        }),
    };

    if (style === 'dashed')
        next = updateLines(next, selection.lineIds, { dashed: isEnabled });

    // Bold text is wider, so containers of text nodes may need to grow.
    commitDiagram(growParentsOf(next, selection.nodeIds, diagram));
}

export function toggleStyle(style: ToggleStyle): void {
    const { diagram, selection } = getState();
    const nodeIds = new Set(selection.nodeIds);
    const lineIds = new Set(style === 'dashed' ? selection.lineIds : []);
    const values = [
        ...diagram.nodes.filter((node) => nodeIds.has(node.id)).map((node) => node[style]),
        ...diagram.lines.filter((line) => lineIds.has(line.id)).map((line) => line.dashed),
    ];

    if (values.length > 0)
        setStyle(style, !values.every(Boolean));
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

export function deleteSelection(): void {
    const { diagram, selection } = getState();

    if (selection.nodeIds.length === 0 && selection.lineIds.length === 0)
        return;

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
