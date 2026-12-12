import { GRID_SIZE, TITLE_HEIGHT } from './constants';
import { buildNodeMap, moveItems, updateNode } from './diagram';
import { getBottom, getRight, unionRects } from './geometry';
import type { Diagram, DiagramNode, Rect } from './types';

// Keeps contained nodes inside their containers, one grid cell away from the container's edges.
// The divider of a titled box splits its body into a left and a right compartment, and a child also stays one grid
// cell away from the divider.

export const CONTAINER_MARGIN = GRID_SIZE;
/** Narrowest that a compartment gets when a child pushes the divider toward the container's edge. */
const MIN_COMPARTMENT_WIDTH = GRID_SIZE;

type Side = 'left' | 'right';

function getDividerX(container: DiagramNode): number | null {
    return container.type === 'titled-box' && container.dividerOffset !== null
        ? container.x + container.dividerOffset
        : null;
}

/** Compartment of a child, judged by which side of the divider its center lies on. */
function getSide(child: DiagramNode, dividerX: number): Side {
    return child.x + child.width / 2 < dividerX ? 'left' : 'right';
}

/**
 * Compartment of a child as it was in the reference diagram, so that a child dragged across the divider pushes the
 * divider instead of changing sides. A child that was elsewhere in the reference is judged where it is now.
 */
function getKeptSide(child: DiagramNode, container: DiagramNode, referenceMap: Map<string, DiagramNode>): Side {
    const referenceChild = referenceMap.get(child.id);
    const referenceContainer = referenceMap.get(container.id);
    const referenceDividerX = referenceContainer === undefined ? null : getDividerX(referenceContainer);

    if (referenceChild !== undefined && referenceChild.parentId === container.id && referenceDividerX !== null)
        return getSide(referenceChild, referenceDividerX);

    return getSide(child, getDividerX(container)!);
}

/** Area that a child stays in: the body of a titled box or the whole box, or its compartment, less the margin. */
function getChildArea(container: DiagramNode, child: DiagramNode): Rect {
    const top = container.type === 'titled-box' ? container.y + TITLE_HEIGHT : container.y;
    const dividerX = getDividerX(container);
    let left = container.x;
    let right = getRight(container);

    if (dividerX !== null) {
        if (getSide(child, dividerX) === 'left')
            right = dividerX;
        else
            left = dividerX;
    }

    return {
        x: left + CONTAINER_MARGIN,
        y: top + CONTAINER_MARGIN,
        width: right - left - CONTAINER_MARGIN * 2,
        height: getBottom(container) - top - CONTAINER_MARGIN * 2,
    };
}

/**
 * Grows the given containers, and then their ancestors, until each one holds all of its children in its inner area.
 * Containers only grow; a container never shrinks to follow its children. Children keep the compartments that they
 * have in `reference`, the diagram before the change.
 */
export function growContainers(
    diagram: Diagram,
    containerIds: Iterable<string | null>,
    reference: Diagram = diagram,
): Diagram {
    const nodeMap = buildNodeMap(diagram);
    const pendingIds = new Set<string>();

    for (const id of containerIds) {
        let current = id;

        while (current !== null && nodeMap.has(current) && !pendingIds.has(current)) {
            pendingIds.add(current);
            current = nodeMap.get(current)!.parentId;
        }
    }

    if (pendingIds.size === 0)
        return diagram;

    // Grow the deepest containers first, so a parent sees the final size of a child container.
    const getDepth = (id: string): number => {
        let depth = 0;
        let current = nodeMap.get(id)?.parentId ?? null;

        while (current !== null) {
            depth++;
            current = nodeMap.get(current)?.parentId ?? null;
        }

        return depth;
    };
    const orderedIds = [...pendingIds].sort((a, b) => getDepth(b) - getDepth(a));
    const referenceMap = reference === diagram ? nodeMap : buildNodeMap(reference);
    let next = diagram;

    for (const id of orderedIds)
        next = growContainer(next, id, referenceMap);

    return next;
}

/**
 * Grows one container around its children. A child that reaches the divider pushes the divider away, and the
 * divider in turn pushes the children of the other compartment when it reaches them.
 */
