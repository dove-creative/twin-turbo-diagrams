import { memo } from 'react';
import { LABEL_FONT_SIZE } from '../model/constants';
import { layOutLabels } from '../model/lineLabels';
import { hasMemo } from '../model/pages';
import type { DiagramLine, LabelRef, LineMarker, Point, TextAlign } from '../model/types';
import {
    getDoubleInset,
    getMarkerInset,
    getRouteEnd,
    MarkerShape,
    offsetRoute,
    trimRoute,
    type RouteEnd,
} from './lineMarkers';

export const LINE_DASH_ARRAY = '6 4';
/** Distance of each stroke of a double line from the route, as in draw.io. */
const DOUBLE_LINE_OFFSET = 2;
export const LABEL_TEXT_ANCHORS = { left: 'start', center: 'middle', right: 'end' } as const satisfies
    Record<TextAlign, string>;

/** Width of the strip along a line where pointing shows its memo, close to where a click selects the line. */
const HOVER_WIDTH = 10;

interface LinesLayerProps {
    lines: DiagramLine[];
    routes: ReadonlyMap<string, Point[]>;
    /** Label whose text is being edited, which its editor shows instead. */
    editingLabel: LabelRef | null;
}

export interface LineShape {
    /** Points of each stroke, which stops short of closed end markers. A double line has two strokes. */
    strokes: Point[][];
    start: RouteEnd | null;
    end: RouteEnd | null;
}

export function formatPoints(points: Point[]): string {
    return points.map((point) => `${point.x},${point.y}`).join(' ');
}

export function getLineShape(line: DiagramLine, route: Point[]): LineShape {
    const start = getRouteEnd(route, 'start');
    const end = getRouteEnd(route, 'end');
    const getInset = (marker: LineMarker): number => {
        return line.double
            ? getDoubleInset(marker, line.markerSize, DOUBLE_LINE_OFFSET)
            : getMarkerInset(marker, line.markerSize);
    };
    const points = trimRoute(
        route,
        start === null ? 0 : getInset(line.startMarker),
        end === null ? 0 : getInset(line.endMarker),
    );
    const strokes = line.double
        ? [offsetRoute(points, -DOUBLE_LINE_OFFSET), offsetRoute(points, DOUBLE_LINE_OFFSET)]
        : [points];
    return { strokes, start, end };
}

/** Lines in canvas coordinates, drawn above every node. */
export const LinesLayer = memo(function LinesLayer({ lines, routes, editingLabel }: LinesLayerProps) {
    return (
        <svg className="canvas-lines" width="1" height="1">
            {lines.map((line) => {
                const route = routes.get(line.id) ?? [];
                const { strokes, start, end } = getLineShape(line, route);
                const labels = layOutLabels(line, route).filter(({ place }) => {
                    return editingLabel?.lineId !== line.id || editingLabel.place !== place;
                });
                const showsMemo = hasMemo(line);

                return (
                    <g key={line.id} className={showsMemo ? 'has-memo' : undefined}>
                        {/*
                          * Pointing at the line shows its summary, or the detail when it has no summary. Nothing else
                          * on the canvas tells of the memo, since an icon on each line would clutter the diagram.
                          */}
                        {showsMemo && <title>{line.summary.trim() === '' ? line.detail : line.summary}</title>}
                        {showsMemo && (
                            <polyline
                                className="line-hover-area"
                                points={formatPoints(route)}
                                fill="none"
                                stroke="transparent"
                                strokeWidth={HOVER_WIDTH}
                            />
                        )}
                        {strokes.map((points, index) => (
                            <polyline
                                key={index}
                                points={formatPoints(points)}
                                fill="none"
                                stroke={line.color}
                                strokeWidth={1}
                                strokeLinejoin="round"
                                strokeDasharray={line.dashed ? LINE_DASH_ARRAY : undefined}
                            />
                        ))}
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
                        {labels.map(({ place, align, lines: texts }) => texts.map(({ text, x, y }, index) => (
                            <text
                                key={`${place}-${index}`}
                                className="line-label"
                                x={x}
                                y={y}
                                fontSize={LABEL_FONT_SIZE}
                                textAnchor={LABEL_TEXT_ANCHORS[align]}
                                fill={line.color}
                            >
                                {text}
                            </text>
                        )))}
                    </g>
                );
            })}
        </svg>
    );
});
