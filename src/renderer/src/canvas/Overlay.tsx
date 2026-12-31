import { isSlantedArrow } from '../model/blockArrow';
import { findCellIndex, getCellRect, getRangeRect, type CellRange } from '../model/grid';
import { isMark } from '../model/marks';
import type { CellRef, DiagramLine, DiagramNode, Point, Rect } from '../model/types';
import type { Selection, Viewport } from '../store/editorStore';
import { getCellOffset, type GridSlide } from '../store/gridSlide';
import {
    getAnchorKey,
    getAnchorPoint,
    getAnchorPoints,
    getArrowFrameCorners,
    getArrowHandles,
    getConnectionHandlePoints,
    getGridEditNode,
    getGridLineSegments,
    getResizeHandles,
    getSegmentHandlePoints,
    getShapedLine,
    hasResizeHandles,
    toScreen,
    toScreenRect,
    type AnchorRef,
} from './canvasGeometry';
import { formatPoints } from './LinesLayer';

export interface OverlayState {
    marquee: Rect | null;
    /** Container that receives a drop, or node that a dragged line end attaches to. */
    highlightId: string | null;
    /** Cell of that container that receives a picture, or `null` for the whole node. */
    highlightCell: CellRef | null;
    /** Node whose side anchors show while a line end is dragged. */
    anchorNodeId: string | null;
    /** Place on a side that the dragged line end stays on, or `null` for an automatic side. */
    anchor: AnchorRef | null;
}

export const EMPTY_OVERLAY: OverlayState = {
    marquee: null,
    highlightId: null,
    highlightCell: null,
    anchorNodeId: null,
    anchor: null,
};

interface OverlayProps {
    nodeMap: ReadonlyMap<string, DiagramNode>;
    lines: readonly DiagramLine[];
    routes: ReadonlyMap<string, Point[]>;
    selection: Selection;
    viewport: Viewport;
    overlay: OverlayState;
    hoveredNode: DiagramNode | null;
    /** Node whose text is being edited. */
    editingNodeId: string | null;
    showConnectionHandles: boolean;
    /** Anchor of the hovered node under the pointer, which starts a fixed line when dragged. */
    hoveredAnchor: AnchorRef | null;
    isPickingLink: boolean;
    /** Selected block of cells of the only selected box. */
    cellRange: CellRange | null;
    /** Cells that are sliding to their places. The outline of the selected cells goes with them. */
    slide: GridSlide | null;
    /** Shows the buttons that add cells and the handles of the lines between cells of the selected box. */
    showsGridControls: boolean;
    /** Index of the add button under the pointer, among the buttons of the selected box. */
}

const HANDLE_SIZE = 8;
/** Half the width of the × that marks a connection anchor. */
const ANCHOR_SIZE = 4;

