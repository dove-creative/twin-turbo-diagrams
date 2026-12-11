import { TITLE_HEIGHT } from '../model/constants';
import type { DiagramNode, Point, Rect } from '../model/types';
import type { Selection, Viewport } from '../store/editorStore';
import {
    getConnectionHandlePoints,
    getDividerX,
    getResizeHandlePoints,
    toScreen,
    toScreenRect,
} from './canvasGeometry';
import { formatPoints } from './LinesLayer';

export interface OverlayState {
    guideXs: number[];
    guideYs: number[];
    marquee: Rect | null;
    /** Container that receives a drop, or node that a dragged line end attaches to. */
    highlightId: string | null;
}

export const EMPTY_OVERLAY: OverlayState = { guideXs: [], guideYs: [], marquee: null, highlightId: null };

interface OverlayProps {
    nodeMap: ReadonlyMap<string, DiagramNode>;
    routes: ReadonlyMap<string, Point[]>;
    selection: Selection;
    viewport: Viewport;
    overlay: OverlayState;
    hoveredNode: DiagramNode | null;
    showConnectionHandles: boolean;
    isPickingLink: boolean;
}

const HANDLE_SIZE = 8;

/** Selection and interaction feedback in screen coordinates, so it keeps its size at any zoom. */
export function Overlay(props: OverlayProps) {
    const { nodeMap, routes, selection, viewport, overlay, hoveredNode } = props;
    const selectedNodes = selection.nodeIds.flatMap((id) => nodeMap.get(id) ?? []);
    const singleNode = selectedNodes.length === 1 && selection.lineIds.length === 0 ? selectedNodes[0] : null;
    const highlighted = overlay.highlightId === null ? null : nodeMap.get(overlay.highlightId) ?? null;
    const resizeHandles = singleNode !== null && singleNode.type !== 'text' ? getResizeHandlePoints(singleNode) : [];

    const renderRect = (rect: Rect, className: string, key?: string) => {
        const screen = toScreenRect(rect, viewport);
        return (
            <rect
                key={key}
                className={className}
                x={screen.x}
                y={screen.y}
                width={screen.width}
                height={screen.height}
            />
        );
    };

    return (
        <svg className="canvas-overlay">
            {overlay.guideXs.map((x) => {
                const screenX = toScreen({ x, y: 0 }, viewport).x;
                return <line key={`gx-${x}`} className="overlay-guide" x1={screenX} x2={screenX} y1={0} y2="100%" />;
            })}
            {overlay.guideYs.map((y) => {
                const screenY = toScreen({ x: 0, y }, viewport).y;
                return <line key={`gy-${y}`} className="overlay-guide" x1={0} x2="100%" y1={screenY} y2={screenY} />;
            })}

            {selectedNodes.map((node) => renderRect(node, 'overlay-selection', node.id))}

            {selection.lineIds.map((lineId) => {
                const points = (routes.get(lineId) ?? []).map((point) => toScreen(point, viewport));

                if (points.length === 0)
                    return null;

                const first = points[0];
                const last = points[points.length - 1];
                return (
                    <g key={lineId}>
                        <polyline className="overlay-line-selection" points={formatPoints(points)} />
                        <circle className="overlay-handle" cx={first.x} cy={first.y} r={5} />
                        <circle className="overlay-handle" cx={last.x} cy={last.y} r={5} />
                    </g>
                );
            })}

            {resizeHandles.map(([handle, point]) => {
                const screen = toScreen(point, viewport);
                return (
                    <rect
                        key={handle}
                        className="overlay-handle"
                        x={screen.x - HANDLE_SIZE / 2}
                        y={screen.y - HANDLE_SIZE / 2}
                        width={HANDLE_SIZE}
                        height={HANDLE_SIZE}
                    />
                );
            })}

            {singleNode !== null && getDividerX(singleNode) !== null && (() => {
                const top = toScreen({ x: getDividerX(singleNode)!, y: singleNode.y + TITLE_HEIGHT }, viewport);
                const bottom = toScreen({ x: 0, y: singleNode.y + singleNode.height }, viewport);
                return (
                    <rect
                        className="overlay-divider-handle"
                        x={top.x - 3}
                        y={(top.y + bottom.y) / 2 - 10}
                        width={6}
                        height={20}
                        rx={3}
                    />
                );
            })()}

            {highlighted !== null && renderRect(highlighted, 'overlay-highlight')}

            {props.isPickingLink && hoveredNode !== null && renderRect(hoveredNode, 'overlay-link-target')}

            {props.showConnectionHandles && hoveredNode !== null && getConnectionHandlePoints(hoveredNode, viewport)
                .map((point, index) => (
                    <circle key={index} className="overlay-connection-handle" cx={point.x} cy={point.y} r={5} />
                ))}

            {overlay.marquee !== null && renderRect(overlay.marquee, 'overlay-marquee')}
        </svg>
    );
}
