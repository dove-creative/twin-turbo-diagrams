// In-memory diagram model. All coordinates are absolute canvas coordinates.

export type NodeType = 'titled-box' | 'box' | 'text';

export interface DiagramNode {
    id: string;
    type: NodeType;
    parentId: string | null;
    /** Title of a titled box, or the label of a box or text. */
    text: string;
    x: number;
    y: number;
    width: number;
    height: number;
    bold: boolean;
    underline: boolean;
    dashed: boolean;
    /** Distance of the body's vertical divider from the left edge. Titled boxes only. */
    dividerOffset: number | null;
    /** Background color as `#rrggbb`, or `none` for a transparent background. A titled box uses it for its body. */
    fill: string;
    /** Background of a titled box's title row, in the same form as `fill`. */
    titleFill: string;
    memo: string;
    link: string;
}

export type LineMarker =
    | 'none'
    | 'arrow'
    | 'triangle'
    | 'hollow-triangle'
    | 'diamond'
    | 'hollow-diamond'
    | 'circle'
    | 'hollow-circle';

export type LineSide = 'top' | 'right' | 'bottom' | 'left';

export interface LineEnd {
    /** Attached node, or `null` for a free end. */
    nodeId: string | null;
    /** Position of a free end. */
    x: number;
    y: number;
    /** Side of the attached node that the end stays on. Without it, the route picks the side. */
    side?: LineSide;
}

export interface DiagramLine {
    id: string;
    start: LineEnd;
    end: LineEnd;
    startMarker: LineMarker;
    endMarker: LineMarker;
    /** Size of both end markers, in percent of the default size. */
    markerSize: number;
    dashed: boolean;
    /**
     * Route from start to end that the user shaped by moving its segments. Its middle segments keep their place
     * and its end segments follow the attached boxes. Without it, the route is automatic.
     */
    manualRoute?: Point[];
}

/** Optional source paper settings for interchange. They never constrain the canvas. */
export interface DiagramPage {
    width: number;
    height: number;
    scale: number;
    visible: boolean;
}

export interface Diagram {
    page?: DiagramPage;
    /** Nodes in stacking order. Among siblings, a later node is drawn above an earlier one. */
    nodes: DiagramNode[];
    lines: DiagramLine[];
}

export interface Point {
    x: number;
    y: number;
}

export interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
}
