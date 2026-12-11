import {
    useEffect,
    useMemo,
    useRef,
    useState,
    type CSSProperties,
    type DragEvent,
    type MouseEvent as ReactMouseEvent,
    type PointerEvent as ReactPointerEvent,
} from 'react';
import { GRID_SIZE, MIN_NODE_SIZE, TITLE_HEIGHT } from '../model/constants';
import {
    addLine,
    buildNodeMap,
    collectWithDescendants,
    createLine,
    findTopmostNodeAt,
    getAncestorIds,
    getRenderOrder,
    getTopLevelIds,
    moveItems,
    reparentNodes,
    updateLine,
    updateNode,
} from '../model/diagram';
import {
    containsPoint,
    containsRect,
    distanceToPolyline,
    getBottom,
    inflateRect,
    rectFromPoints,
    snapPointToGrid,
    snapToGrid,
    unionRects,
} from '../model/geometry';
import { routeLine } from '../model/routing';
import type { Diagram, DiagramNode, LineEnd, NodeType, Point, Rect } from '../model/types';
import { isTypingTarget } from '../dom';
import {
    beginGesture,
    cancelGesture,
    cancelLinkPick,
    clearSelection,
    completeLinkPick,
    createTextAndEdit,
    EMPTY_SELECTION,
    endGesture,
    insertNode,
    openNodeLink,
    setCanvasSize,
    setSelection,
    setTool,
    setViewport,
    startEditing,
    updateGesture,
    useEditorStore,
    zoomAt,
    type EditorState,
    type Selection,
    type Viewport,
} from '../store/editorStore';
import {
    collectSnapTargets,
    CONNECTION_HANDLE_OFFSET,
    getConnectionHandlePoints,
    getDividerX,
    getResizeHandlePoints,
    RESIZE_CURSORS,
    snapAxis,
    SNAP_DISTANCE,
    toScreen,
    type ResizeHandle,
    type SnapTargets,
} from './canvasGeometry';
import { LinesLayer } from './LinesLayer';
import { NodeView } from './NodeView';
import { EMPTY_OVERLAY, Overlay, type OverlayState } from './Overlay';
import { TextEditor } from './TextEditor';

export const NODE_DRAG_TYPE = 'application/x-twin-turbo-node';

const NODE_TYPES: readonly NodeType[] = ['titled-box', 'box', 'text'];
const DRAG_THRESHOLD = 3;
const HANDLE_HIT_DISTANCE = 6;
const LINE_END_HIT_DISTANCE = 7;
const CONNECTION_HIT_DISTANCE = 8;
const LINE_HIT_DISTANCE = 5;
const DIVIDER_HIT_DISTANCE = 4;
const MIN_LINE_LENGTH = 6;

type Gesture =
    | { kind: 'pan'; startClient: Point; startViewport: Viewport }
    | {
        kind: 'move';
        startClient: Point;
        startWorld: Point;
        baseDiagram: Diagram;
        nodeIds: string[];
        lineIds: string[];
        movingIds: Set<string>;
        baseBounds: Rect | null;
        snapTargets: SnapTargets;
        hasMoved: boolean;
        clickedNodeId: string | null;
        clickedLineId: string | null;
        wasSelected: boolean;
        dropTargetId: string | null;
        keepsParents: boolean;
    }
    | {
        kind: 'resize';
        nodeId: string;
        handle: ResizeHandle;
        baseDiagram: Diagram;
        baseNode: DiagramNode;
        snapTargets: SnapTargets;
    }
    | { kind: 'divider'; nodeId: string; baseDiagram: Diagram; baseNode: DiagramNode }
    | { kind: 'marquee'; startWorld: Point; baseSelection: Selection }
    | { kind: 'line-end'; lineId: string; which: 'start' | 'end'; isNew: boolean };

type HandleHit =
    | { kind: 'resize'; node: DiagramNode; handle: ResizeHandle }
    | { kind: 'divider'; node: DiagramNode }
    | { kind: 'line-end'; lineId: string; which: 'start' | 'end' };

