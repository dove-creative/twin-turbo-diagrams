import type { DiagramNode, NodeType } from './types';

// Marks: small circles that stand for the start and the end of a flow, as in state diagrams. A mark is a node, so it
// moves, nests and takes lines as a box does, but it has no text, cells or background of its own.

export type MarkType = Extract<NodeType, 'start' | 'end'>;

/** An ellipse of a mark, measured from the node's top left. */
export interface MarkEllipse {
    cx: number;
    cy: number;
    rx: number;
    ry: number;
    isFilled: boolean;
}

/** Radius of the dot inside an end mark, as a share of the radius of its ring. */
const END_DOT_SHARE = 0.6;

export function isMarkType(type: NodeType): type is MarkType {
    return type === 'start' || type === 'end';
}

export function isMark(node: Pick<DiagramNode, 'type'>): boolean {
    return isMarkType(node.type);
}

/** Shapes that draw a mark, from the back: a dot for the start, and a ring around a dot for the end. */
export function getMarkEllipses({ type, width, height }: DiagramNode): MarkEllipse[] {
    const center = { cx: width / 2, cy: height / 2 };

    if (type === 'start')
        return [{ ...center, rx: width / 2, ry: height / 2, isFilled: true }];

    // The ring is one pixel wide and stays inside the node.
    return [
        { ...center, rx: width / 2 - 0.5, ry: height / 2 - 0.5, isFilled: false },
        { ...center, rx: width / 2 * END_DOT_SHARE, ry: height / 2 * END_DOT_SHARE, isFilled: true },
    ];
}
