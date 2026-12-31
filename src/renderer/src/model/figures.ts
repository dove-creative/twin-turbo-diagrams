import { getArrowOutlinePoints } from './blockArrow';
import type { DiagramNode, NodeType } from './types';

// Figures: ellipses, diamonds and block arrows with text, such as the attributes and relationships of an
// entity-relationship diagram.
// A figure is a node with one cell, so its text, background and border are edited as those of a box are, but it takes
// no more cells, no pictures and no nodes inside.

export type FigureType = Extract<NodeType, 'ellipse' | 'diamond' | 'arrow'>;

/** An SVG shape that follows the outline of a node, measured from the node's top left. */
export interface OutlineShape {
    tag: 'ellipse' | 'polygon';
    attributes: Record<string, string | number>;
}

export function isFigureType(type: NodeType): type is FigureType {
    return type === 'ellipse' || type === 'diamond' || type === 'arrow';
}

export function isFigure(node: Pick<DiagramNode, 'type'>): boolean {
    return isFigureType(node.type);
}

/** Outline of a figure, one pixel wide and inside the node. */
export function getFigureOutline(node: DiagramNode): OutlineShape {
    const { type, width, height } = node;

    if (type === 'arrow')
        return getArrowOutline(node);

    return type === 'ellipse' ? getEllipseOutline(width, height) : getDiamondOutline(width, height);
}

function getEllipseOutline(width: number, height: number): OutlineShape {
    const cx = width / 2;
    const cy = height / 2;
    return { tag: 'ellipse', attributes: { cx, cy, rx: Math.max(0, cx - 0.5), ry: Math.max(0, cy - 0.5) } };
}

/** A diamond whose corners reach the middle of each side of the given size with the outer edge of its outline. */
export function getDiamondOutline(width: number, height: number): OutlineShape {
    const cx = width / 2;
    const cy = height / 2;
    // The middle of the outline runs half a pixel inside the sides, which moves the corners in by the same share.
    const distanceToSide = (cx * cy) / Math.hypot(cx, cy);
    const share = Math.max(0, 1 - 0.5 / distanceToSide);
    const corners = [[0, -cy], [cx, 0], [0, cy], [-cx, 0]];
    const points = corners
        .map(([x, y]) => [cx + x * share, cy + y * share].map((value) => Number(value.toFixed(2))).join())
        .join(' ');
    return { tag: 'polygon', attributes: { points } };
}

function getArrowOutline(node: DiagramNode): OutlineShape {
    const points = getArrowOutlinePoints(node)
        .map(({ x, y }) => [x, y].map((value) => Number(value.toFixed(2))).join())
        .join(' ');
    return { tag: 'polygon', attributes: { points } };
}