export function Canvas() {
    const containerRef = useRef<HTMLDivElement>(null);
    const gestureRef = useRef<Gesture | null>(null);
    const hoveredNodeIdRef = useRef<string | null>(null);
    const isSpaceHeldRef = useRef(false);
    const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
    const [overlay, setOverlay] = useState<OverlayState>(EMPTY_OVERLAY);
    const [isGestureActive, setIsGestureActive] = useState(false);

    const diagram = useEditorStore((state) => state.diagram);
    const viewport = useEditorStore((state) => state.viewport);
    const selection = useEditorStore((state) => state.selection);
    const tool = useEditorStore((state) => state.tool);
    const editingNodeId = useEditorStore((state) => state.editingNodeId);
    const linkPickSourceId = useEditorStore((state) => state.linkPickSourceId);

    const nodeMap = useMemo(() => buildNodeMap(diagram), [diagram]);
    const orderedNodes = useMemo(() => getRenderOrder(diagram), [diagram]);
    const routes = useMemo(
        () => new Map(diagram.lines.map((line) => [line.id, routeLine(line, nodeMap)])),
        [diagram.lines, nodeMap],
    );
    const editingNode = editingNodeId === null ? null : nodeMap.get(editingNodeId) ?? null;
    const hoveredNode = hoveredNodeId === null ? null : nodeMap.get(hoveredNodeId) ?? null;

    // Coordinates

    const toLocal = (clientX: number, clientY: number): Point => {
        const bounds = containerRef.current!.getBoundingClientRect();
        return { x: clientX - bounds.left, y: clientY - bounds.top };
    };

    const toWorld = (clientX: number, clientY: number): Point => {
        const local = toLocal(clientX, clientY);
        const { viewport: current } = useEditorStore.getState();
        return { x: (local.x - current.x) / current.zoom, y: (local.y - current.y) / current.zoom };
    };

    // Hit testing

    const hitTestHandles = (state: EditorState, screen: Point, world: Point): HandleHit | null => {
        const { diagram: current, selection: selected, viewport: view } = state;
        const currentNodeMap = buildNodeMap(current);

        if (selected.nodeIds.length === 1 && selected.lineIds.length === 0) {
            const node = currentNodeMap.get(selected.nodeIds[0]);

            if (node !== undefined && node.type !== 'text') {
                for (const [handle, point] of getResizeHandlePoints(node)) {
                    const handleScreen = toScreen(point, view);

                    if (Math.abs(handleScreen.x - screen.x) <= HANDLE_HIT_DISTANCE
                        && Math.abs(handleScreen.y - screen.y) <= HANDLE_HIT_DISTANCE)
                        return { kind: 'resize', node, handle };
                }

                const dividerX = getDividerX(node);

                if (dividerX !== null
                    && Math.abs(dividerX * view.zoom + view.x - screen.x) <= DIVIDER_HIT_DISTANCE
                    && world.y > node.y + TITLE_HEIGHT
                    && world.y < getBottom(node))
                    return { kind: 'divider', node };
            }
        }

        for (const lineId of selected.lineIds) {
            const line = current.lines.find((candidate) => candidate.id === lineId);

            if (line === undefined)
                continue;

            const points = routeLine(line, currentNodeMap);
            const ends: ['start' | 'end', Point][] = [['start', points[0]], ['end', points[points.length - 1]]];

            for (const [which, point] of ends) {
                const endScreen = toScreen(point, view);

                if (Math.hypot(endScreen.x - screen.x, endScreen.y - screen.y) <= LINE_END_HIT_DISTANCE)
                    return { kind: 'line-end', lineId, which };
            }
        }

        return null;
    };

    const hitTestConnectionHandle = (state: EditorState, screen: Point): DiagramNode | null => {
        const node = hoveredNodeIdRef.current === null
            ? undefined
            : state.diagram.nodes.find((candidate) => candidate.id === hoveredNodeIdRef.current);

        if (node === undefined)
            return null;

        const isHit = getConnectionHandlePoints(node, state.viewport)
            .some((point) => Math.hypot(point.x - screen.x, point.y - screen.y) <= CONNECTION_HIT_DISTANCE);
        return isHit ? node : null;
    };

    const hitTestLine = (state: EditorState, world: Point): string | null => {
        const currentNodeMap = buildNodeMap(state.diagram);
        const threshold = LINE_HIT_DISTANCE / state.viewport.zoom;

        for (let index = state.diagram.lines.length - 1; index >= 0; index--) {
            const line = state.diagram.lines[index];

            if (distanceToPolyline(world, routeLine(line, currentNodeMap)) <= threshold)
                return line.id;
        }

        return null;
    };

    // Gestures

    const startGesture = (event: ReactPointerEvent<HTMLDivElement>, gesture: Gesture): void => {
        gestureRef.current = gesture;
        containerRef.current!.setPointerCapture(event.pointerId);
        setIsGestureActive(true);
    };

    const startNewLine = (
        event: ReactPointerEvent<HTMLDivElement>,
        startNode: DiagramNode | null,
        world: Point,
        hasArrowhead: boolean,
    ): void => {
        const { diagram: current } = useEditorStore.getState();
        const point = startNode === null ? snapPointToGrid(world) : world;
        const line = createLine(
            { nodeId: startNode?.id ?? null, x: point.x, y: point.y },
            { nodeId: null, x: point.x, y: point.y },
            hasArrowhead,
        );

        beginGesture();
        updateGesture(addLine(current, line));
        setSelection(EMPTY_SELECTION);
        startGesture(event, { kind: 'line-end', lineId: line.id, which: 'end', isNew: true });
    };

    const startMove = (
        event: ReactPointerEvent<HTMLDivElement>,
        world: Point,
        nextSelection: Selection,
        clicked: { nodeId: string | null; lineId: string | null; wasSelected: boolean },
    ): void => {
        const { diagram: current } = useEditorStore.getState();
        const nodeIds = getTopLevelIds(current, nextSelection.nodeIds);
        const movingIds = collectWithDescendants(current, nodeIds);
        const movingNodes = current.nodes.filter((node) => nodeIds.includes(node.id));

        setSelection(nextSelection);
        beginGesture();
        startGesture(event, {
            kind: 'move',
            startClient: { x: event.clientX, y: event.clientY },
            startWorld: world,
            baseDiagram: current,
            nodeIds,
            lineIds: nextSelection.lineIds,
            movingIds,
            baseBounds: unionRects(movingNodes),
            snapTargets: collectSnapTargets(current.nodes.filter((node) => !movingIds.has(node.id))),
            hasMoved: false,
            clickedNodeId: clicked.nodeId,
            clickedLineId: clicked.lineId,
            wasSelected: clicked.wasSelected,
            dropTargetId: null,
            keepsParents: false,
        });
    };

    const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
        if ((event.target as HTMLElement).closest('.text-editor'))
            return;

        // Apply any open text field before the canvas takes over.
        const active = document.activeElement;

        if (active instanceof HTMLElement && isTypingTarget(active))
            active.blur();

        const state = useEditorStore.getState();
        const screen = toLocal(event.clientX, event.clientY);
        const world = toWorld(event.clientX, event.clientY);

        if (event.button === 1 || (event.button === 0 && (state.tool === 'hand' || isSpaceHeldRef.current))) {
            event.preventDefault();
            startGesture(event, {
                kind: 'pan',
                startClient: { x: event.clientX, y: event.clientY },
                startViewport: state.viewport,
            });
            return;
        }

        if (event.button !== 0)
            return;

        if (state.linkPickSourceId !== null) {
            const target = findTopmostNodeAt(state.diagram, world);

            if (target === null)
                cancelLinkPick();
            else
                completeLinkPick(target.id);

            return;
        }

        if (state.tool === 'arrow' || state.tool === 'line') {
            startNewLine(event, findTopmostNodeAt(state.diagram, world), world, state.tool === 'arrow');
            return;
        }

        const handleHit = hitTestHandles(state, screen, world);

        if (handleHit?.kind === 'resize') {
            beginGesture();
            startGesture(event, {
                kind: 'resize',
                nodeId: handleHit.node.id,
                handle: handleHit.handle,
                baseDiagram: state.diagram,
                baseNode: handleHit.node,
                snapTargets: collectSnapTargets(state.diagram.nodes.filter((node) => node.id !== handleHit.node.id)),
            });
            return;
        }

        if (handleHit?.kind === 'divider') {
            beginGesture();
            startGesture(event, {
                kind: 'divider',
                nodeId: handleHit.node.id,
                baseDiagram: state.diagram,
                baseNode: handleHit.node,
            });
            return;
        }

        if (handleHit?.kind === 'line-end') {
            beginGesture();
            startGesture(event, { kind: 'line-end', lineId: handleHit.lineId, which: handleHit.which, isNew: false });
            return;
        }

        const connectionNode = hitTestConnectionHandle(state, screen);

        if (connectionNode !== null) {
            startNewLine(event, connectionNode, world, true);
            return;
        }

        const lineId = hitTestLine(state, world);

        if (lineId !== null) {
            const wasSelected = state.selection.lineIds.includes(lineId);
            const nextSelection = event.shiftKey
                ? wasSelected ? state.selection : { ...state.selection, lineIds: [...state.selection.lineIds, lineId] }
                : wasSelected ? state.selection : { nodeIds: [], lineIds: [lineId] };
            startMove(event, world, nextSelection, { nodeId: null, lineId, wasSelected });
            return;
        }

        const node = findTopmostNodeAt(state.diagram, world);

        if (node !== null) {
            const wasSelected = state.selection.nodeIds.includes(node.id);
            const nextSelection = event.shiftKey
                ? wasSelected ? state.selection : { ...state.selection, nodeIds: [...state.selection.nodeIds, node.id] }
                : wasSelected ? state.selection : { nodeIds: [node.id], lineIds: [] };
            startMove(event, world, nextSelection, { nodeId: node.id, lineId: null, wasSelected });
            return;
        }

        if (!event.shiftKey)
            clearSelection();

        startGesture(event, {
            kind: 'marquee',
            startWorld: world,
            baseSelection: event.shiftKey ? state.selection : EMPTY_SELECTION,
        });
    };

    const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
        const gesture = gestureRef.current;
        const state = useEditorStore.getState();
        const world = toWorld(event.clientX, event.clientY);

        if (gesture === null) {
            updateHover(state, toLocal(event.clientX, event.clientY), world);
            return;
        }

        const threshold = SNAP_DISTANCE / state.viewport.zoom;

        switch (gesture.kind) {
            case 'pan': {
                setViewport({
                    ...gesture.startViewport,
                    x: gesture.startViewport.x + event.clientX - gesture.startClient.x,
                    y: gesture.startViewport.y + event.clientY - gesture.startClient.y,
                });
                break;
            }

            case 'move': {
                const distance = Math.hypot(
                    event.clientX - gesture.startClient.x,
                    event.clientY - gesture.startClient.y,
                );

                if (!gesture.hasMoved && distance < DRAG_THRESHOLD)
                    return;

                gesture.hasMoved = true;
                gesture.keepsParents = event.altKey;

                let dx = world.x - gesture.startWorld.x;
                let dy = world.y - gesture.startWorld.y;
                const guideXs: number[] = [];
                const guideYs: number[] = [];

                if (!event.altKey && gesture.baseBounds !== null) {
                    const bounds = gesture.baseBounds;
                    const snapX = snapAxis(
                        [bounds.x + dx, bounds.x + bounds.width / 2 + dx, bounds.x + bounds.width + dx],
                        gesture.snapTargets.xs,
                        threshold,
                    );
                    const snapY = snapAxis(
                        [bounds.y + dy, bounds.y + bounds.height / 2 + dy, bounds.y + bounds.height + dy],
                        gesture.snapTargets.ys,
                        threshold,
                    );
                    dx += snapX.delta;
                    dy += snapY.delta;

                    if (snapX.guide !== null)
                        guideXs.push(snapX.guide);

                    if (snapY.guide !== null)
                        guideYs.push(snapY.guide);
                } else if (!event.altKey) {
                    dx = snapToGrid(dx);
                    dy = snapToGrid(dy);
                }

                const next = moveItems(gesture.baseDiagram, gesture.nodeIds, gesture.lineIds, dx, dy);
                updateGesture(next);

                const dropTarget = gesture.nodeIds.length === 0 || event.altKey
                    ? null
                    : findTopmostNodeAt(next, world, { excludedIds: gesture.movingIds, containersOnly: true });
                gesture.dropTargetId = dropTarget?.id ?? null;

                const currentParentIds = new Set(gesture.nodeIds.map((id) => {
                    return gesture.baseDiagram.nodes.find((node) => node.id === id)?.parentId ?? null;
                }));
                const changesParent = currentParentIds.size !== 1 || !currentParentIds.has(gesture.dropTargetId);
                setOverlay({
                    guideXs,
                    guideYs,
                    marquee: null,
                    highlightId: changesParent ? gesture.dropTargetId : null,
                });
                break;
            }

            case 'resize': {
                const base = gesture.baseNode;
                const snapEdge = (value: number, targets: number[], guides: number[]): number => {
                    if (event.altKey)
                        return value;

                    const snap = snapAxis([value], targets, threshold);

                    if (snap.guide !== null)
                        guides.push(snap.guide);

                    return value + snap.delta;
                };
                const guideXs: number[] = [];
                const guideYs: number[] = [];
                let left = base.x;
                let top = base.y;
                let right = base.x + base.width;
                let bottom = base.y + base.height;

                if (gesture.handle.includes('w'))
                    left = snapEdge(world.x, gesture.snapTargets.xs, guideXs);

                if (gesture.handle.includes('e'))
                    right = snapEdge(world.x, gesture.snapTargets.xs, guideXs);

                if (gesture.handle.includes('n'))
                    top = snapEdge(world.y, gesture.snapTargets.ys, guideYs);

                if (gesture.handle.includes('s'))
                    bottom = snapEdge(world.y, gesture.snapTargets.ys, guideYs);

                const minHeight = base.type === 'titled-box' ? TITLE_HEIGHT : MIN_NODE_SIZE;

                if (right - left < MIN_NODE_SIZE) {
                    if (gesture.handle.includes('w'))
                        left = right - MIN_NODE_SIZE;
                    else
                        right = left + MIN_NODE_SIZE;
                }

                if (bottom - top < minHeight) {
                    if (gesture.handle.includes('n'))
                        top = bottom - minHeight;
                    else
                        bottom = top + minHeight;
                }

                const width = right - left;
                const dividerOffset = base.dividerOffset === null
                    ? null
                    : Math.min(width - GRID_SIZE, Math.max(GRID_SIZE, base.x + base.dividerOffset - left));

                updateGesture(updateNode(gesture.baseDiagram, gesture.nodeId, {
                    x: left,
                    y: top,
                    width,
                    height: bottom - top,
                    dividerOffset,
                }));
                setOverlay({ ...EMPTY_OVERLAY, guideXs, guideYs });
                break;
            }

            case 'divider': {
                const base = gesture.baseNode;
                const x = event.altKey ? world.x : snapToGrid(world.x);
                const dividerOffset = Math.min(base.width - GRID_SIZE, Math.max(GRID_SIZE, x - base.x));
                updateGesture(updateNode(gesture.baseDiagram, gesture.nodeId, { dividerOffset }));
                break;
            }

            case 'marquee': {
                const rect = rectFromPoints(gesture.startWorld, world);
                const currentNodeMap = buildNodeMap(state.diagram);
                const nodeIds = state.diagram.nodes.filter((node) => containsRect(rect, node)).map((node) => node.id);
                const lineIds = state.diagram.lines
                    .filter((line) => routeLine(line, currentNodeMap).every((point) => containsPoint(rect, point)))
                    .map((line) => line.id);

                setSelection({
                    nodeIds: [...new Set([...gesture.baseSelection.nodeIds, ...nodeIds])],
                    lineIds: [...new Set([...gesture.baseSelection.lineIds, ...lineIds])],
                });
                setOverlay({ ...EMPTY_OVERLAY, marquee: rect });
                break;
            }

            case 'line-end': {
                const line = state.diagram.lines.find((candidate) => candidate.id === gesture.lineId);

                if (line === undefined)
                    return;

                const otherEnd = gesture.which === 'end' ? line.start : line.end;
                const excludedIds = otherEnd.nodeId === null
                    ? new Set<string>()
                    : new Set([otherEnd.nodeId, ...getAncestorIds(state.diagram, otherEnd.nodeId)]);
                const target = event.altKey ? null : findTopmostNodeAt(state.diagram, world, { excludedIds });
                let end: LineEnd;

                if (target !== null) {
                    end = { nodeId: target.id, x: world.x, y: world.y };
                } else {
                    let point = event.altKey ? world : snapPointToGrid(world);

                    if (event.shiftKey) {
                        // Keep the line horizontal or vertical.
                        const points = routeLine(line, buildNodeMap(state.diagram));
                        const other = gesture.which === 'end' ? points[0] : points[points.length - 1];
                        point = Math.abs(point.x - other.x) >= Math.abs(point.y - other.y)
                            ? { x: point.x, y: other.y }
                            : { x: other.x, y: point.y };
                    }

                    end = { nodeId: null, x: point.x, y: point.y };
                }

                updateGesture(updateLine(state.diagram, line.id, gesture.which === 'end' ? { end } : { start: end }));
                setOverlay({ ...EMPTY_OVERLAY, highlightId: target?.id ?? null });
                break;
            }
        }
    };

    const finishGesture = (event: ReactPointerEvent<HTMLDivElement>): void => {
        const gesture = gestureRef.current;

        if (gesture === null)
            return;

        gestureRef.current = null;
        setIsGestureActive(false);
        setOverlay(EMPTY_OVERLAY);

        if (containerRef.current?.hasPointerCapture(event.pointerId))
            containerRef.current.releasePointerCapture(event.pointerId);

        const state = useEditorStore.getState();

        switch (gesture.kind) {
            case 'move': {
                if (!gesture.hasMoved) {
                    cancelGesture();
                    handleClick(event, gesture, state);
                    return;
                }

                if (!gesture.keepsParents && gesture.nodeIds.length > 0)
                    updateGesture(reparentNodes(state.diagram, gesture.nodeIds, gesture.dropTargetId));

                endGesture();
                return;
            }

            case 'resize':
            case 'divider': {
                endGesture();
                return;
            }

            case 'line-end': {
                if (!gesture.isNew) {
                    endGesture();
                    return;
                }

                const line = state.diagram.lines.find((candidate) => candidate.id === gesture.lineId);
                const points = line === undefined ? [] : routeLine(line, buildNodeMap(state.diagram));
                const length = points.length < 2
                    ? 0
                    : Math.hypot(points[points.length - 1].x - points[0].x, points[points.length - 1].y - points[0].y);
                const isLoop = line?.start.nodeId !== null && line?.start.nodeId === line?.end.nodeId;

                if (line === undefined || isLoop || (length < MIN_LINE_LENGTH && line.end.nodeId === null)) {
                    cancelGesture();
                    return;
                }

                endGesture();
                setSelection({ nodeIds: [], lineIds: [line.id] });
                setTool('select');
                return;
            }

            case 'pan':
            case 'marquee':
                return;
        }
    };

    const handleClick = (
        event: ReactPointerEvent<HTMLDivElement>,
        gesture: Extract<Gesture, { kind: 'move' }>,
        state: EditorState,
    ): void => {
        const { selection: selected } = state;

        if (gesture.clickedNodeId !== null) {
            const nodeId = gesture.clickedNodeId;

            if (event.ctrlKey || event.metaKey) {
                void openNodeLink(nodeId);
                return;
            }

            if (event.shiftKey && gesture.wasSelected)
                setSelection({ ...selected, nodeIds: selected.nodeIds.filter((id) => id !== nodeId) });
            else if (!event.shiftKey && selected.nodeIds.length + selected.lineIds.length > 1)
                setSelection({ nodeIds: [nodeId], lineIds: [] });

            return;
        }

        if (gesture.clickedLineId !== null) {
            const lineId = gesture.clickedLineId;

            if (event.shiftKey && gesture.wasSelected)
                setSelection({ ...selected, lineIds: selected.lineIds.filter((id) => id !== lineId) });
            else if (!event.shiftKey && selected.nodeIds.length + selected.lineIds.length > 1)
                setSelection({ nodeIds: [], lineIds: [lineId] });
        }
    };

    // Hover and cursor

    const updateHover = (state: EditorState, screen: Point, world: Point): void => {
        const canHover = state.linkPickSourceId !== null || (state.tool === 'select' && state.editingNodeId === null);
        let hovered = canHover ? findTopmostNodeAt(state.diagram, world) : null;
        const previous = hoveredNodeIdRef.current === null
            ? undefined
            : state.diagram.nodes.find((node) => node.id === hoveredNodeIdRef.current);

        // Keep the handles of the last hovered node while the pointer travels to them,
        // even when the handles lie over the node's container.
        const leavesToContainer = hovered === null
            || (previous !== undefined && getAncestorIds(state.diagram, previous.id).has(hovered.id));

        if (leavesToContainer && canHover && previous !== undefined && state.linkPickSourceId === null) {
            const reach = (CONNECTION_HANDLE_OFFSET + CONNECTION_HIT_DISTANCE) / state.viewport.zoom;

            if (containsPoint(inflateRect(previous, reach), world))
                hovered = previous;
        }

        const hoveredId = hovered?.id ?? null;

        if (hoveredId !== hoveredNodeIdRef.current) {
            hoveredNodeIdRef.current = hoveredId;
            setHoveredNodeId(hoveredId);
        }

        containerRef.current!.style.cursor = getCursor(state, screen, world);
    };

    const getCursor = (state: EditorState, screen: Point, world: Point): string => {
        if (state.tool === 'hand' || isSpaceHeldRef.current)
            return 'grab';

        if (state.linkPickSourceId !== null || state.tool === 'arrow' || state.tool === 'line')
            return 'crosshair';

        const handleHit = hitTestHandles(state, screen, world);

        if (handleHit?.kind === 'resize')
            return RESIZE_CURSORS[handleHit.handle];

        if (handleHit?.kind === 'divider')
            return 'col-resize';

        if (handleHit?.kind === 'line-end' || hitTestConnectionHandle(state, screen) !== null)
            return 'crosshair';

        if (hitTestLine(state, world) !== null)
            return 'pointer';

        return findTopmostNodeAt(state.diagram, world) === null ? 'default' : 'move';
    };

    // Other input

    const handleDoubleClick = (event: ReactMouseEvent<HTMLDivElement>): void => {
        if ((event.target as HTMLElement).closest('.text-editor'))
            return;

        const state = useEditorStore.getState();

        if (state.tool !== 'select' || state.linkPickSourceId !== null)
            return;

        const world = toWorld(event.clientX, event.clientY);
        const node = findTopmostNodeAt(state.diagram, world);

        if (node === null) {
            createTextAndEdit(world, null);
            return;
        }

        // Double-clicking the body of a titled box adds text inside it; elsewhere it edits the label.
        if (node.type === 'titled-box' && world.y > node.y + TITLE_HEIGHT)
            createTextAndEdit(world, node.id);
        else
            startEditing(node.id);
    };

    const handleDragOver = (event: DragEvent<HTMLDivElement>): void => {
        if (!event.dataTransfer.types.includes(NODE_DRAG_TYPE))
            return;

        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';

        const world = toWorld(event.clientX, event.clientY);
        const container = findTopmostNodeAt(useEditorStore.getState().diagram, world, { containersOnly: true });
        const highlightId = container?.id ?? null;

        if (highlightId !== overlay.highlightId)
            setOverlay({ ...EMPTY_OVERLAY, highlightId });
    };

    const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
        const type = event.dataTransfer.getData(NODE_DRAG_TYPE) as NodeType;
        setOverlay(EMPTY_OVERLAY);

        if (!NODE_TYPES.includes(type))
            return;

        event.preventDefault();

        const world = toWorld(event.clientX, event.clientY);
        const container = findTopmostNodeAt(useEditorStore.getState().diagram, world, { containersOnly: true });
        insertNode(type, world, container?.id ?? null);
        containerRef.current?.focus();
    };

    useEffect(() => {
        const container = containerRef.current!;

        const handleWheel = (event: WheelEvent): void => {
            event.preventDefault();

            const { viewport: current } = useEditorStore.getState();

            if (event.ctrlKey || event.metaKey) {
                const bounds = container.getBoundingClientRect();
                zoomAt(
                    { x: event.clientX - bounds.left, y: event.clientY - bounds.top },
                    current.zoom * Math.exp(-event.deltaY * 0.002),
                );
                return;
            }

            const isHorizontal = event.shiftKey && event.deltaX === 0;
            setViewport({
                ...current,
                x: current.x - (isHorizontal ? event.deltaY : event.deltaX),
                y: current.y - (isHorizontal ? 0 : event.deltaY),
            });
        };

        const handleKeyDown = (event: KeyboardEvent): void => {
            if (event.code !== 'Space' || isTypingTarget(event.target))
                return;

            event.preventDefault();

            if (!isSpaceHeldRef.current) {
                isSpaceHeldRef.current = true;
                container.style.cursor = 'grab';
            }
        };

        const handleKeyUp = (event: KeyboardEvent): void => {
            if (event.code === 'Space') {
                isSpaceHeldRef.current = false;
                container.style.cursor = 'default';
            }
        };

        const resizeObserver = new ResizeObserver(([entry]) => {
            setCanvasSize(entry.contentRect.width, entry.contentRect.height);
        });

        container.addEventListener('wheel', handleWheel, { passive: false });
        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        resizeObserver.observe(container);

        return () => {
            container.removeEventListener('wheel', handleWheel);
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
            resizeObserver.disconnect();
        };
    }, []);

    return (
        <div
            ref={containerRef}
            className="canvas"
            style={getGridStyle(viewport)}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishGesture}
            onPointerCancel={finishGesture}
            onPointerLeave={() => {
                if (gestureRef.current === null && hoveredNodeIdRef.current !== null) {
                    hoveredNodeIdRef.current = null;
                    setHoveredNodeId(null);
                }
            }}
            onDoubleClick={handleDoubleClick}
            onDragOver={handleDragOver}
            onDragLeave={() => setOverlay(EMPTY_OVERLAY)}
            onDrop={handleDrop}
            onContextMenu={(event) => event.preventDefault()}
        >
            <div
                className="canvas-world"
                style={{ transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})` }}
            >
                {orderedNodes.map((node) => (
                    <NodeView key={node.id} node={node} isEditing={node.id === editingNodeId} />
                ))}
                <LinesLayer lines={diagram.lines} routes={routes} />
            </div>
            <Overlay
                nodeMap={nodeMap}
                routes={routes}
                selection={selection}
                viewport={viewport}
                overlay={overlay}
                hoveredNode={hoveredNode}
                showConnectionHandles={
                    tool === 'select' && !isGestureActive && editingNodeId === null && linkPickSourceId === null
                }
                isPickingLink={linkPickSourceId !== null}
            />
            {editingNode !== null && <TextEditor key={editingNode.id} node={editingNode} viewport={viewport} />}
        </div>
    );
}

function getGridStyle(viewport: Viewport): CSSProperties {
    const minor = GRID_SIZE * viewport.zoom;
    const major = minor * 4;
    const layers = [
        { color: '#e4e7eb', size: major },
        ...(minor >= 8 ? [{ color: '#f1f3f5', size: minor }] : []),
    ];

    return {
        backgroundImage: layers
            .flatMap(({ color }) => [
                `linear-gradient(to right, ${color} 1px, transparent 1px)`,
                `linear-gradient(to bottom, ${color} 1px, transparent 1px)`,
            ])
            .join(', '),
        backgroundSize: layers.flatMap(({ size }) => [`${size}px ${size}px`, `${size}px ${size}px`]).join(', '),
        backgroundPosition: layers
            .flatMap(() => [`${viewport.x}px ${viewport.y}px`, `${viewport.x}px ${viewport.y}px`])
            .join(', '),
    };
}
