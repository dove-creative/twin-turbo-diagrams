import { GRID_SIZE } from './constants';
import type { Point, Rect } from './types';

export function getRect(target: Rect): Rect {
    return { x: target.x, y: target.y, width: target.width, height: target.height };
}

export function getRight(rect: Rect): number {
    return rect.x + rect.width;
}

export function getBottom(rect: Rect): number {
    return rect.y + rect.height;
}

export function getCenter(rect: Rect): Point {
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

export function containsPoint(rect: Rect, point: Point): boolean {
    return point.x >= rect.x && point.x <= getRight(rect) && point.y >= rect.y && point.y <= getBottom(rect);
}

export function containsRect(outer: Rect, inner: Rect): boolean {
    return inner.x >= outer.x
        && inner.y >= outer.y
        && getRight(inner) <= getRight(outer)
        && getBottom(inner) <= getBottom(outer);
}

/** Whether two rectangles share an area. Rectangles that only touch do not. */
export function overlapsRect(first: Rect, second: Rect): boolean {
    return first.x < getRight(second)
        && second.x < getRight(first)
        && first.y < getBottom(second)
        && second.y < getBottom(first);
}

export function inflateRect(rect: Rect, amount: number): Rect {
    return {
        x: rect.x - amount,
        y: rect.y - amount,
        width: rect.width + amount * 2,
        height: rect.height + amount * 2,
    };
}

export function rectFromPoints(first: Point, second: Point): Rect {
    const x = Math.min(first.x, second.x);
    const y = Math.min(first.y, second.y);
    return { x, y, width: Math.abs(first.x - second.x), height: Math.abs(first.y - second.y) };
}

export function unionRects(rects: Rect[]): Rect | null {
    if (rects.length === 0)
        return null;

    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;

    for (const rect of rects) {
        left = Math.min(left, rect.x);
        top = Math.min(top, rect.y);
        right = Math.max(right, getRight(rect));
        bottom = Math.max(bottom, getBottom(rect));
    }

    return { x: left, y: top, width: right - left, height: bottom - top };
}

export function snapToGrid(value: number): number {
    return Math.round(value / GRID_SIZE) * GRID_SIZE;
}

export function snapPointToGrid(point: Point): Point {
    return { x: snapToGrid(point.x), y: snapToGrid(point.y) };
}

/** Distance from a point to the nearest point of a rectangle, which is 0 inside it. */
export function distanceToRect(point: Point, rect: Rect): number {
    const dx = Math.max(rect.x - point.x, 0, point.x - getRight(rect));
    const dy = Math.max(rect.y - point.y, 0, point.y - getBottom(rect));
    return Math.hypot(dx, dy);
}

export function distanceToPolyline(point: Point, points: Point[]): number {
    let nearest = Infinity;

    for (let index = 1; index < points.length; index++) {
        const start = points[index - 1];
        const end = points[index];
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const lengthSquared = dx * dx + dy * dy;
        const ratio = lengthSquared === 0
            ? 0
            : Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared));
        const closestX = start.x + ratio * dx;
        const closestY = start.y + ratio * dy;
        nearest = Math.min(nearest, Math.hypot(point.x - closestX, point.y - closestY));
    }

    return nearest;
}
