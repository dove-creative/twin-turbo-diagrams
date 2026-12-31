// In-memory diagram model. All coordinates are absolute canvas coordinates.

/**
 * `ellipse`, `diamond` and `arrow` are figures: shapes with text, such as the attributes and relationships of an
 * entity-relationship diagram, or a block arrow. An `image` is a picture on its own. `start`, `end` and `choice` are marks: symbols where
 * a flow, such as a state diagram, starts, ends and branches.
 */
export type NodeType = 'box' | 'ellipse' | 'diamond' | 'arrow' | 'text' | 'image' | 'start' | 'end' | 'choice';

/** What sets a block arrow apart from one that points right in the default shape. */
export interface ArrowShape {
    /** Degrees clockwise from an arrow that points right. */
    rotation?: number;
    /** Size along the arrow and across it. Only an arrow at no right angle has them, as others fill their node. */
    length?: number;
    breadth?: number;
    /** Length of the head, in percent of the breadth. */
    head?: number;
    /** Thickness of the shaft, in percent of the breadth. */
    shaft?: number;
}

/** A cell of a node's grid, named by the row and column of its top left. */
export interface CellRef {
    row: number;
    column: number;
}

export type TextAlign = 'left' | 'center' | 'right';
export type VerticalAlign = 'top' | 'middle' | 'bottom';

/** Character styles of a piece of text. */
export interface TextStyle {
    bold: boolean;
    italic: boolean;
    underline: boolean;
    /** Text color as `#rrggbb`. */
    color: string;
}

/** A piece of a cell's text in one style. */
export interface TextRun extends TextStyle {
    text: string;
}

/** How a picture fills a cell of other proportions: whole within the cell, or over all of it with its edges cut. */
export type PictureFit = 'contain' | 'cover';

/** A picture, which stays in a file of its own beside the document. */
export interface Picture {
    /** Path of the file from the folder of the document, with forward slashes. */
    path: string;
    fit: PictureFit;
}

/**
 * One cell of a node's grid. A cell may span several rows and columns, which is how cells are merged.
 * Its text styles hold for the whole text.
 */
export interface GridCell extends CellRef, TextStyle {
    rowSpan: number;
    columnSpan: number;
    /** Plain text of the cell. */
    text: string;
    /**
     * Pieces of the text in different styles, which join to `text`. Adjacent pieces differ in style. Without them,
     * the whole text has the cell's styles.
     */
    runs?: TextRun[];
    align: TextAlign;
    verticalAlign: VerticalAlign;
    /** Size of the text in pixels. */
    fontSize: number;
    /** Height of a line of text, in percent of the default line height for the text's size. */
    lineSpacing: number;
    /** Background color as `#rrggbb`, or `none` for a transparent background. */
    fill: string;
    /** Picture over the background and under the text and the children. */
    picture?: Picture;
    /**
     * Space that a cell of a box keeps between its left and right edges, or its top and bottom edges, and its children,
     * in pixels. The cell follows its children to keep it. Without it, the children keep at least one grid step, and
     * the cell may be larger. Text keeps its own distance either way.
     */
    paddingX?: number;
    paddingY?: number;
    /** Dashed border. A line between a dashed and a solid cell is solid. */
    dashed: boolean;
}

/**
 * A box is a grid of cells: a plain box has one cell, and a titled box has a title row above its body row.
 * A text node and a figure always have one cell, the only cell of an image holds its picture, and that of a mark stays
 * empty.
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
    /**
     * Whether the user set the size of a text node. Its text then wraps in the node's width, while the size of other
     * text nodes follows their text.
     */
    fixedSize?: boolean;
    /** Angle and shape of an `arrow`. */
    arrow?: ArrowShape;
    /** Distances of the lines between columns from the left edge, in increasing order. */
    columnLines: number[];
    /** Distances of the lines between rows from the top edge, in increasing order. */
    rowLines: number[];
    /** Cells that cover the grid without overlapping, in reading order. */
    cells: GridCell[];
    /** Short memo of what the node is, in Markdown. */
    summary: string;
    /** Memo that explains the node at length, in Markdown. */
    detail: string;
    link: string;
}

