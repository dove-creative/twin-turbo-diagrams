import { useMessages } from '../i18n/useMessages';
import {
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type CSSProperties,
    type DragEvent,
    type MouseEvent as ReactMouseEvent,
    type PointerEvent as ReactPointerEvent,
} from 'react';
import { GRID_SIZE } from '../model/constants';
import { isSlantedArrow, reachesNode, reshapeArrow, resizeSlantedArrow, rotateArrow } from '../model/blockArrow';
import { growContainers, growParentsOf, settleDroppedNodes } from '../model/containment';
import {
    addLine,
    buildNodeMap,
    collectWithDescendants,
    copyFragment,
    findTopmostNodeAt,
    getAncestorIds,
    getRenderOrder,
    getTopLevelIds,
    insertFragment,
    moveItems,
    reparentNodes,
    updateLine,
    updateNodes,
} from '../model/diagram';
import {
    containsPoint,
    containsRect,
    distanceToPolyline,
    inflateRect,
    rectFromPoints,
    snapPointToGrid,
    snapToGrid,
    unionRects,
} from '../model/geometry';
import { findCellIndex, getCellIndexAt, getRangeRect, hasGrid } from '../model/grid';
import {
    getDraggedLinesIndex,
    getMovableLines,
    moveGridLine,
    reorderGridLines,
    resizeBox,
    type GridAxis,
    type MovableLines,
} from '../model/gridEditing';
import { findAttachCell, getEndPosition, type CellAnchor } from '../model/lineCells';
import { crossesRect, layOutLabels, withLineLabel } from '../model/lineLabels';
import { getLineResize, resizeLines, type LineEndKey, type LineResize } from '../model/lineResizing';
import { isMark } from '../model/marks';
import { resizeImage } from '../model/pictures';
import { moveSegment, routeLine } from '../model/routing';
import type {
    CellRef,
    Diagram,
    DiagramNode,
    LabelRef,
    LineEnd,
    LineSide,
    Point,
    Rect,
} from '../model/types';
import { isTypingTarget } from '../dom';
import {
    addCellBeside,
    beginGesture,
    cancelGesture,
    cancelLinkPick,
    clearSelection,
    completeLinkPick,
    createNewLine,
    createTextAndEdit,
    EMPTY_SELECTION,
    endGesture,
    findPictureCell,
    getSelectedCells,
    insertPaletteItem,
    isEditingText,
    joinSelectionSteps,
    openNodeLink,
    PALETTE_ITEMS,
    selectCells,
    selectMovedCells,
    setCanvasPointer,
    setCanvasSize,
    setSelection,
    setTool,
    setViewport,
    startEditing,
    startEditingLabel,
    updateGesture,
    useEditorStore,
    zoomAt,
    type CellSelection,
    type EditorState,
    type PaletteItem,
    type Selection,
    type Viewport,
} from '../store/editorStore';
import { releaseGridLines, slideGridLines, useGridSlide, type GridPlacement } from '../store/gridSlide';
import { countPictures, dropPictures } from '../store/pictureActions';
import { getPictureSize } from '../store/pictureFiles';
import { ContextMenu } from '../ui/ContextMenu';
import {
    CONNECTION_HANDLE_OFFSET,
    getAnchorHits,
    getAnchorPoint,
    getAnchorPoints,
    getArrowHandles,
    getConnectionHandlePoints,
    getGridEditNode,
    getGridLineSegments,
    getResizeCursor,
    getResizeHandles,
    getSegmentHandlePoints,
    getShapedLine,
    hasResizeHandles,
    isSameAnchor,
    resizesWithOthers,
    toScreen,
    type AnchorRef,
    type ResizeHandle,
} from './canvasGeometry';
import { getSlidNodes, getSlidRoutes } from './gridSlideView';
import { LabelEditor } from './LabelEditor';
import { LinesLayer } from './LinesLayer';
import { NodeView } from './NodeView';
import { EMPTY_OVERLAY, Overlay, type OverlayState } from './Overlay';
import { TextEditor } from './TextEditor';

export const NODE_DRAG_TYPE = 'application/x-twin-turbo-node';
/** Set alongside the item type when a line is dragged, because the type cannot be read until the drop. */
export const LINE_DRAG_TYPE = 'application/x-twin-turbo-line';

const DRAG_THRESHOLD = 3;
/** Distance that tells which way a drag goes, when cells can move either with their rows or with their columns. */
const DRAG_AXIS_THRESHOLD = 6;
const HANDLE_HIT_DISTANCE = 6;
const LINE_END_HIT_DISTANCE = 7;
const ARROW_HANDLE_HIT_DISTANCE = 7;
const SEGMENT_HIT_DISTANCE = 7;
const CONNECTION_HIT_DISTANCE = 8;
/** Screen distance within which pressing an anchor starts a fixed line. It is smaller, so a small box still moves. */
const ANCHOR_START_DISTANCE = 6;
const LINE_HIT_DISTANCE = 5;
/** Screen distance within which a dragged label goes back to the place that it finds by itself. */
const LABEL_SNAP_DISTANCE = 5;
const GRID_LINE_HIT_DISTANCE = 4;
const MIN_LINE_LENGTH = 6;
/** Smallest screen distance from one end of a line at which its other end takes the same side of the same cell. */
const MIN_LOOP_DISTANCE = 16;

/** Where an item is before a move: the container that it belongs to, and every box around it. */
interface Origin {
    parentId: string | null;
    containerIds: Set<string>;
}

/** Where a moved node goes if it is dropped now. */
interface Drop {
    parentId: string | null;
    /** Whether the node goes into a cell anew, instead of moving within the container that it stays in. */
    isSettling: boolean;
}

/**
 * Drops moved nodes on the target. Nodes outside the target enter it only when the held item enters it from outside
 * too, so nodes on both sides of a box's border stay on their sides while the held item stays on its own.
 *
 * Without Ctrl, a contained node stays in its container unless it is dropped on a container inside that container.
 * Ctrl frees contained nodes, so that they can leave their containers or move to another cell.
 */
function getDrops(
    diagram: Diagram,
    origins: Origin[],
    held: Origin,
    targetId: string | null,
    isDetaching: boolean,
): Drop[] {
    const targetAncestorIds = targetId === null ? new Set<string>() : getAncestorIds(diagram, targetId);
    const isInsideTarget = ({ containerIds }: Origin): boolean => targetId === null || containerIds.has(targetId);
    const canEnterTarget = ({ parentId }: Origin): boolean => {
        return isDetaching || parentId === null || targetAncestorIds.has(parentId);
    };
    const isHeldEntering = !isInsideTarget(held) && canEnterTarget(held);

    return origins.map((origin) => {
        const isSettling = isInsideTarget(origin) ? isDetaching : isHeldEntering && canEnterTarget(origin);
        return { parentId: isSettling ? targetId : origin.parentId, isSettling };
    });
}

/** Items that a move drags, the diagram before the move, and where each moved node is in it. */
interface MoveSource {
    diagram: Diagram;
    nodeIds: string[];
    lineIds: string[];
    movingIds: Set<string>;
    origins: Origin[];
}

