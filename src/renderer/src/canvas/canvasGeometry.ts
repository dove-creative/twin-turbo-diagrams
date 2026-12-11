import { TITLE_HEIGHT } from '../model/constants';
import { getBottom, getCenter, getRight, snapToGrid } from '../model/geometry';
import { getConnectionAnchors } from '../model/routing';
import type { DiagramNode, Point, Rect } from '../model/types';
import type { Viewport } from '../store/editorStore';

// Screen-space helpers shared by hit testing and the overlay.

export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

/** Screen distance, in pixels, from a node side to its connection handle. */
export const CONNECTION_HANDLE_OFFSET = 16;
export const SNAP_DISTANCE = 6;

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

/** Screen positions of the four handles that start a new arrow from a node. */
export function getConnectionHandlePoints(node: DiagramNode, viewport: Viewport): Point[] {
    const [top, right, bottom, left] = getConnectionAnchors(node).map((point) => toScreen(point, viewport));
    return [
        { x: top.x, y: top.y - CONNECTION_HANDLE_OFFSET },
        { x: right.x + CONNECTION_HANDLE_OFFSET, y: right.y },
        { x: bottom.x, y: bottom.y + CONNECTION_HANDLE_OFFSET },
        { x: left.x - CONNECTION_HANDLE_OFFSET, y: left.y },
    ];
}

export function getDividerX(node: DiagramNode): number | null {
    return node.type === 'titled-box' && node.dividerOffset !== null && node.height > TITLE_HEIGHT
        ? node.x + node.dividerOffset
        : null;
}

export interface SnapTargets {
    xs: number[];
    ys: number[];
}

export function collectSnapTargets(rects: Rect[]): SnapTargets {
    return {
        xs: rects.flatMap((rect) => [rect.x, rect.x + rect.width / 2, getRight(rect)]),
        ys: rects.flatMap((rect) => [rect.y, rect.y + rect.height / 2, getBottom(rect)]),
    };
}

/**
 * Snaps the closest candidate to a target within the threshold, which draws a guide.
 * Without a close target, the first candidate snaps to the grid.
 */
export function snapAxis(candidates: number[], targets: number[], threshold: number): {
    delta: number;
    guide: number | null;
} {
    let best: { delta: number; guide: number } | null = null;

    for (const candidate of candidates) {
        for (const target of targets) {
            const delta = target - candidate;

            if (Math.abs(delta) <= threshold && (best === null || Math.abs(delta) < Math.abs(best.delta)))
                best = { delta, guide: target };
        }
    }

    return best ?? { delta: snapToGrid(candidates[0]) - candidates[0], guide: null };
}