function growContainer(diagram: Diagram, id: string, referenceMap: Map<string, DiagramNode>): Diagram {
    const container = diagram.nodes.find((node) => node.id === id)!;
    const children = diagram.nodes.filter((node) => node.parentId === id);

    if (children.length === 0)
        return diagram;

    let next = diagram;
    let dividerX = getDividerX(container);

    if (dividerX !== null) {
        const leftChildren = children.filter((child) => getKeptSide(child, container, referenceMap) === 'left');
        const rightChildren = children.filter((child) => !leftChildren.includes(child));
        const leftBounds = unionRects(leftChildren);
        const rightBounds = unionRects(rightChildren);
        const minDividerX = leftBounds === null ? -Infinity : getRight(leftBounds) + CONTAINER_MARGIN;
        const maxDividerX = rightBounds === null ? Infinity : rightBounds.x - CONTAINER_MARGIN;
        const getIds = (nodes: DiagramNode[]): string[] => nodes.map((node) => node.id);

        if (dividerX < minDividerX) {
            dividerX = minDividerX;

            if (dividerX > maxDividerX)
                next = moveItems(next, getIds(rightChildren), [], dividerX - maxDividerX, 0);
        } else if (dividerX > maxDividerX) {
            dividerX = maxDividerX;

            if (dividerX < minDividerX)
                next = moveItems(next, getIds(leftChildren), [], dividerX - minDividerX, 0);
        }
    }

    const bounds = unionRects(next.nodes.filter((node) => node.parentId === id))!;
    const titleHeight = container.type === 'titled-box' ? TITLE_HEIGHT : 0;
    let left = Math.min(container.x, bounds.x - CONTAINER_MARGIN);
    let right = Math.max(getRight(container), getRight(bounds) + CONTAINER_MARGIN);
    const top = Math.min(container.y, bounds.y - CONTAINER_MARGIN - titleHeight);
    const bottom = Math.max(getBottom(container), getBottom(bounds) + CONTAINER_MARGIN);

    if (dividerX !== null) {
        left = Math.min(left, dividerX - MIN_COMPARTMENT_WIDTH);
        right = Math.max(right, dividerX + MIN_COMPARTMENT_WIDTH);
    }

    // The divider keeps its place on the canvas unless a child pushed it.
    const dividerOffset = dividerX === null ? container.dividerOffset : dividerX - left;
    const isUnchanged = left === container.x
        && top === container.y
        && right === getRight(container)
        && bottom === getBottom(container)
        && dividerOffset === container.dividerOffset;

    if (isUnchanged)
        return next;

    return updateNode(next, id, { x: left, y: top, width: right - left, height: bottom - top, dividerOffset });
}

/** Grows the containers of the given nodes so that they hold those nodes. */
export function growParentsOf(diagram: Diagram, nodeIds: Iterable<string>, reference: Diagram = diagram): Diagram {
    const nodeMap = buildNodeMap(diagram);
    return growContainers(diagram, [...nodeIds].map((id) => nodeMap.get(id)?.parentId ?? null), reference);
}

/**
 * Moves each node, with its descendants, into its container's inner area, or into the compartment that its center
 * lies in. A node too large for that area is aligned to the area's top left corner, and the container grows to hold
 * it.
 */
export function settleIntoContainers(diagram: Diagram, nodeIds: Iterable<string>): Diagram {
    let next = diagram;

    for (const id of nodeIds) {
        const nodeMap = buildNodeMap(next);
        const node = nodeMap.get(id);
        const container = node === undefined || node.parentId === null ? undefined : nodeMap.get(node.parentId);

        if (node === undefined || container === undefined)
            continue;

        const area = getChildArea(container, node);
        const dx = getShiftInto(node.x, node.width, area.x, area.width);
        const dy = getShiftInto(node.y, node.height, area.y, area.height);
        next = moveItems(next, [id], [], dx, dy);
    }

    // Judge compartments where the nodes were dropped: a wide node aligned to its compartment's start may reach
    // past the divider.
    return growParentsOf(next, nodeIds, diagram);
}

/** Shift that brings a span inside an area, or that aligns it to the area's start when it is too long to fit. */
function getShiftInto(start: number, length: number, areaStart: number, areaLength: number): number {
    if (length > areaLength || start < areaStart)
        return areaStart - start;

    return Math.min(0, areaStart + areaLength - (start + length));
}
