import { memo } from 'react';
import type { DiagramLine, Point } from '../model/types';
import { getMarkerInset, getRouteEnd, MarkerShape, trimRoute } from './lineMarkers';

interface LinesLayerProps {
    lines: DiagramLine[];
    routes: ReadonlyMap<string, Point[]>;
}

export function formatPoints(points: Point[]): string {
    return points.map((point) => `${point.x},${point.y}`).join(' ');
}

/** Lines in canvas coordinates, drawn above every node. */
export const LinesLayer = memo(function LinesLayer({ lines, routes }: LinesLayerProps) {
    return (
        <svg className="canvas-lines" width="1" height="1">
            {lines.map((line) => {
                const route = routes.get(line.id) ?? [];
                const start = getRouteEnd(route, 'start');
                const end = getRouteEnd(route, 'end');
                const points = trimRoute(
                    route,
                    start === null ? 0 : getMarkerInset(line.startMarker, line.markerSize),
                    end === null ? 0 : getMarkerInset(line.endMarker, line.markerSize),
                );

                return (
                    <g key={line.id}>
                        <polyline
                            points={formatPoints(points)}
                            fill="none"
                            stroke="#111"
                            strokeWidth={1}
                            strokeLinejoin="round"
                            strokeDasharray={line.dashed ? '6 4' : undefined}
                        />
                        {start !== null && <MarkerShape marker={line.startMarker} size={line.markerSize} {...start} />}
                        {end !== null && <MarkerShape marker={line.endMarker} size={line.markerSize} {...end} />}
                    </g>
                );
            })}
        </svg>
    );
});
