import { getDiamondOutline, type OutlineShape } from './figures';
import type { DiagramNode, NodeType } from './types';

// Marks: small symbols that stand for the start, the end and the choices of a flow, as in state diagrams. A mark is a
// node, so it moves, nests and takes lines as a box does, but it has no text, cells or background of its own.

export type MarkType = Extract<NodeType, 'start' | 'end' | 'choice'>;

/** One of the shapes that draw a mark. */
export interface MarkShape extends OutlineShape {
    /** Whether the shape is solid. The others are an outline around white. */
    isFilled: boolean;
}

/** Radius of the dot inside an end mark, as a share of the radius of its ring. */
const END_DOT_SHARE = 0.6;

export function isMarkType(type: NodeType): type is MarkType {
    return type === 'start' || type === 'end' || type === 'choice';
}

export function isMark(node: Pick<DiagramNode, 'type'>): boolean {
    return isMarkType(node.type);
}

/**
 * Shapes that draw a mark, from the back: a dot for the start, a ring around a dot for the end, and a diamond for a
 * choice. Outlines are one pixel wide and stay inside the node.
 */
export function getMarkShapes({ type, width, height }: DiagramNode): MarkShape[] {
    const cx = width / 2;
    const cy = height / 2;
    const ellipse = (rx: number, ry: number, isFilled: boolean): MarkShape => {
        return { tag: 'ellipse', attributes: { cx, cy, rx, ry }, isFilled };
    };

    if (type === 'start')
        return [ellipse(cx, cy, true)];

    if (type === 'choice')
        return [{ ...getDiamondOutline(width, height), isFilled: false }];

    return [ellipse(cx - 0.5, cy - 0.5, false), ellipse(cx * END_DOT_SHARE, cy * END_DOT_SHARE, true)];
}