function createMoveSource(diagram: Diagram, nodeIds: string[], lineIds: string[]): MoveSource {
    const nodeMap = buildNodeMap(diagram);
    return {
        diagram,
        nodeIds,
        lineIds,
        movingIds: collectWithDescendants(diagram, nodeIds),
        origins: nodeIds.map((id) => ({
            parentId: nodeMap.get(id)?.parentId ?? null,
            containerIds: getAncestorIds(diagram, id),
        })),
    };
}

/**
 * Origin of the item that the pointer holds: the moved node that is or contains the clicked node. A line belongs to
 * no container, so the boxes under the pointer count as the boxes around it.
 */
function getHeldOrigin(source: MoveSource, clickedNodeId: string | null, point: Point): Origin {
    if (clickedNodeId !== null) {
        const clickedIds = getAncestorIds(source.diagram, clickedNodeId).add(clickedNodeId);
        return source.origins[source.nodeIds.findIndex((id) => clickedIds.has(id))];
    }

    const container = findTopmostNodeAt(source.diagram, point, {
        excludedIds: source.movingIds,
        containersOnly: true,
    });
    return {
        parentId: null,
        containerIds: container === null
            ? new Set()
            : getAncestorIds(source.diagram, container.id).add(container.id),
    };
}

/** A copy of the moved items on top of them, as Ctrl+D makes, which an Alt drag moves instead of the items. */
function createCopySource(source: MoveSource): MoveSource {
    const fragment = copyFragment(source.diagram, source.nodeIds, source.lineIds);
    const result = insertFragment(source.diagram, fragment, { x: 0, y: 0 });
    return createMoveSource(result.diagram, result.nodeIds, result.lineIds);
}

/** What a press that may become a drag was on, for when it turns out to be a click. */
interface Press {
    startWorld: Point;
    clickedNodeId: string | null;
    clickedLineId: string | null;
    wasSelected: boolean;
}

type Gesture =
    | { kind: 'pan'; startClient: Point; startViewport: Viewport }
    | Press & {
        kind: 'move';
        startClient: Point;
        original: MoveSource;
        /** Copy that Alt moves, made when Alt is first held during the drag. */
        copy: MoveSource | null;
        isCopying: boolean;
        selection: Selection;
        baseBounds: Rect | null;
        hasMoved: boolean;
        /** Origin of the item that the pointer holds, which decides whether nodes enter the target. */
        held: Origin;
        /** Where each moved node goes, which is empty until the first move. */
        drops: Drop[];
    }
    /** `boxIds` are all the selected boxes and figures, which change size with the dragged one. */
    | { kind: 'resize'; nodeId: string; boxIds: string[]; handle: ResizeHandle; baseDiagram: Diagram }
    /** The handle that shapes an arrow, or the one that turns it. */
    | {
        kind: 'arrow-shape' | 'arrow-turn';
        node: DiagramNode;
        baseDiagram: Diagram;
        startWorld: Point;
        startClient: Point;
        hasMoved: boolean;
    }
    | { kind: 'grid-line'; nodeId: string; axis: GridAxis; index: number; baseDiagram: Diagram }
    /**
     * `cells` is the selected block of cells whose rows or columns move, before the move. `choices` are the rows and
     * the columns that can move, and `lines` those that do, once the drag shows which way it goes.
     */
    | Press & {
        kind: 'grid-order';
        startClient: Point;
        node: DiagramNode;
        choices: MovableLines[];
        lines: MovableLines | null;
        cells: CellSelection;
        baseDiagram: Diagram;
        /** The box as it shows now. */
        shown: GridPlacement | null;
    }
    | { kind: 'marquee'; startWorld: Point; baseSelection: Selection }
    | {
        kind: 'line-end';
        lineId: string;
        which: LineEndKey;
        isNew: boolean;
        startClient: Point;
        hasMoved: boolean;
    }
    /** An end dragged with several lines selected, which changes the length of all of them. */
    | { kind: 'line-length'; resize: LineResize; baseDiagram: Diagram; startClient: Point; hasMoved: boolean }
    | { kind: 'segment'; lineId: string; index: number; baseRoute: Point[]; startClient: Point; hasMoved: boolean }
    | { kind: 'label'; label: LabelRef; baseOffset: Point; startClient: Point; startWorld: Point; hasMoved: boolean };

/** Cell that a line end attaches to, and the place on a side where it stays, or no side for an automatic one. */
interface Attachment {
    node: DiagramNode;
    cell: CellRef;
    side: LineSide | null;
    /** Place along the side, as `LineEnd.position`. */
    position?: number;
}

/** The anchor nearest a screen point within a distance. Anchors of stacked rows can lie close together. */
function findNearestAnchor(anchors: CellAnchor[], screen: Point, distance: number): CellAnchor | null {
    let nearest: CellAnchor | null = null;
    let nearestDistance = distance;

    for (const anchor of anchors) {
        const current = Math.hypot(anchor.point.x - screen.x, anchor.point.y - screen.y);

        if (current <= nearestDistance) {
            nearest = anchor;
            nearestDistance = current;
        }
    }

    return nearest;
}

/** A line end attached as the pointer found it, at a canvas point. */
function toLineEnd({ node, cell, side, position }: Attachment, point: Point): LineEnd {
    return {
        nodeId: node.id,
        x: point.x,
        y: point.y,
        cell,
        ...(side === null ? {} : { side }),
        ...(position === undefined ? {} : { position }),
    };
}

/** Cell whose menu is open, and where the pointer opened it in the window. */
interface CellMenu {
    nodeId: string;
    cell: CellRef;
    point: Point;
}

/** Sides of a cell that its context menu adds a cell beside, in the order that the menu lists them. */
const CELL_MENU_SIDES: readonly LineSide[] = ['top', 'bottom', 'left', 'right'];

type HandleHit =
    | { kind: 'resize'; node: DiagramNode; handle: ResizeHandle }
    | { kind: 'arrow-shape' | 'arrow-turn'; node: DiagramNode }
    | { kind: 'grid-line'; node: DiagramNode; axis: GridAxis; index: number }
    | { kind: 'line-end'; lineId: string; which: LineEndKey }
    | { kind: 'segment'; lineId: string; index: number; route: Point[] };

/** The diagram with a changed arrow, whose containers grow to hold it. */
function replaceArrow(diagram: Diagram, arrow: DiagramNode): Diagram {
    const nodes = diagram.nodes.map((node) => (node.id === arrow.id ? arrow : node));
    return growParentsOf({ ...diagram, nodes }, [arrow.id], diagram);
}

function isVerticalSegment(route: Point[], index: number): boolean {
    return Math.abs(route[index].x - route[index + 1].x) < 0.001;
}

