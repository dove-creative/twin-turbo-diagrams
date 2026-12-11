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
    memo: string;
    link: string;
}

export interface LineEnd {
    /** Attached node, or `null` for a free end. */
    nodeId: string | null;
    /** Position of a free end. */
    x: number;
    y: number;
}

export interface DiagramLine {
    id: string;
    start: LineEnd;
    end: LineEnd;
    arrowhead: boolean;
    dashed: boolean;
}

export interface Diagram {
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