/** Memo of a node, a line or a whole document, in Markdown. */
export type Memo = Pick<DiagramNode, 'summary' | 'detail'>;

/** What a memo belongs to: a node or a line of the active page, or the whole document for `null`. */
export type MemoOwner = { kind: 'node' | 'line'; id: string } | null;

/**
 * The markers from `one` on tell how many entities take part in a relationship, as in crow's foot notation: a bar for
 * one, a circle for zero and a crow's foot for many.
 */
export type LineMarker =
    | 'none'
    | 'arrow'
    | 'triangle'
    | 'hollow-triangle'
    | 'diamond'
    | 'hollow-diamond'
    | 'circle'
    | 'hollow-circle'
    | 'one'
    | 'exactly-one'
    | 'many'
    | 'zero-or-one'
    | 'one-or-many'
    | 'zero-or-many';

export type LineSide = 'top' | 'right' | 'bottom' | 'left';

export interface LineEnd {
    /** Attached node, or `null` for a free end. */
    nodeId: string | null;
    /**
     * Position of a free end. For an attached end, the point it was attached at, which picks its cell when it records
     * none.
     */
    x: number;
    y: number;
    /**
     * Cell of the attached node that the end attaches to, one on the node's outline. Ends read from a file or attached
     * in the editor always record it.
     */
    cell?: CellRef;
    /** Side of the attached cell that the end stays on. Without it, the route picks among the cell's outer sides. */
    side?: LineSide;
    /**
     * Where on `side` the end stays: the distance from the left or top end of the cell's part of that side. Without
     * it, the end stays at the middle. Figures and marks take lines only at the middle, so they ignore it.
     */
    position?: number;
}

/** Where a label stands along its line. */
export type LabelPlace = 'start' | 'middle' | 'end';

/** A label of a line, named by its place. */
export interface LabelRef {
    lineId: string;
    place: LabelPlace;
}

/** Plain text beside a line, in the color of the line. */
export interface LineLabel {
    text: string;
    /** Distance from the place that the label finds by itself, once the user dragged it away from there. */
    offset?: Point;
}

export interface DiagramLine extends Memo {
    id: string;
    start: LineEnd;
    end: LineEnd;
    /** Labels by place. A place without a label has no entry, and a line without labels has no record. */
    labels?: Partial<Record<LabelPlace, LineLabel>>;
    startMarker: LineMarker;
    endMarker: LineMarker;
    /** Size of both end markers, in percent of the default size. */
    markerSize: number;
    dashed: boolean;
    /** Whether the line is drawn as two parallel strokes. */
    double: boolean;
    /** Color of the line and its end markers as `#rrggbb`. */
    color: string;
    /** Whether the line runs straight from end to end, at any angle, instead of along the axes. */
    straight: boolean;
    /**
     * Route from start to end that the user shaped by moving its segments. Its middle segments keep their place
     * and its end segments follow the attached boxes. Without it, the route is automatic. A straight line has none.
     */
    manualRoute?: Point[];
}

/** Look of a line apart from the places of its ends and its segments. */
export type LineStyle = Pick<
    DiagramLine,
    'startMarker' | 'endMarker' | 'markerSize' | 'dashed' | 'double' | 'color' | 'straight'
>;

/** Optional source paper settings for interchange. They never constrain the canvas. */
export interface Paper {
    width: number;
    height: number;
    scale: number;
    visible: boolean;
}

/** One canvas of a document. */
export interface Diagram {
    paper?: Paper;
    /** Nodes in stacking order. Among siblings, a later node is drawn above an earlier one. */
    nodes: DiagramNode[];
    lines: DiagramLine[];
}

/** A named canvas of a document. Node and line ids are unique within a page. */
export interface DiagramPage {
    id: string;
    name: string;
    diagram: Diagram;
}

/** Content of a file. Its memo tells what the whole file is about. */
export interface DiagramDocument extends Memo {
    /** Pages in tab order. A document has at least one page. */
    pages: DiagramPage[];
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