export function Canvas() {
    const messages = useMessages();
    const containerRef = useRef<HTMLDivElement>(null);
    const gestureRef = useRef<Gesture | null>(null);
    const hoveredNodeIdRef = useRef<string | null>(null);
    const isSpaceHeldRef = useRef(false);
    /** Left edge of the canvas on screen when the shape panel was last opened or closed. */
    const canvasLeftRef = useRef<number | null>(null);
    const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
    const [hoveredAnchor, setHoveredAnchor] = useState<AnchorRef | null>(null);
    const [overlay, setOverlay] = useState<OverlayState>(EMPTY_OVERLAY);
    const [isGestureActive, setIsGestureActive] = useState(false);
    const [cellMenu, setCellMenu] = useState<CellMenu | null>(null);

    const diagram = useEditorStore((state) => state.diagram);
    const viewport = useEditorStore((state) => state.viewport);
    const isGridVisible = useEditorStore((state) => state.isGridVisible);
    const selection = useEditorStore((state) => state.selection);
    const tool = useEditorStore((state) => state.tool);
    const editingNodeId = useEditorStore((state) => state.editingNodeId);
    const editingCell = useEditorStore((state) => state.editingCell);
    const editingLabel = useEditorStore((state) => state.editingLabel);
    const linkPickSourceId = useEditorStore((state) => state.linkPickSourceId);
    const isShapePanelOpen = useEditorStore((state) => state.isShapePanelOpen);

    const nodeMap = useMemo(() => buildNodeMap(diagram), [diagram]);
    const orderedNodes = useMemo(() => getRenderOrder(diagram), [diagram]);
    const settledRoutes = useMemo(
        () => new Map(diagram.lines.map((line) => [line.id, routeLine(line, nodeMap)])),
        [diagram.lines, nodeMap],
    );
    const lastSlide = useGridSlide((state) => state.slide);
    const slide = lastSlide !== null && nodeMap.get(lastSlide.node.id) === lastSlide.node ? lastSlide : null;
    const slidNodes = useMemo(() => slide === null ? null : getSlidNodes(diagram, slide), [diagram, slide]);
    const routes = useMemo(
        () => slide === null || slidNodes === null
            ? settledRoutes
            : getSlidRoutes(diagram.lines, settledRoutes, nodeMap, slide, slidNodes),
        [diagram.lines, settledRoutes, nodeMap, slide, slidNodes],
    );
    const editingNode = editingNodeId === null ? null : nodeMap.get(editingNodeId) ?? null;
    const editingLine = editingLabel === null
        ? undefined
        : diagram.lines.find((line) => line.id === editingLabel.lineId);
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

        // The ends of selected lines come first. They can lie on a handle of a box selected with them, and the box has
        // other handles to drag.
        for (const lineId of selected.lineIds) {
            const line = current.lines.find((candidate) => candidate.id === lineId);

            if (line === undefined)
                continue;

            const points = routeLine(line, currentNodeMap);
            const ends: [LineEndKey, Point][] = [['start', points[0]], ['end', points[points.length - 1]]];

            for (const [which, point] of ends) {
                const endScreen = toScreen(point, view);

                if (Math.hypot(endScreen.x - screen.x, endScreen.y - screen.y) <= LINE_END_HIT_DISTANCE)
                    return { kind: 'line-end', lineId, which };
            }
        }

        // The handles of an arrow lie close to its resize handles, which leave more room to drag.
        const arrow = selected.nodeIds.length === 1 ? currentNodeMap.get(selected.nodeIds[0]) : undefined;
        const arrowHandles = arrow === undefined ? null : getArrowHandles(arrow, selected, view);

        if (arrow !== undefined && arrowHandles !== null) {
            const isNear = (point: Point): boolean => {
                return Math.hypot(point.x - screen.x, point.y - screen.y) <= ARROW_HANDLE_HIT_DISTANCE;
            };

            if (isNear(arrowHandles.shape))
                return { kind: 'arrow-shape', node: arrow };

            if (isNear(arrowHandles.turn))
                return { kind: 'arrow-turn', node: arrow };
        }

        // Handles of selected boxes can lie close together, so the nearest one counts.
        let resizeHit: HandleHit | null = null;
        let nearestDistance = Infinity;

        for (const nodeId of selected.nodeIds) {
            const box = currentNodeMap.get(nodeId);

            for (const [handle, point] of box === undefined ? [] : getResizeHandles(box, selected, view)) {
                const handleScreen = toScreen(point, view);
                const dx = Math.abs(handleScreen.x - screen.x);
                const dy = Math.abs(handleScreen.y - screen.y);

                if (Math.max(dx, dy) <= HANDLE_HIT_DISTANCE && Math.hypot(dx, dy) < nearestDistance) {
                    resizeHit = { kind: 'resize', node: box!, handle };
                    nearestDistance = Math.hypot(dx, dy);
                }
            }
        }

        if (resizeHit !== null)
            return resizeHit;

        const node = getGridEditNode(currentNodeMap, selected);

        if (node !== null) {
            const threshold = GRID_LINE_HIT_DISTANCE / view.zoom;
            const segment = getGridLineSegments(node)
                .find(({ from, to }) => distanceToPolyline(world, [from, to]) <= threshold);

            if (segment !== undefined)
                return { kind: 'grid-line', node, axis: segment.axis, index: segment.index };
        }

        const shapedLine = getShapedLine(current.lines, selected);

        if (shapedLine !== null) {
            const route = routeLine(shapedLine, currentNodeMap);
            const hit = getSegmentHandlePoints(route, view)
                .find(([, point]) => Math.hypot(point.x - screen.x, point.y - screen.y) <= SEGMENT_HIT_DISTANCE);

            if (hit !== undefined)
                return { kind: 'segment', lineId: shapedLine.id, index: hit[0], route };
        }

        return null;
    };

    const hitTestConnectionHandle = (state: EditorState, screen: Point): Attachment | null => {
        const node = hoveredNodeIdRef.current === null
            ? undefined
            : state.diagram.nodes.find((candidate) => candidate.id === hoveredNodeIdRef.current);

        if (node === undefined)
            return null;

        const handles = getConnectionHandlePoints(node, state.viewport);
        const handle = findNearestAnchor(handles, screen, CONNECTION_HIT_DISTANCE);
        const anchor = handle ?? hitTestAnchor(state, node, screen);
        return anchor === null ? null : { node, cell: anchor.cell, side: anchor.side };
    };

    /** Anchor on the outline of a node, like a draw.io connection point. A mark is too small to move beside them. */
    const hitTestAnchor = (state: EditorState, node: DiagramNode, screen: Point): AnchorRef | null => {
        if (isMark(node) || hasResizeHandles(node, state.selection, state.viewport))
            return null;

        const hit = findNearestAnchor(getAnchorPoints(node, state.viewport), screen, ANCHOR_START_DISTANCE);
        return hit === null ? null : { cell: hit.cell, side: hit.side };
    };

    /**
     * A point near a side fixes the end on that side of its cell, at the nearest step of the grid or at the middle.
     * Elsewhere on a node, the end attaches to the outer cell under the point, or the nearest one, and the route picks
     * the side.
     *
     * `otherEnd` is the other end of the line. The node that it attaches to takes this end only on a side and away from
     * that end, so that a line dragged over its own node, or let go on it, does not loop by accident. The containers of
     * that node take no end.
     */
    const hitTestAttachment = (
        state: EditorState,
        screen: Point,
        world: Point,
        otherEnd: LineEnd | null = null,
    ): Attachment | null => {
        const otherId = otherEnd?.nodeId ?? null;
        const excludedIds = otherId === null ? new Set<string>() : getAncestorIds(state.diagram, otherId).add(otherId);
        const isAtOtherEnd = (node: DiagramNode, anchor: AnchorRef): boolean => {
            if (node.id !== otherId || otherEnd?.cell === undefined || otherEnd.side === undefined)
                return false;

            const other = { cell: otherEnd.cell, side: otherEnd.side, position: getEndPosition(node, otherEnd) };
            const point = toScreen(getAnchorPoint(node, other), state.viewport);
            const isNear = Math.hypot(point.x - screen.x, point.y - screen.y) < MIN_LOOP_DISTANCE;
            return isSameAnchor(isNear ? { ...anchor, position: other.position } : anchor, other);
        };
        const topmost = findTopmostNodeAt(state.diagram, world, { excludedIds });
        let nearest: Attachment | null = null;
        let nearestDistance = Infinity;

        // Later nodes are drawn above earlier ones, so they win a tie. Of two boxes that touch, the one under the
        // pointer wins.
        const nodes = getRenderOrder(state.diagram).filter((node) => node !== topmost);

        for (const node of topmost === null ? nodes : [...nodes, topmost]) {
            if (excludedIds.has(node.id) && node.id !== otherId)
                continue;

            for (const { anchor, distance } of getAnchorHits(node, screen, state.viewport)) {
                if (distance <= nearestDistance && !isAtOtherEnd(node, anchor)) {
                    nearest = { node, ...anchor };
                    nearestDistance = distance;
                }
            }
        }

        if (nearest !== null || topmost === null)
            return nearest;

        const { row, column } = topmost.cells[findAttachCell(topmost, world)];
        return { node: topmost, cell: { row, column }, side: null };
    };

    /** Rows and columns of the selected cells under a point that can move in their box, unless a child lies there. */
    const hitTestMovableLines = (
        state: EditorState,
        world: Point,
    ): { node: DiagramNode; choices: MovableLines[] } | null => {
        const target = getSelectedCells(state.diagram, state.selection);

        if (target === null || !containsPoint(getRangeRect(target.node, target.range), world)
            || findTopmostNodeAt(state.diagram, world)?.id !== target.node.id)
            return null;

        const choices = (['row', 'column'] as const)
            .map((axis) => getMovableLines(target.node, target.range, axis))
            .filter((lines) => lines !== null);
        return choices.length === 0 ? null : { node: target.node, choices };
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

    const hitTestLabel = (state: EditorState, world: Point): LabelRef | null => {
        const currentNodeMap = buildNodeMap(state.diagram);

        for (let index = state.diagram.lines.length - 1; index >= 0; index--) {
            const line = state.diagram.lines[index];

            if (line.labels === undefined)
                continue;

            const label = layOutLabels(line, routeLine(line, currentNodeMap))
                .find(({ rect }) => containsPoint(rect, world));

            if (label !== undefined)
                return { lineId: line.id, place: label.place };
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
        start: Attachment | null,
        world: Point,
        kind: 'arrow' | 'line',
    ): void => {
        const { diagram: current } = useEditorStore.getState();
        const point = start === null ? snapPointToGrid(world) : world;
        const line = createNewLine(
            start === null ? { nodeId: null, x: point.x, y: point.y } : toLineEnd(start, point),
            { nodeId: null, x: point.x, y: point.y },
            kind,
        );

        beginGesture();
        updateGesture(addLine(current, line));
        setSelection(EMPTY_SELECTION);
        startGesture(event, {
            kind: 'line-end',
            lineId: line.id,
            which: 'end',
            isNew: true,
            startClient: { x: event.clientX, y: event.clientY },
            hasMoved: false,
        });
    };

    const startMove = (
        event: ReactPointerEvent<HTMLDivElement>,
        world: Point,
        nextSelection: Selection,
        clicked: { nodeId: string | null; lineId: string | null; wasSelected: boolean },
    ): void => {
        const { diagram: current } = useEditorStore.getState();
        const nodeIds = getTopLevelIds(current, nextSelection.nodeIds);
        const original = createMoveSource(current, nodeIds, nextSelection.lineIds);
        const movingNodes = current.nodes.filter((node) => nodeIds.includes(node.id));

        setSelection(nextSelection);
        beginGesture();
        startGesture(event, {
            kind: 'move',
            startClient: { x: event.clientX, y: event.clientY },
            startWorld: world,
            original,
            copy: null,
            isCopying: false,
            selection: nextSelection,
            baseBounds: unionRects(movingNodes),
            hasMoved: false,
            clickedNodeId: clicked.nodeId,
            clickedLineId: clicked.lineId,
            wasSelected: clicked.wasSelected,
            held: getHeldOrigin(original, clicked.nodeId, world),
            drops: [],
        });
    };

    const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
        if ((event.target as HTMLElement).closest('.text-editor'))
            return;

        // Apply any open text field before the canvas takes over.
        const active = document.activeElement;

        if (active instanceof HTMLElement && isTypingTarget(active))
            active.blur();

        // Text selected in a panel would stay selected, and Ctrl+C would copy it instead of the path of the file.
        window.getSelection()?.removeAllRanges();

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
            const kind = state.tool === 'arrow' ? 'arrow' : 'line';
            startNewLine(event, hitTestAttachment(state, screen, world), world, kind);
            return;
        }

        const handleHit = hitTestHandles(state, screen, world);

        if (handleHit?.kind === 'resize') {
            beginGesture();
            startGesture(event, {
                kind: 'resize',
                nodeId: handleHit.node.id,
                boxIds: state.diagram.nodes
                    .filter((node) => resizesWithOthers(node) && state.selection.nodeIds.includes(node.id))
                    .map((node) => node.id),
                handle: handleHit.handle,
                baseDiagram: state.diagram,
            });
            return;
        }

        if (handleHit?.kind === 'arrow-shape' || handleHit?.kind === 'arrow-turn') {
            beginGesture();
            startGesture(event, {
                kind: handleHit.kind,
                node: handleHit.node,
                baseDiagram: state.diagram,
                startWorld: world,
                startClient: { x: event.clientX, y: event.clientY },
                hasMoved: false,
            });
            return;
        }

        if (handleHit?.kind === 'grid-line') {
            beginGesture();
            startGesture(event, {
                kind: 'grid-line',
                nodeId: handleHit.node.id,
                axis: handleHit.axis,
                index: handleHit.index,
                baseDiagram: state.diagram,
            });
            return;
        }

        if (handleHit?.kind === 'line-end') {
            const { lineId, which } = handleHit;
            const resize = getLineResize(state.diagram, state.selection.lineIds, lineId, which);
            beginGesture();

            if (resize !== null) {
                startGesture(event, {
                    kind: 'line-length',
                    resize,
                    baseDiagram: state.diagram,
                    startClient: { x: event.clientX, y: event.clientY },
                    hasMoved: false,
                });
                return;
            }

            startGesture(event, {
                kind: 'line-end',
                lineId,
                which,
                isNew: false,
                startClient: { x: event.clientX, y: event.clientY },
                hasMoved: false,
            });
            return;
        }

        if (handleHit?.kind === 'segment') {
            beginGesture();
            startGesture(event, {
                kind: 'segment',
                lineId: handleHit.lineId,
                index: handleHit.index,
                baseRoute: handleHit.route,
                startClient: { x: event.clientX, y: event.clientY },
                hasMoved: false,
            });
            return;
        }

        const connection = hitTestConnectionHandle(state, screen);

        if (connection !== null) {
            startNewLine(event, connection, world, 'arrow');
            return;
        }

        const label = hitTestLabel(state, world);
        const isInGroup = label !== null && state.selection.lineIds.includes(label.lineId)
            && state.selection.nodeIds.length + state.selection.lineIds.length > 1;

        // A label moves alone, unless its line is selected with other items, which it then moves along with.
        if (label !== null && !event.shiftKey && !isInGroup) {
            const line = state.diagram.lines.find((candidate) => candidate.id === label.lineId)!;
            setSelection({ nodeIds: [], lineIds: [label.lineId] });
            beginGesture();
            startGesture(event, {
                kind: 'label',
                label,
                baseOffset: line.labels?.[label.place]?.offset ?? { x: 0, y: 0 },
                startClient: { x: event.clientX, y: event.clientY },
                startWorld: world,
                hasMoved: false,
            });
            return;
        }

        const lineId = label?.lineId ?? hitTestLine(state, world);

        if (lineId !== null) {
            const wasSelected = state.selection.lineIds.includes(lineId);
            const nextSelection = event.shiftKey
                ? wasSelected ? state.selection : { ...state.selection, lineIds: [...state.selection.lineIds, lineId] }
                : wasSelected ? state.selection : { nodeIds: [], lineIds: [lineId] };
            startMove(event, world, nextSelection, { nodeId: null, lineId, wasSelected });
            return;
        }

        const movable = event.shiftKey || event.altKey || event.ctrlKey || event.metaKey
            ? null
            : hitTestMovableLines(state, world);

        // Selected cells move their rows or columns within the box. With a modifier key, or by another cell, the box
        // moves.
        if (movable !== null) {
            beginGesture();
            startGesture(event, {
                kind: 'grid-order',
                startClient: { x: event.clientX, y: event.clientY },
                startWorld: world,
                clickedNodeId: movable.node.id,
                clickedLineId: null,
                wasSelected: true,
                node: movable.node,
                choices: movable.choices,
                lines: null,
                cells: state.selection.cells!,
                baseDiagram: state.diagram,
                shown: null,
            });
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
        setCanvasPointer(toLocal(event.clientX, event.clientY));

        if (gesture === null) {
            updateHover(state, toLocal(event.clientX, event.clientY), world);
            return;
        }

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

                // Alt moves a copy and leaves the items in place. Letting go of Alt moves the items again.
                const isCopying = event.altKey;

                if (isCopying && gesture.copy === null)
                    gesture.copy = createCopySource(gesture.original);

                if (isCopying !== gesture.isCopying) {
                    gesture.isCopying = isCopying;
                    containerRef.current!.style.cursor = isCopying ? 'copy' : 'move';
                    setSelection(isCopying
                        ? { nodeIds: gesture.copy!.nodeIds, lineIds: gesture.copy!.lineIds }
                        : gesture.selection);
                }

                const source = isCopying ? gesture.copy! : gesture.original;

                let dx = world.x - gesture.startWorld.x;
                let dy = world.y - gesture.startWorld.y;
                // Shift keeps the move horizontal or vertical, along the axis that the pointer went farther on.
                let lockedAxis: 'x' | 'y' | null = null;
                let target = world;

                if (event.shiftKey) {
                    lockedAxis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
                    target = lockedAxis === 'x'
                        ? { x: world.x, y: gesture.startWorld.y }
                        : { x: gesture.startWorld.x, y: world.y };
                }

                // The top left corner of the moved nodes snaps to the grid.
                if (gesture.baseBounds !== null) {
                    const bounds = gesture.baseBounds;
                    dx = snapToGrid(bounds.x + dx) - bounds.x;
                    dy = snapToGrid(bounds.y + dy) - bounds.y;
                } else {
                    dx = snapToGrid(dx);
                    dy = snapToGrid(dy);
                }

                if (lockedAxis === 'x')
                    dy = 0;
                else if (lockedAxis === 'y')
                    dx = 0;

                let next = moveItems(source.diagram, source.nodeIds, source.lineIds, dx, dy);

                // A copy is never dropped into the items it was copied from.
                const excludedIds = isCopying
                    ? new Set([...gesture.original.movingIds, ...source.movingIds])
                    : source.movingIds;
                const dropTarget = source.nodeIds.length === 0
                    ? null
                    : findTopmostNodeAt(next, target, { excludedIds, containersOnly: true });
                const drops = getDrops(
                    source.diagram,
                    source.origins,
                    gesture.held,
                    dropTarget?.id ?? null,
                    event.ctrlKey || event.metaKey,
                );
                gesture.drops = drops;

                // A node that stays in its container pushes the container's edges and divider out as it moves.
                const keptParentIds = drops.filter((drop) => !drop.isSettling).map((drop) => drop.parentId);
                next = growContainers(next, keptParentIds, source.diagram);
                const isLeaving = (index: number): boolean => drops[index].parentId !== source.origins[index].parentId;
                const settlingParentIds = drops.filter((drop, index) => drop.isSettling && !isLeaving(index))
                    .flatMap(({ parentId }) => parentId ?? []);
                updateGesture(next, {
                    leavingIds: new Set(source.nodeIds.filter((_, index) => isLeaving(index))),
                    heldIds: new Set(settlingParentIds),
                });

                const changesParent = drops.some((drop, index) => drop.parentId !== source.origins[index].parentId);
                setOverlay({ ...EMPTY_OVERLAY, highlightId: changesParent ? dropTarget?.id ?? null : null });
                break;
            }

            case 'resize': {
                // The dragged edge snaps to the grid. Alt moves the opposite edge the other way as well, and Shift
                // scales every column and row with the box instead of changing only those at the moved edges. The other
                // selected boxes change by the same amount.
                const { baseDiagram, nodeId, boxIds, handle } = gesture;
                const mode = { symmetric: event.altKey, proportional: event.shiftKey };
                const point = snapPointToGrid(world);
                const node = baseDiagram.nodes.find((candidate) => candidate.id === nodeId);

                if (node?.type === 'image') {
                    const size = getPictureSize(node.cells[0].picture?.path);
                    updateGesture(resizeImage(baseDiagram, nodeId, handle, point, mode.symmetric, size));
                    break;
                }

                // The frame of an arrow at an angle lies across the grid, so its sizes snap instead of its edges.
                if (node !== undefined && isSlantedArrow(node)) {
                    const resized = resizeSlantedArrow(node, handle, world, mode.symmetric, GRID_SIZE);
                    updateGesture(replaceArrow(baseDiagram, resized));
                    break;
                }

                updateGesture(resizeBox(baseDiagram, nodeId, handle, point, mode, boxIds), {
                    reframedIds: new Set([nodeId, ...boxIds]),
                });
                break;
            }

            case 'arrow-shape':
            case 'arrow-turn': {
                const { node, baseDiagram, startClient, startWorld } = gesture;

                if (!gesture.hasMoved
                    && Math.hypot(event.clientX - startClient.x, event.clientY - startClient.y) < DRAG_THRESHOLD)
                    return;

                gesture.hasMoved = true;
                const changed = gesture.kind === 'arrow-shape'
                    ? reshapeArrow(node, world)
                    : rotateArrow(node, startWorld, world, event.shiftKey);
                updateGesture(replaceArrow(baseDiagram, changed));
                break;
            }

            case 'grid-line': {
                const position = snapToGrid(gesture.axis === 'column' ? world.x : world.y);

                // Past the children and the smallest cells on either side, the line pushes the cells beyond it out.
                updateGesture(moveGridLine(gesture.baseDiagram, gesture.nodeId, gesture.axis, gesture.index, position), {
                    reframedIds: new Set([gesture.nodeId]),
                });
                break;
            }

            case 'grid-order': {
                const { node, choices, cells, baseDiagram, startClient, startWorld } = gesture;

                if (gesture.lines === null) {
                    const dx = Math.abs(event.clientX - startClient.x);
                    const dy = Math.abs(event.clientY - startClient.y);

                    if (Math.hypot(dx, dy) < (choices.length > 1 ? DRAG_AXIS_THRESHOLD : DRAG_THRESHOLD))
                        return;

                    // Up or down moves the rows, and left or right the columns.
                    const axis = dx > dy ? 'column' : 'row';
                    gesture.lines = choices.find((choice) => choice.axis === axis) ?? choices[0];
                }

                const { lines } = gesture;
                containerRef.current!.style.cursor = 'grabbing';

                // The rows or columns follow the pointer and change places with the others as they pass them.
                const dragged = lines.axis === 'column' ? world.x - startWorld.x : world.y - startWorld.y;
                const index = getDraggedLinesIndex(node, lines, dragged);
                const next = reorderGridLines(baseDiagram, node.id, lines, index);
                const placement = { node: next.nodes.find((candidate) => candidate.id === node.id)!, index };
                updateGesture(next, { reframedIds: new Set([node.id]) });
                selectMovedCells(node.id, cells, lines, index);
                slideGridLines(node, lines, gesture.shown ?? { node, index: lines.start }, placement, dragged);
                gesture.shown = placement;
                break;
            }

            case 'marquee': {
                const rect = rectFromPoints(gesture.startWorld, world);
                const currentNodeMap = buildNodeMap(state.diagram);
                // Ctrl also takes what the marquee only reaches into, instead of holding it whole.
                const isReaching = event.ctrlKey || event.metaKey;
                const nodeIds = state.diagram.nodes
                    .filter((node) => (isReaching ? reachesNode(rect, node) : containsRect(rect, node)))
                    .map((node) => node.id);
                const lineIds = state.diagram.lines
                    .filter((line) => {
                        const route = routeLine(line, currentNodeMap);
                        return route.every((point) => containsPoint(rect, point))
                            || (isReaching && crossesRect(route, inflateRect(rect, 0.5)));
                    })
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

                // A press that hardly moves changes nothing, so a click on an end does not fix it where it is.
                if (!gesture.hasMoved) {
                    const distance = Math.hypot(
                        event.clientX - gesture.startClient.x,
                        event.clientY - gesture.startClient.y,
                    );

                    if (distance < DRAG_THRESHOLD)
                        return;

                    gesture.hasMoved = true;
                }

                const otherEnd = gesture.which === 'end' ? line.start : line.end;
                const otherNode = state.diagram.nodes.find((node) => node.id === otherEnd.nodeId);
                const screen = toLocal(event.clientX, event.clientY);
                const target = hitTestAttachment(state, screen, world, otherEnd);
                let end: LineEnd;

                if (target !== null) {
                    end = toLineEnd(target, world);
                } else {
                    let point = snapPointToGrid(world);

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

                // A line end that moves gives up the route the user shaped.
                const patch = gesture.which === 'end' ? { end } : { start: end };
                updateGesture(updateLine(state.diagram, line.id, { ...patch, manualRoute: undefined }));
                // Back over the node at the other end, its anchors show where a loop can end.
                const isOverOtherNode = otherNode !== undefined && containsPoint(otherNode, world);
                setOverlay({
                    ...EMPTY_OVERLAY,
                    highlightId: target?.node.id ?? null,
                    anchorNodeId: target?.node.id ?? (isOverOtherNode ? otherNode.id : null),
                    anchor: target === null || target.side === null ? null : { ...target, side: target.side },
                });
                break;
            }

            case 'line-length': {
                if (!gesture.hasMoved) {
                    const distance = Math.hypot(
                        event.clientX - gesture.startClient.x,
                        event.clientY - gesture.startClient.y,
                    );

                    if (distance < DRAG_THRESHOLD)
                        return;

                    gesture.hasMoved = true;
                }

                updateGesture(resizeLines(gesture.baseDiagram, gesture.resize, world));
                break;
            }

            case 'segment': {
                const line = state.diagram.lines.find((candidate) => candidate.id === gesture.lineId);

                if (line === undefined)
                    return;

                if (!gesture.hasMoved) {
                    const distance = Math.hypot(
                        event.clientX - gesture.startClient.x,
                        event.clientY - gesture.startClient.y,
                    );

                    if (distance < DRAG_THRESHOLD)
                        return;

                    gesture.hasMoved = true;
                }

                // A segment moves across its length in grid steps.
                const value = snapToGrid(isVerticalSegment(gesture.baseRoute, gesture.index) ? world.x : world.y);
                const route = moveSegment(gesture.baseRoute, gesture.index, value, line, buildNodeMap(state.diagram));
                const followRoute = (end: LineEnd, point: Point): LineEnd => {
                    return end.nodeId === null ? { ...end, x: point.x, y: point.y } : end;
                };

                updateGesture(updateLine(state.diagram, line.id, {
                    manualRoute: route,
                    start: followRoute(line.start, route[0]),
                    end: followRoute(line.end, route[route.length - 1]),
                }));
                break;
            }

            case 'label': {
                const { lineId, place } = gesture.label;
                const line = state.diagram.lines.find((candidate) => candidate.id === lineId);
                const text = line?.labels?.[place]?.text;
                const distance = Math.hypot(
                    event.clientX - gesture.startClient.x,
                    event.clientY - gesture.startClient.y,
                );

                if (line === undefined || text === undefined || (!gesture.hasMoved && distance < DRAG_THRESHOLD))
                    return;

                gesture.hasMoved = true;

                // A label finds its place off the grid, so it moves in pixels instead of grid steps.
                const offset = {
                    x: Math.round(gesture.baseOffset.x + world.x - gesture.startWorld.x),
                    y: Math.round(gesture.baseOffset.y + world.y - gesture.startWorld.y),
                };
                const isAtOwnPlace = Math.hypot(offset.x, offset.y) * state.viewport.zoom <= LABEL_SNAP_DISTANCE;
                updateGesture(updateLine(state.diagram, lineId, withLineLabel(line, place, {
                    text,
                    ...(isAtOwnPlace ? {} : { offset }),
                })));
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

                const source = gesture.isCopying ? gesture.copy! : gesture.original;

                if (source.nodeIds.length > 0) {
                    let next = state.diagram;

                    for (const parentId of new Set(gesture.drops.map((drop) => drop.parentId))) {
                        const ids = source.nodeIds.filter((_, index) => gesture.drops[index].parentId === parentId);
                        next = reparentNodes(next, ids, parentId);
                    }

                    // Nodes that enter a container, or that were freed with Ctrl, settle together inside its cells.
                    const settlingIds = source.nodeIds.filter((_, index) => gesture.drops[index].isSettling);
                    next = updateNodes(next, settlingIds, { parentCell: undefined });
                    const point = toWorld(event.clientX, event.clientY);
                    updateGesture(settleDroppedNodes(next, settlingIds, source.lineIds, point));
                }

                endGesture();
                return;
            }

            case 'grid-order': {
                if (gesture.lines === null) {
                    cancelGesture();
                    handleClick(event, gesture, state);
                    return;
                }

                containerRef.current!.style.cursor = 'grab';
                releaseGridLines();
                endGesture();
                return;
            }

            case 'resize':
            case 'arrow-shape':
            case 'arrow-turn':
            case 'grid-line':
            case 'line-length':
            case 'segment': {
                endGesture();
                return;
            }

            case 'label': {
                if (gesture.hasMoved)
                    endGesture();
                else
                    cancelGesture();

                return;
            }

            case 'line-end': {
                if (!gesture.hasMoved) {
                    cancelGesture();
                    return;
                }

                if (!gesture.isNew) {
                    endGesture();
                    return;
                }

                const line = state.diagram.lines.find((candidate) => candidate.id === gesture.lineId);
                const points = line === undefined ? [] : routeLine(line, buildNodeMap(state.diagram));
                const length = points.length < 2
                    ? 0
                    : Math.hypot(points[points.length - 1].x - points[0].x, points[points.length - 1].y - points[0].y);

                if (line === undefined || (length < MIN_LINE_LENGTH && line.end.nodeId === null)) {
                    cancelGesture();
                    return;
                }

                endGesture();
                setSelection({ nodeIds: [], lineIds: [line.id] });
                setTool('select');
                return;
            }

            case 'marquee': {
                // A marquee selects its nodes together, even when they came into it one by one.
                const baseIds = new Set(gesture.baseSelection.nodeIds);
                joinSelectionSteps(state.selection.nodeIds.filter((id) => !baseIds.has(id)));
                return;
            }

            case 'pan':
                return;
        }
    };

    const handleClick = (
        event: ReactPointerEvent<HTMLDivElement>,
        press: Press,
        state: EditorState,
    ): void => {
        const { selection: selected } = state;

        if (press.clickedNodeId !== null) {
            const nodeId = press.clickedNodeId;

            if (event.ctrlKey || event.metaKey) {
                void openNodeLink(nodeId);
                return;
            }

            // Clicking a selected box with several cells selects the cell under the pointer, and Shift extends the
            // selected cells to it.
            const node = state.diagram.nodes.find((candidate) => candidate.id === nodeId);
            const isOnlySelected = selected.nodeIds.length === 1 && selected.lineIds.length === 0;

            if (node !== undefined && hasGrid(node) && press.wasSelected && isOnlySelected) {
                const cell = node.cells[getCellIndexAt(node, press.startWorld)];
                const ref = { row: cell.row, column: cell.column };
                const anchor = selected.cells !== undefined && findCellIndex(node, selected.cells.anchor) >= 0
                    ? selected.cells.anchor
                    : ref;
                selectCells(nodeId, event.shiftKey ? anchor : ref, ref);
                return;
            }

            if (event.shiftKey && press.wasSelected)
                setSelection({ ...selected, nodeIds: selected.nodeIds.filter((id) => id !== nodeId) });
            else if (!event.shiftKey && selected.nodeIds.length + selected.lineIds.length > 1)
                setSelection({ nodeIds: [nodeId], lineIds: [] });

            return;
        }

        if (press.clickedLineId !== null) {
            const lineId = press.clickedLineId;

            if (event.shiftKey && press.wasSelected)
                setSelection({ ...selected, lineIds: selected.lineIds.filter((id) => id !== lineId) });
            else if (!event.shiftKey && selected.nodeIds.length + selected.lineIds.length > 1)
                setSelection({ nodeIds: [], lineIds: [lineId] });
        }
    };

    // Hover and cursor

    const updateHover = (state: EditorState, screen: Point, world: Point): void => {
        const canHover = state.linkPickSourceId !== null || (state.tool === 'select' && !isEditingText(state));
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

        setHoveredAnchor(hovered === null ? null : hitTestAnchor(state, hovered, screen));

        containerRef.current!.style.cursor = getCursor(state, screen, world);
    };

    const getCursor = (state: EditorState, screen: Point, world: Point): string => {
        if (state.tool === 'hand' || isSpaceHeldRef.current)
            return 'grab';

        if (state.linkPickSourceId !== null || state.tool === 'arrow' || state.tool === 'line')
            return 'crosshair';

        const handleHit = hitTestHandles(state, screen, world);

        if (handleHit?.kind === 'resize')
            return getResizeCursor(handleHit.node, handleHit.handle);

        if (handleHit?.kind === 'arrow-shape')
            return 'move';

        if (handleHit?.kind === 'arrow-turn')
            return 'grab';

        if (handleHit?.kind === 'grid-line')
            return handleHit.axis === 'column' ? 'col-resize' : 'row-resize';

        if (handleHit?.kind === 'segment')
            return isVerticalSegment(handleHit.route, handleHit.index) ? 'ew-resize' : 'ns-resize';

        if (handleHit?.kind === 'line-end') {
            const resize = getLineResize(state.diagram, state.selection.lineIds, handleHit.lineId, handleHit.which);

            if (resize !== null)
                return resize.axis === 'x' ? 'ew-resize' : 'ns-resize';
        }

        if (handleHit?.kind === 'line-end' || hitTestConnectionHandle(state, screen) !== null)
            return 'crosshair';

        if (hitTestLabel(state, world) !== null)
            return 'move';

        if (hitTestLine(state, world) !== null)
            return 'pointer';

        if (hitTestMovableLines(state, world) !== null)
            return 'grab';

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
        const label = hitTestLabel(state, world);
        const lineId = label?.lineId ?? hitTestLine(state, world);

        // Double-clicking a line edits the label under the pointer, or else the one at the middle of the line.
        if (lineId !== null) {
            startEditingLabel(lineId, label?.place);
            return;
        }

        const node = findTopmostNodeAt(state.diagram, world);

        if (node === null) {
            createTextAndEdit(world, null);
            return;
        }

        // Double-clicking a node edits the text of the cell under the pointer.
        const cell = node.cells[getCellIndexAt(node, world)];
        startEditing(node.id, { row: cell.row, column: cell.column });
    };

    const handleContextMenu = (event: ReactMouseEvent<HTMLDivElement>): void => {
        event.preventDefault();

        if ((event.target as HTMLElement).closest('.text-editor'))
            return;

        const state = useEditorStore.getState();

        if (state.tool !== 'select' || state.linkPickSourceId !== null || gestureRef.current !== null)
            return;

        const world = toWorld(event.clientX, event.clientY);
        const node = findTopmostNodeAt(state.diagram, world);

        if (node === null || node.type !== 'box')
            return;

        // The selection shows the cell that the menu adds cells beside.
        const { row, column } = node.cells[getCellIndexAt(node, world)];
        const cell = { row, column };

        if (hasGrid(node))
            selectCells(node.id, cell);
        else
            setSelection({ nodeIds: [node.id], lineIds: [] });

        setCellMenu({ nodeId: node.id, cell, point: { x: event.clientX, y: event.clientY } });
    };

    const handleDragOver = (event: DragEvent<HTMLDivElement>): void => {
        const pictureCount = countPictures(event.dataTransfer);

        if (pictureCount > 0) {
            event.preventDefault();
            event.dataTransfer.dropEffect = 'copy';

            // A single picture goes into the cell under it, and several go into its box as images.
            const { diagram: current } = useEditorStore.getState();
            const target = findPictureCell(current, toWorld(event.clientX, event.clientY));
            const cell = pictureCount === 1 ? target?.cell ?? null : null;
            const nodeId = target?.nodeId ?? null;

            if (nodeId !== overlay.highlightId || cell?.row !== overlay.highlightCell?.row
                || cell?.column !== overlay.highlightCell?.column)
                setOverlay({ ...EMPTY_OVERLAY, highlightId: nodeId, highlightCell: cell });

            return;
        }

        if (!event.dataTransfer.types.includes(NODE_DRAG_TYPE))
            return;

        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';

        // A line has no container, so dragging one highlights nothing.
        const world = toWorld(event.clientX, event.clientY);
        const container = event.dataTransfer.types.includes(LINE_DRAG_TYPE)
            ? null
            : findTopmostNodeAt(useEditorStore.getState().diagram, world, { containersOnly: true });
        const highlightId = container?.id ?? null;

        if (highlightId !== overlay.highlightId)
            setOverlay({ ...EMPTY_OVERLAY, highlightId });
    };

    const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
        if (countPictures(event.dataTransfer) > 0) {
            const point = toWorld(event.clientX, event.clientY);
            const cell = findPictureCell(useEditorStore.getState().diagram, point);
            event.preventDefault();
            setOverlay(EMPTY_OVERLAY);
            void dropPictures(event.dataTransfer, cell, point);
            containerRef.current?.focus();
            return;
        }

        const item = event.dataTransfer.getData(NODE_DRAG_TYPE) as PaletteItem;
        setOverlay(EMPTY_OVERLAY);

        if (!PALETTE_ITEMS.includes(item))
            return;

        event.preventDefault();
        insertPaletteItem(item, toWorld(event.clientX, event.clientY));
        containerRef.current?.focus();
    };

    // The shape panel moves the left edge of the canvas. The view moves back by as much, so that the diagram stays
    // where it is on screen and the panel only covers it. A layout effect does this before the shifted frame is shown.
    useLayoutEffect(() => {
        const left = containerRef.current!.getBoundingClientRect().left;
        const lastLeft = canvasLeftRef.current;
        canvasLeftRef.current = left;

        if (lastLeft === null || left === lastLeft)
            return;

        const { viewport: current } = useEditorStore.getState();
        setViewport({ ...current, x: current.x - (left - lastLeft) });
    }, [isShapePanelOpen]);

    useEffect(() => {
        const container = containerRef.current!;

        const handleWheel = (event: WheelEvent): void => {
            event.preventDefault();

            const { viewport: current } = useEditorStore.getState();

            // Shift+wheel scrolls sideways; any other wheel zooms around the pointer.
            if (event.shiftKey) {
                setViewport({ ...current, x: current.x - (event.deltaX === 0 ? event.deltaY : event.deltaX) });
                return;
            }

            const bounds = container.getBoundingClientRect();
            zoomAt(
                { x: event.clientX - bounds.left, y: event.clientY - bounds.top },
                current.zoom * Math.exp(-event.deltaY * 0.002),
            );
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
        // The observer reports only when the window paints, so the size is taken once at the start as well.
        setCanvasSize(container.clientWidth, container.clientHeight);
        resizeObserver.observe(container);

        return () => {
            container.removeEventListener('wheel', handleWheel);
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
            resizeObserver.disconnect();
        };
    }, []);

    const showsControls = tool === 'select' && !isGestureActive && editingNodeId === null && editingLabel === null
        && linkPickSourceId === null;

    return (
        <>
            <div
                ref={containerRef}
                className="canvas"
                style={isGridVisible ? getGridStyle(viewport) : undefined}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={finishGesture}
                onPointerCancel={finishGesture}
                onPointerLeave={() => {
                    setCanvasPointer(null);

                    if (gestureRef.current === null && hoveredNodeIdRef.current !== null) {
                        hoveredNodeIdRef.current = null;
                        setHoveredNodeId(null);
                    }
                }}
                onDoubleClick={handleDoubleClick}
                onDragOver={handleDragOver}
                onDragLeave={() => setOverlay(EMPTY_OVERLAY)}
                onDrop={handleDrop}
                onContextMenu={handleContextMenu}
            >
                <div
                    className="canvas-world"
                    style={{ transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})` }}
                >
                    {orderedNodes.map((node) => (
                        <NodeView
                            key={node.id}
                            node={slidNodes?.get(node.id) ?? node}
                            editingCell={node.id === editingNodeId ? editingCell : null}
                            slide={node === slide?.node ? slide : null}
                        />
                    ))}
                    <LinesLayer lines={diagram.lines} routes={routes} editingLabel={editingLabel} />
                </div>
                <Overlay
                    nodeMap={nodeMap}
                    lines={diagram.lines}
                    routes={routes}
                    selection={selection}
                    viewport={viewport}
                    overlay={overlay}
                    hoveredNode={hoveredNode}
                    editingNodeId={editingNodeId}
                    showConnectionHandles={showsControls}
                    hoveredAnchor={hoveredAnchor}
                    isPickingLink={linkPickSourceId !== null}
                    cellRange={getSelectedCells(diagram, selection)?.range ?? null}
                    slide={slide}
                    showsGridControls={showsControls}
                />
                {editingNode !== null && editingCell !== null && (
                    <TextEditor
                        key={`${editingNode.id}-${editingCell.row}-${editingCell.column}`}
                        node={editingNode}
                        cellRef={editingCell}
                        viewport={viewport}
                    />
                )}
                {editingLine !== undefined && editingLabel !== null && (
                    <LabelEditor
                        key={`${editingLine.id}-${editingLabel.place}`}
                        line={editingLine}
                        place={editingLabel.place}
                        route={routes.get(editingLine.id)!}
                        viewport={viewport}
                    />
                )}
            </div>
            {/* Beside the canvas, so that a press on the menu does not reach the canvas. */}
            {cellMenu !== null && (
                <ContextMenu
                    point={cellMenu.point}
                    label={messages.canvas.cellMenu}
                    items={CELL_MENU_SIDES.map((side) => ({
                        label: messages.canvas.addCell[side],
                        action: () => addCellBeside(cellMenu.nodeId, cellMenu.cell, side),
                    }))}
                    onClose={() => setCellMenu(null)}
                />
            )}
        </>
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