/** Selection and interaction feedback in screen coordinates, so it keeps its size at any zoom. */
export function Overlay(props: OverlayProps) {
    const { nodeMap, routes, selection, viewport, overlay, hoveredNode, editingNodeId } = props;
    const selectedNodes = selection.nodeIds.flatMap((id) => nodeMap.get(id) ?? []);
    const singleNode = selectedNodes.length === 1 && selection.lineIds.length === 0 ? selectedNodes[0] : null;
    const highlighted = overlay.highlightId === null ? null : nodeMap.get(overlay.highlightId) ?? null;
    const highlightedCell = highlighted === null || overlay.highlightCell === null
        ? undefined
        : highlighted.cells[findCellIndex(highlighted, overlay.highlightCell)];
    const anchorNode = overlay.anchorNodeId === null ? null : nodeMap.get(overlay.anchorNodeId) ?? null;
    const resizeHandles = selectedNodes.flatMap((node) => {
        // The editor of a text grows past the size that the handles would mark.
        if (node.type === 'text' && node.id === editingNodeId)
            return [];

        return getResizeHandles(node, selection, viewport).map(([handle, point]) => ({
            key: `${node.id}-${handle}`,
            point,
        }));
    });
    const arrowHandles = singleNode === null || singleNode.id === editingNodeId
        ? null
        : getArrowHandles(singleNode, selection, viewport);
    const gridNode = props.showsGridControls ? getGridEditNode(nodeMap, selection) : null;
    const shapedLine = getShapedLine(props.lines, selection);
    const segmentHandles = shapedLine === null
        ? []
        : getSegmentHandlePoints(routes.get(shapedLine.id) ?? [], viewport);

    // The anchors would cover a mark, so its lines start only from the handles around it.
    const showsHoverAnchors = props.showConnectionHandles && hoveredNode !== null && !isMark(hoveredNode)
        && !hasResizeHandles(hoveredNode, selection, viewport);

    // Anchors look like draw.io connection points. A circle marks the place that a dragged line end will stay on, which
    // can also lie between the anchors.
    const renderAnchors = (node: DiagramNode, active: AnchorRef | null) => {
        const activePoint = active === null ? null : toScreen(getAnchorPoint(node, active), viewport);
        return (
            <>
                {getAnchorPoints(node, viewport).map((anchor) => {
                    const { x, y } = anchor.point;
                    return (
                        <path
                            key={getAnchorKey(anchor)}
                            className="overlay-anchor"
                            d={`M${x - ANCHOR_SIZE} ${y - ANCHOR_SIZE}L${x + ANCHOR_SIZE} ${y + ANCHOR_SIZE}`
                                + `M${x - ANCHOR_SIZE} ${y + ANCHOR_SIZE}L${x + ANCHOR_SIZE} ${y - ANCHOR_SIZE}`}
                        />
                    );
                })}

                {activePoint !== null
                    && <circle className="overlay-anchor-active" cx={activePoint.x} cy={activePoint.y} r={7} />}
            </>
        );
    };

    const renderCellSelection = (node: DiagramNode, range: CellRange) => {
        const rect = getRangeRect(node, range);
        const offset = props.slide?.node === node ? getCellOffset(props.slide, range) : { x: 0, y: 0 };
        return renderRect({ ...rect, x: rect.x + offset.x, y: rect.y + offset.y }, 'overlay-cell-selection');
    };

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
            {selectedNodes.map((node) => isSlantedArrow(node)
                ? (
                    <polygon
                        key={node.id}
                        className="overlay-selection"
                        points={formatPoints(getArrowFrameCorners(node).map((point) => toScreen(point, viewport)))}
                    />
                )
                : renderRect(node, 'overlay-selection', node.id))}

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

            {segmentHandles.map(([index, point]) => (
                <circle key={`segment-${index}`} className="overlay-segment-handle" cx={point.x} cy={point.y} r={4} />
            ))}

            {resizeHandles.map(({ key, point }) => {
                const screen = toScreen(point, viewport);
                return (
                    <rect
                        key={key}
                        className="overlay-handle"
                        x={screen.x - HANDLE_SIZE / 2}
                        y={screen.y - HANDLE_SIZE / 2}
                        width={HANDLE_SIZE}
                        height={HANDLE_SIZE}
                    />
                );
            })}

            {arrowHandles !== null && (
                <>
                    <line
                        className="overlay-turn-line"
                        x1={arrowHandles.turnBase.x}
                        y1={arrowHandles.turnBase.y}
                        x2={arrowHandles.turn.x}
                        y2={arrowHandles.turn.y}
                    />
                    <circle className="overlay-handle" cx={arrowHandles.turn.x} cy={arrowHandles.turn.y} r={5} />
                    <circle
                        className="overlay-shape-handle"
                        cx={arrowHandles.shape.x}
                        cy={arrowHandles.shape.y}
                        r={5}
                    />
                </>
            )}

            {singleNode !== null && props.cellRange !== null
                && renderCellSelection(singleNode, props.cellRange)}

            {gridNode !== null && getGridLineSegments(gridNode).map((segment) => {
                const from = toScreen(segment.from, viewport);
                const to = toScreen(segment.to, viewport);
                const isColumn = segment.axis === 'column';

                // Short segments get no handle, so that the handle does not cover the cell.
                if (Math.hypot(to.x - from.x, to.y - from.y) < 30)
                    return null;

                return (
                    <rect
                        key={`${segment.axis}-${segment.index}-${from.x}-${from.y}`}
                        className="overlay-grid-handle"
                        x={(from.x + to.x) / 2 - (isColumn ? 3 : 10)}
                        y={(from.y + to.y) / 2 - (isColumn ? 10 : 3)}
                        width={isColumn ? 6 : 20}
                        height={isColumn ? 20 : 6}
                        rx={3}
                    />
                );
            })}

            {highlighted !== null && renderRect(
                highlightedCell === undefined ? highlighted : getCellRect(highlighted, highlightedCell),
                'overlay-highlight',
            )}

            {anchorNode !== null && renderAnchors(anchorNode, overlay.anchor)}

            {props.isPickingLink && hoveredNode !== null && renderRect(hoveredNode, 'overlay-link-target')}

            {props.showConnectionHandles && hoveredNode !== null && getConnectionHandlePoints(hoveredNode, viewport)
                .map((handle) => (
                    <circle
                        key={getAnchorKey(handle)}
                        className="overlay-connection-handle"
                        cx={handle.point.x}
                        cy={handle.point.y}
                        r={5}
                    />
                ))}

            {showsHoverAnchors && renderAnchors(hoveredNode, props.hoveredAnchor)}

            {overlay.marquee !== null && renderRect(overlay.marquee, 'overlay-marquee')}
        </svg>
    );
}
