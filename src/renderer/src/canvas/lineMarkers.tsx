import type { LineMarker, Point } from '../model/types';

// End marker shapes of a line. A shape is drawn in a local frame whose tip is at the origin and which points along +x.

const INK = '#111111';
const MARKER_STROKE_WIDTH = 1.2;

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

interface MarkerShapeProps extends RouteEnd {
    marker: LineMarker;
    size: number;
}

export function MarkerShape({ marker, size, tip, angle }: MarkerShapeProps) {
    if (marker === 'none')
        return null;

    const scale = size / 100;
    const length = MARKER_DIMENSIONS[marker].length * scale;
    const halfWidth = MARKER_DIMENSIONS[marker].halfWidth * scale;
    const isFilled = marker === 'triangle' || marker === 'diamond' || marker === 'circle';
    const paint = {
        fill: isFilled ? INK : 'none',
        stroke: INK,
        strokeWidth: MARKER_STROKE_WIDTH,
        strokeLinejoin: 'miter' as const,
    };
    let shape;

    switch (marker) {
        case 'arrow':
            shape = <path d={`M${-length},${-halfWidth} L0,0 L${-length},${halfWidth}`} {...paint} />;
            break;

        case 'triangle':
        case 'hollow-triangle':
            shape = <path d={`M0,0 L${-length},${-halfWidth} L${-length},${halfWidth} Z`} {...paint} />;
            break;

        case 'diamond':
        case 'hollow-diamond':
            shape = (
                <path
                    d={`M0,0 L${-length / 2},${-halfWidth} L${-length},0 L${-length / 2},${halfWidth} Z`}
                    {...paint}
                />
            );
            break;

        case 'circle':
        case 'hollow-circle':
            shape = <circle cx={-length / 2} cy={0} r={length / 2} {...paint} />;
            break;
    }

    return <g transform={`translate(${tip.x} ${tip.y}) rotate(${angle})`}>{shape}</g>;
}
