// In-memory diagram model. All coordinates are absolute canvas coordinates.

export type NodeType = 'box' | 'text';

/** A cell of a node's grid, named by the row and column of its top left. */
export interface CellRef {
    row: number;
    column: number;
}

/** One cell of a node's grid. A cell may span several rows and columns, which is how cells are merged. */
export interface GridCell extends CellRef {
    rowSpan: number;
    columnSpan: number;
    text: string;
    bold: boolean;
    underline: boolean;
    /** Background color as `#rrggbb`, or `none` for a transparent background. */
    fill: string;
    /** Dashed border. A line between a dashed and a solid cell is solid. */
    dashed: boolean;
}

/**
 * A box is a grid of cells: a plain box has one cell, and a titled box has a title row above its body row.
 * A text node always has one cell.
 */
export interface DiagramNode {
    id: string;
    type: NodeType;
    parentId: string | null;
    /** Cell of the container that holds this node. Without it, the cell under the node's center holds it. */
    parentCell?: CellRef;
    x: number;
    y: number;
    width: number;
    height: number;
    /** Distances of the lines between columns from the left edge, in increasing order. */
    columnLines: number[];
    /** Distances of the lines between rows from the top edge, in increasing order. */
    rowLines: number[];
    /** Cells that cover the grid without overlapping, in reading order. */
    cells: GridCell[];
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
