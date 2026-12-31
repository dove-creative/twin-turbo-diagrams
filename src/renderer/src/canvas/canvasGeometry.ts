import {
    fromArrowOffset,
    getArrowFrame,
    getArrowHandlePoint,
    getArrowShapePoint,
    isSlantedArrow,
} from '../model/blockArrow';
import { isFigure } from '../model/figures';
import { containsPoint, getBottom, getCenter, getRight } from '../model/geometry';
import {
    findCellIndex,
    getCellRect,
    getColumnCount,
    getColumnEdges,
    getRowCount,
    getRowEdges,
    isSameCell,
} from '../model/grid';
import type { GridAxis } from '../model/gridEditing';
import {
    attachesAtMiddles,
    distanceToSide,
    getCellAnchors,
    getAttachPoint,
    snapToSide,
    type CellAnchor,
} from '../model/lineCells';
import { isMark } from '../model/marks';
import { SIDE_DIRECTIONS } from '../model/routing';
import type { CellRef, DiagramLine, DiagramNode, LineSide, Point, Rect } from '../model/types';
import type { Selection, Viewport } from '../store/editorStore';

// Screen-space helpers shared by hit testing and the overlay.

export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

/** Screen distance, in pixels, from a node side to its connection handle. */
export const CONNECTION_HANDLE_OFFSET = 16;
/** Screen distance within which a dragged line end stays on a side of a box, at the nearest step of the grid. */
const SIDE_HIT_DISTANCE = 8;
/** Screen distance within which a dragged line end stays on the middle of a side. */
const ANCHOR_HIT_DISTANCE = 10;
/** Screen distance along a side within which the middle wins over a step of the grid. */
const MIDDLE_SNAP_DISTANCE = 4;
/** Shortest segment on screen that gets a handle, so that the handle stays clear of the line ends. */
const MIN_SEGMENT_HANDLE_LENGTH = 24;
/** Smallest width and height on screen of a text, or a box selected with other nodes, that shows resize handles. */
const MIN_SHARED_HANDLES_SIZE = 12;
/** Smallest distance on screen between two sides of such a node that show handles in their middle. */
const MIN_SHARED_MIDDLE_SIZE = 24;

/** Screen distance from an arrow to the handle that turns it, past its connection handles. */
const TURN_HANDLE_OFFSET = 34;
/** Resize handles in clockwise order. */
const TURNED_HANDLES: readonly ResizeHandle[] = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];

const RESIZE_CURSORS: Record<ResizeHandle, string> = {
    nw: 'nwse-resize',
    se: 'nwse-resize',
    ne: 'nesw-resize',
    sw: 'nesw-resize',
    n: 'ns-resize',
    s: 'ns-resize',
    e: 'ew-resize',
    w: 'ew-resize',
};

export function toScreen(point: Point, viewport: Viewport): Point {
    return { x: point.x * viewport.zoom + viewport.x, y: point.y * viewport.zoom + viewport.y };
}

/** Screen positions of the handles in the middle of each segment of a route, with the index of the segment. */
export function getSegmentHandlePoints(route: Point[], viewport: Viewport): [number, Point][] {
    const handles: [number, Point][] = [];

    for (let index = 1; index < route.length; index++) {
        const from = toScreen(route[index - 1], viewport);
        const to = toScreen(route[index], viewport);

        if (Math.hypot(to.x - from.x, to.y - from.y) >= MIN_SEGMENT_HANDLE_LENGTH)
            handles.push([index - 1, { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }]);
    }

    return handles;
}

/** Line whose segments can be moved: the only selected item, unless it runs straight. */
export function getShapedLine(lines: readonly DiagramLine[], selection: Selection): DiagramLine | null {
    if (selection.lineIds.length !== 1 || selection.nodeIds.length > 0)
        return null;

    const line = lines.find((candidate) => candidate.id === selection.lineIds[0]);
    return line === undefined || line.straight ? null : line;
}

export function toScreenRect(rect: Rect, viewport: Viewport): Rect {
    return {
        x: rect.x * viewport.zoom + viewport.x,
        y: rect.y * viewport.zoom + viewport.y,
        width: rect.width * viewport.zoom,
        height: rect.height * viewport.zoom,
    };
}

/**
 * Resize handles of a selected node, in canvas coordinates. A box or figure shows them when it is the only selected
 * item or one of several nodes, and a text only when it is the only selected item. Dragging one of several nodes moves
 * them all, and a text is often as low as one line, so such a node that is small on screen shows only the handles that
 * leave its middle free to grab. An image keeps its proportions, so it shows only its corners, and only when it is the
 * only selected item. Marks keep their size, so they show none.
 */
