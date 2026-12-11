import { memo } from 'react';
import type { DiagramLine, Point } from '../model/types';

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
            <defs>
                <marker
                    id="line-arrowhead"
                    viewBox="0 0 12 12"
                    refX="11"
                    refY="6"
                    markerWidth="12"
                    markerHeight="12"
                    markerUnits="userSpaceOnUse"
                    orient="auto"
                >
                    <path d="M1,1 L11,6 L1,11" fill="none" stroke="#111" strokeWidth="1.2" />
                </marker>
            </defs>
            {lines.map((line) => (
                <polyline
                    key={line.id}
                    points={formatPoints(routes.get(line.id) ?? [])}
                    fill="none"
                    stroke="#111"
                    strokeWidth={1}
                    strokeLinejoin="round"
                    strokeDasharray={line.dashed ? '6 4' : undefined}
                    markerEnd={line.arrowhead ? 'url(#line-arrowhead)' : undefined}
                />
            ))}
        </svg>
    );
});
