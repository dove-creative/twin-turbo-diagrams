import { LINE_SIDES, TITLE_HEIGHT } from '../model/constants';
import { getBottom, getCenter, getRight } from '../model/geometry';
import { getSideAnchor, SIDE_DIRECTIONS } from '../model/routing';
import type { DiagramNode, LineSide, Point, Rect } from '../model/types';
import type { Selection, Viewport } from '../store/editorStore';

// Screen-space helpers shared by hit testing and the overlay.

export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

/** Screen distance, in pixels, from a node side to its connection handle. */
export const CONNECTION_HANDLE_OFFSET = 16;

export const RESIZE_CURSORS: Record<ResizeHandle, string> = {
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

export function toScreenRect(rect: Rect, viewport: Viewport): Rect {
    return {
        x: rect.x * viewport.zoom + viewport.x,
        y: rect.y * viewport.zoom + viewport.y,
        width: rect.width * viewport.zoom,
        height: rect.height * viewport.zoom,
    };
}

export function getResizeHandlePoints(rect: Rect): [ResizeHandle, Point][] {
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

/** Screen positions of the connection anchors in the middle of each side, where a fixed line end attaches. */
export function getAnchorPoints(node: DiagramNode, viewport: Viewport): [LineSide, Point][] {
    return LINE_SIDES.map((side) => [side, toScreen(getSideAnchor(node, side), viewport)]);
}

/** A single selected box shows resize handles on the same points, and they take precedence over its anchors. */
export function hasResizeHandles(node: DiagramNode, selection: Selection): boolean {
    return node.type !== 'text' && selection.lineIds.length === 0
        && selection.nodeIds.length === 1 && selection.nodeIds[0] === node.id;
}

/** Screen positions of the four handles that start a new arrow from a node, just outside each side's anchor. */
export function getConnectionHandlePoints(node: DiagramNode, viewport: Viewport): [LineSide, Point][] {
    return LINE_SIDES.map((side) => {
        const anchor = toScreen(getSideAnchor(node, side), viewport);
        const direction = SIDE_DIRECTIONS[side];
        return [side, {
            x: anchor.x + direction.x * CONNECTION_HANDLE_OFFSET,
            y: anchor.y + direction.y * CONNECTION_HANDLE_OFFSET,
        }];
    });
}

export function getDividerX(node: DiagramNode): number | null {
    return node.type === 'titled-box' && node.dividerOffset !== null && node.height > TITLE_HEIGHT
        ? node.x + node.dividerOffset
        : null;
}