export function getResizeHandles(
    node: DiagramNode,
    selection: Selection,
    viewport: Viewport,
): [ResizeHandle, Point][] {
    if (isMark(node))
        return [];

    const isText = node.type === 'text';
    const isAlone = selection.nodeIds.length === 1;

    if (isAlone ? selection.lineIds.length > 0 : !resizesWithOthers(node))
        return [];

    const handles = getResizeHandlePoints(node).filter(([handle]) => node.type !== 'image' || handle.length === 2);

    if (isAlone && !isText)
        return handles;

    const width = node.width * viewport.zoom;
    const height = node.height * viewport.zoom;

    if (Math.min(width, height) < MIN_SHARED_HANDLES_SIZE)
        return [];

    return handles.filter(([handle]) => {
        if (handle === 'n' || handle === 's')
            return height >= MIN_SHARED_MIDDLE_SIZE;

        return (handle !== 'e' && handle !== 'w') || width >= MIN_SHARED_MIDDLE_SIZE;
    });
}

/**
 * Whether a node changes its size together with other selected nodes, as boxes and figures do. The sides of an arrow at
 * an angle are no sides of the others, so it does not.
 */
export function resizesWithOthers(node: DiagramNode): boolean {
    return node.type === 'box' || (isFigure(node) && !isSlantedArrow(node));
}

/** Points of the handles that shape and turn an arrow on screen, when it is the only selected item. */
export function getArrowHandles(
    node: DiagramNode,
    selection: Selection,
    viewport: Viewport,
): { shape: Point; turn: Point; turnBase: Point } | null {
    if (node.type !== 'arrow' || selection.nodeIds.length !== 1 || selection.lineIds.length > 0)
        return null;

    const frame = getArrowFrame(node);
    const side = { x: 0, y: -frame.breadth / 2 };
    return {
        shape: toScreen(getArrowShapePoint(node), viewport),
        turn: toScreen(fromArrowOffset(frame, { ...side, y: side.y - TURN_HANDLE_OFFSET / viewport.zoom }), viewport),
        turnBase: toScreen(fromArrowOffset(frame, side), viewport),
    };
}

/** Corners of the frame of an arrow at an angle. */
export function getArrowFrameCorners(node: DiagramNode): Point[] {
    const frame = getArrowFrame(node);
    const [x, y] = [frame.length / 2, frame.breadth / 2];
    return [{ x: -x, y: -y }, { x, y: -y }, { x, y }, { x: -x, y }].map((offset) => fromArrowOffset(frame, offset));
}

/** Cursor over a resize handle, turned with the frame of an arrow at an angle. */
export function getResizeCursor(node: DiagramNode, handle: ResizeHandle): string {
    if (!isSlantedArrow(node))
        return RESIZE_CURSORS[handle];

    const steps = Math.round(getArrowFrame(node).rotation / 45);
    return RESIZE_CURSORS[TURNED_HANDLES[(TURNED_HANDLES.indexOf(handle) + steps) % 8]];
}

function getResizeHandlePoints(node: DiagramNode): [ResizeHandle, Point][] {
    if (!isSlantedArrow(node))
        return getRectHandlePoints(node);

    const frame = getArrowFrame(node);
    const { length, breadth } = frame;
    return getRectHandlePoints({ x: -length / 2, y: -breadth / 2, width: length, height: breadth })
        .map(([handle, offset]) => [handle, fromArrowOffset(frame, offset)]);
}

function getRectHandlePoints(rect: Rect): [ResizeHandle, Point][] {
    const center = getCenter(rect);
    const right = getRight(rect);
    const bottom = getBottom(rect);
    return [
        ['nw', { x: rect.x, y: rect.y }],
        ['n', { x: center.x, y: rect.y }],
        ['ne', { x: right, y: rect.y }],
        ['e', { x: right, y: center.y }],
        ['se', { x: right, y: bottom }],
        ['s', { x: center.x, y: bottom }],
        ['sw', { x: rect.x, y: bottom }],
        ['w', { x: rect.x, y: center.y }],
    ];
}

/** A connection anchor: the side of an outer cell that a fixed line end stays on, and where. */
export interface AnchorRef {
    cell: CellRef;
    side: LineSide;
    /** Place along the side, as `LineEnd.position`. Without it, the anchor is the middle. */
    position?: number;
}

export function isSameAnchor(first: AnchorRef | null, second: AnchorRef | null): boolean {
    return first !== null && second !== null && first.side === second.side && first.position === second.position
        && isSameCell(first.cell, second.cell);
}

export function getAnchorKey({ cell, side }: AnchorRef): string {
    return `${cell.row}-${cell.column}-${side}`;
}

export function getAnchorPoint(node: DiagramNode, { cell, side, position }: AnchorRef): Point {
    return getAttachPoint(node, node.cells[findCellIndex(node, cell)], side, position);
}

/**
 * Anchors of a node that take a line end dragged to a screen point, with their distances: on each side near the point,
 * the nearest step of the grid or the middle. Inside a small box, a side reaches only halfway to the middle of the
 * box, so that the space between the sides stays free. Figures and marks take ends only at the middle of their sides,
 * which reach halfway as well, but no further on a figure than on a box.
 */
