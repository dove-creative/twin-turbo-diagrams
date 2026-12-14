import { memo } from 'react';
import type { DiagramLine, Point } from '../model/types';
import { getMarkerInset, getRouteEnd, MarkerShape, trimRoute, type RouteEnd } from './lineMarkers';

export const LINE_DASH_ARRAY = '6 4';

interface LinesLayerProps {
    lines: DiagramLine[];
    routes: ReadonlyMap<string, Point[]>;
}

export interface LineShape {
    /** Points of the stroke, which stops short of closed end markers. */
    points: Point[];
    start: RouteEnd | null;
    end: RouteEnd | null;
}

export function formatPoints(points: Point[]): string {
    return points.map((point) => `${point.x},${point.y}`).join(' ');
}

export function getLineShape(line: DiagramLine, route: Point[]): LineShape {
    const start = getRouteEnd(route, 'start');
    const end = getRouteEnd(route, 'end');
    const points = trimRoute(
        route,
        start === null ? 0 : getMarkerInset(line.startMarker, line.markerSize),
        end === null ? 0 : getMarkerInset(line.endMarker, line.markerSize),
    );
    return { points, start, end };
}

/** Lines in canvas coordinates, drawn above every node. */
export const LinesLayer = memo(function LinesLayer({ lines, routes }: LinesLayerProps) {
    return (
        <svg className="canvas-lines" width="1" height="1">
            {lines.map((line) => {
                const { points, start, end } = getLineShape(line, routes.get(line.id) ?? []);

                return (
                    <g key={line.id}>
                        <polyline
                            points={formatPoints(points)}
                            fill="none"
                            stroke={line.color}
                            strokeWidth={1}
                            strokeLinejoin="round"
                            strokeDasharray={line.dashed ? LINE_DASH_ARRAY : undefined}
                        />
                        {start !== null && (
                            <MarkerShape
                                marker={line.startMarker}
                                size={line.markerSize}
                                color={line.color}
                                {...start}
                            />
                        )}
                        {end !== null && (
                            <MarkerShape marker={line.endMarker} size={line.markerSize} color={line.color} {...end} />
                        )}
                    </g>
                );
            })}
        </svg>
    );
});
