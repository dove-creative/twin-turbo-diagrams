import type { LineMarker, Point } from '../model/types';

// End marker shapes of a line. A shape is drawn in a local frame whose tip is at the origin and which points along +x.

export const INK = '#111111';
export const MARKER_STROKE_WIDTH = 1.2;

/** Length along the line and half of the width across it, at a marker size of 100%. */
const MARKER_DIMENSIONS: Record<Exclude<LineMarker, 'none'>, { length: number; halfWidth: number }> = {
    arrow: { length: 20, halfWidth: 10 },
    triangle: { length: 20, halfWidth: 10 },
    'hollow-triangle': { length: 20, halfWidth: 10 },
    diamond: { length: 24, halfWidth: 9 },
    'hollow-diamond': { length: 24, halfWidth: 9 },
    circle: { length: 14, halfWidth: 7 },
    'hollow-circle': { length: 14, halfWidth: 7 },
};

export interface RouteEnd {
    tip: Point;
    /** Direction in degrees in which the line leaves through this end. */
    angle: number;
}

/** Tip and outward direction of one end of a route, or `null` when the route has no length. */
export function getRouteEnd(points: Point[], which: 'start' | 'end'): RouteEnd | null {
    if (points.length < 2)
        return null;

    const tip = which === 'start' ? points[0] : points[points.length - 1];
    const others = which === 'start' ? points.slice(1) : points.slice(0, -1).reverse();
    const from = others.find((point) => Math.hypot(point.x - tip.x, point.y - tip.y) > 0.01);

    if (from === undefined)
        return null;

    return { tip, angle: (Math.atan2(tip.y - from.y, tip.x - from.x) * 180) / Math.PI };
}

/** Corners of the box that holds a marker at a route end. */
export function getMarkerCorners(marker: LineMarker, size: number, { tip, angle }: RouteEnd): Point[] {
    if (marker === 'none')
        return [];

    const { length, halfWidth } = MARKER_DIMENSIONS[marker];
    const scale = size / 100;
    const cos = Math.cos((angle * Math.PI) / 180) * scale;
    const sin = Math.sin((angle * Math.PI) / 180) * scale;
    const corners = [[0, -halfWidth], [0, halfWidth], [-length, -halfWidth], [-length, halfWidth]];
    return corners.map(([x, y]) => ({ x: tip.x + x * cos - y * sin, y: tip.y + x * sin + y * cos }));
}

/** How far a line stops short of its tip, so that it does not run through a closed marker. */
export function getMarkerInset(marker: LineMarker, size: number): number {
    if (marker === 'none' || marker === 'arrow')
        return 0;

    return (MARKER_DIMENSIONS[marker].length * size) / 100;
}

/** Moves the first and last points of a route inward along their segments. */
export function trimRoute(points: Point[], startInset: number, endInset: number): Point[] {
    const trimmed = [...points];

    if (trimmed.length >= 2) {
        moveToward(trimmed, 0, 1, startInset);
        moveToward(trimmed, trimmed.length - 1, trimmed.length - 2, endInset);
    }

    return trimmed;
}

function moveToward(points: Point[], index: number, towardIndex: number, distance: number): void {
    const from = points[index];
    const to = points[towardIndex];
    const length = Math.hypot(to.x - from.x, to.y - from.y);

    if (distance <= 0 || length === 0)
        return;

    const ratio = Math.min(distance, length) / length;
    points[index] = { x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio };
}

export function isFilledMarker(marker: LineMarker): boolean {
    return marker === 'triangle' || marker === 'diamond' || marker === 'circle';
}

/** Outline of a marker in its local frame, or `null` for no marker. */
export function getMarkerPath(marker: LineMarker, size: number): string | null {
    if (marker === 'none')
        return null;

    const scale = size / 100;
    const length = MARKER_DIMENSIONS[marker].length * scale;
    const halfWidth = MARKER_DIMENSIONS[marker].halfWidth * scale;

    switch (marker) {
        case 'arrow':
            return `M${-length},${-halfWidth} L0,0 L${-length},${halfWidth}`;

        case 'triangle':
        case 'hollow-triangle':
            return `M0,0 L${-length},${-halfWidth} L${-length},${halfWidth} Z`;

        case 'diamond':
        case 'hollow-diamond':
            return `M0,0 L${-length / 2},${-halfWidth} L${-length},0 L${-length / 2},${halfWidth} Z`;

        case 'circle':
        case 'hollow-circle': {
            // Two half circles through the tip and the far end.
            const radius = length / 2;
            return `M0,0 A${radius},${radius} 0 1,1 ${-length},0 A${radius},${radius} 0 1,1 0,0 Z`;
        }
    }
}

/** Places a marker's local frame at a route end. */
export function getMarkerTransform({ tip, angle }: RouteEnd): string {
    return `translate(${tip.x} ${tip.y}) rotate(${angle})`;
}

interface MarkerShapeProps extends RouteEnd {
    marker: LineMarker;
    size: number;
    /** Color of the marker, the color of its line. */
    color?: string;
}

export function MarkerShape({ marker, size, tip, angle, color = INK }: MarkerShapeProps) {
    const path = getMarkerPath(marker, size);

    if (path === null)
        return null;

    return (
        <path
            d={path}
            transform={getMarkerTransform({ tip, angle })}
            fill={isFilledMarker(marker) ? color : 'none'}
            stroke={color}
            strokeWidth={MARKER_STROKE_WIDTH}
            strokeLinejoin="miter"
        />
    );
}