export function getAnchorHits(
    node: DiagramNode,
    screen: Point,
    viewport: Viewport,
): { anchor: AnchorRef; distance: number }[] {
    const { zoom } = viewport;
    const world = { x: (screen.x - viewport.x) / zoom, y: (screen.y - viewport.y) / zoom };
    const halfway = Math.min(node.width, node.height) * zoom / 4;
    const reach = containsPoint(node, world) ? Math.min(SIDE_HIT_DISTANCE, halfway) : SIDE_HIT_DISTANCE;

    return getCellAnchors(node).flatMap(({ cell, side, point }) => {
        const distanceToMiddle = Math.hypot(point.x - world.x, point.y - world.y) * zoom;

        if (attachesAtMiddles(node)) {
            const middleReach = isMark(node) ? halfway : Math.min(ANCHOR_HIT_DISTANCE, halfway);
            return distanceToMiddle <= middleReach ? [{ anchor: { cell, side }, distance: distanceToMiddle }] : [];
        }

        const rect = getCellRect(node, node.cells[findCellIndex(node, cell)]);
        const distance = distanceToSide(rect, side, world) * zoom;

        if (distance <= reach) {
            const position = snapToSide(rect, side, world, MIDDLE_SNAP_DISTANCE / zoom);
            return [{ anchor: { cell, side, position }, distance }];
        }

        return distanceToMiddle <= ANCHOR_HIT_DISTANCE ? [{ anchor: { cell, side }, distance }] : [];
    });
}

/** Screen positions of the anchors that a node shows: the middle of each side of each cell on the outline. */
export function getAnchorPoints(node: DiagramNode, viewport: Viewport): CellAnchor[] {
    return getCellAnchors(node).map((anchor) => ({ ...anchor, point: toScreen(anchor.point, viewport) }));
}

/** Whether a node shows resize handles. They lie on the same points as its anchors and take precedence over them. */
export function hasResizeHandles(node: DiagramNode, selection: Selection, viewport: Viewport): boolean {
    return selection.nodeIds.includes(node.id) && getResizeHandles(node, selection, viewport).length > 0;
}

/** Screen positions of the handles that start a new arrow from a node, just outside each anchor. */
export function getConnectionHandlePoints(node: DiagramNode, viewport: Viewport): CellAnchor[] {
    if (node.type === 'arrow') {
        return getCellAnchors(node).map((anchor) => ({
            ...anchor,
            point: toScreen(getArrowHandlePoint(node, anchor.point, CONNECTION_HANDLE_OFFSET / viewport.zoom), viewport),
        }));
    }

    return getAnchorPoints(node, viewport).map((anchor) => {
        const direction = SIDE_DIRECTIONS[anchor.side];
        return {
            ...anchor,
            point: {
                x: anchor.point.x + direction.x * CONNECTION_HANDLE_OFFSET,
                y: anchor.point.y + direction.y * CONNECTION_HANDLE_OFFSET,
            },
        };
    });
}

/** Part of a line between two columns or rows that no merged cell crosses, in canvas coordinates. */
export interface GridLineSegment {
    axis: GridAxis;
    /** Index of the line among the node's column or row lines. */
    index: number;
    from: Point;
    to: Point;
}

/** Visible parts of the lines between the cells of a node. */
export function getGridLineSegments(node: DiagramNode): GridLineSegment[] {
    const xs = getColumnEdges(node);
    const ys = getRowEdges(node);
    const segments: GridLineSegment[] = [];

    // A line shows across a row or column where a cell ends at the line.
    type EndsAt = (edge: number, cross: number) => boolean;
    const collect = (axis: GridAxis, lineCount: number, crossCount: number, endsAt: EndsAt): void => {
        for (let index = 0; index < lineCount; index++) {
            let runStart: number | null = null;

            for (let cross = 0; cross <= crossCount; cross++) {
                const isVisible = cross < crossCount && endsAt(index + 1, cross);

                if (isVisible && runStart === null)
                    runStart = cross;

                if (isVisible || runStart === null)
                    continue;

                const at = axis === 'column' ? xs[index + 1] : ys[index + 1];
                const [from, to] = axis === 'column' ? [ys[runStart], ys[cross]] : [xs[runStart], xs[cross]];
                segments.push(axis === 'column'
                    ? { axis, index, from: { x: at, y: from }, to: { x: at, y: to } }
                    : { axis, index, from: { x: from, y: at }, to: { x: to, y: at } });
                runStart = null;
            }
        }
    };

    collect('column', node.columnLines.length, getRowCount(node), (edge, row) => node.cells.some((cell) => {
        return cell.column + cell.columnSpan === edge && row >= cell.row && row < cell.row + cell.rowSpan;
    }));
    collect('row', node.rowLines.length, getColumnCount(node), (edge, column) => node.cells.some((cell) => {
        return cell.row + cell.rowSpan === edge && column >= cell.column && column < cell.column + cell.columnSpan;
    }));
    return segments;
}

/** The only selected node when it is a box, which shows its draggable cell lines. */
export function getGridEditNode(nodeMap: ReadonlyMap<string, DiagramNode>, selection: Selection): DiagramNode | null {
    if (selection.nodeIds.length !== 1 || selection.lineIds.length > 0)
        return null;

    const node = nodeMap.get(selection.nodeIds[0]);
    return node !== undefined && node.type === 'box' ? node : null;
}
