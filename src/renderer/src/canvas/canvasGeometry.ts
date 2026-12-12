import { TITLE_HEIGHT } from '../model/constants';
import { getBottom, getCenter, getRight } from '../model/geometry';
import type { DiagramNode, Point, Rect } from '../model/types';
import type { Viewport } from '../store/editorStore';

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

/** Screen positions of the four handles that start a new arrow from a node, outside the middle of each side. */
export function getConnectionHandlePoints(node: DiagramNode, viewport: Viewport): Point[] {
    const rect = toScreenRect(node, viewport);
    const center = getCenter(rect);
    return [
        { x: center.x, y: rect.y - CONNECTION_HANDLE_OFFSET },
        { x: getRight(rect) + CONNECTION_HANDLE_OFFSET, y: center.y },
        { x: center.x, y: getBottom(rect) + CONNECTION_HANDLE_OFFSET },
        { x: rect.x - CONNECTION_HANDLE_OFFSET, y: center.y },
    ];
}

export function getDividerX(node: DiagramNode): number | null {
    return node.type === 'titled-box' && node.dividerOffset !== null && node.height > TITLE_HEIGHT
        ? node.x + node.dividerOffset
        : null;
}
