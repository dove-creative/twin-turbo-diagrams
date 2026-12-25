import { GRID_SIZE, MIN_CELL_SIZE } from './constants';
import { buildNodeMap, moveItems, updateNode, updateNodes } from './diagram';
import { containsPoint, distanceToRect, getBottom, getCenter, getRight, unionRects } from './geometry';
import {
    findCellIndex,
    getCellIndexAt,
    getCellRect,
    getChildCellIndex,
    getColumnEdges,
    getRowEdges,
    hasGrid,
    isSameCell,
} from './grid';
import { keepEndPlaces } from './lineCells';
import type { Diagram, DiagramNode, Point, Rect } from './types';

// Keeps contained nodes inside the cells of their containers, one grid step away from the cell's edges.
// A child that reaches an edge between cells pushes that edge, and the edge in turn pushes the children of the cell
// on its other side.

export const CONTAINER_MARGIN = GRID_SIZE;

/** Children of one cell along one axis: the range that the cell must cover and how far the children moved. */
interface Group {
    start: number;
    end: number;
    low: number;
    high: number;
    shift: number;
}

/**
 * Cell that holds a child. A child without a recorded cell keeps the cell that it was in within the reference
 * diagram, so that a child dragged over an edge pushes the edge instead of changing cells.
 */
function getKeptCellIndex(
    container: DiagramNode,
    child: DiagramNode,
    referenceMap: Map<string, DiagramNode>,
): number {
    if (child.parentCell !== undefined && findCellIndex(container, child.parentCell) >= 0)
        return findCellIndex(container, child.parentCell);

    const referenceChild = referenceMap.get(child.id);
    const referenceContainer = referenceMap.get(container.id);

    if (referenceChild !== undefined && referenceContainer !== undefined && referenceChild.parentId === container.id) {
        const cell = referenceContainer.cells[getChildCellIndex(referenceContainer, referenceChild)];
        const index = findCellIndex(container, cell);

        if (index >= 0)
            return index;
    }

    return getChildCellIndex(container, child);
}

/**
 * Moves the edges so that every cell covers its children, keeping each column or row at least the smallest cell
 * size. Edges pushed right or down move first, then edges pushed left or up. The outer edges only move outward.
 */
function fitEdges(edges: number[], groups: Group[]): void {
    const last = edges.length - 1;

    const shift = (group: Group, amount: number): void => {
        group.low += amount;
        group.high += amount;
        group.shift += amount;
    };

    for (let index = 1; index <= last; index++) {
        const before = edges[index];
        let value = Math.max(before, edges[index - 1] + MIN_CELL_SIZE);

        for (const group of groups) {
            if (group.end === index)
                value = Math.max(value, group.high);
        }

        edges[index] = value;

        if (value <= before || index === last)
            continue;

        for (const group of groups) {
            if (group.start === index && group.low < value)
                shift(group, value - group.low);
        }
    }

    for (let index = last - 1; index >= 0; index--) {
        const before = edges[index];
        let value = Math.min(before, edges[index + 1] - MIN_CELL_SIZE);

        for (const group of groups) {
            if (group.start === index)
                value = Math.min(value, group.low);
        }

        edges[index] = value;

        if (value >= before || index === 0)
            continue;

        for (const group of groups) {
            if (group.end === index && group.high > value)
                shift(group, value - group.high);
        }
    }
}

/**
 * Grows the given containers, and then their ancestors, until each cell holds its children in its inner area.
 * Containers only grow; a container never shrinks to follow its children. Children without a recorded cell keep the
 * cells that they have in `reference`, the diagram before the change.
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

/** Grows one container around its children, moving the edges between its cells and the children they push. */
function growContainer(diagram: Diagram, id: string, referenceMap: Map<string, DiagramNode>): Diagram {
    const container = diagram.nodes.find((node) => node.id === id)!;
    const children = diagram.nodes.filter((node) => node.parentId === id);

    if (children.length === 0)
        return diagram;

    const cellIndexes = new Map(children.map((child) => [child.id, getKeptCellIndex(container, child, referenceMap)]));
    const xGroups: Group[] = [];
    const yGroups: Group[] = [];
    const groupChildren: DiagramNode[][] = [];

    for (const [index, cell] of container.cells.entries()) {
        const members = children.filter((child) => cellIndexes.get(child.id) === index);
        const bounds = unionRects(members);

        if (bounds === null)
            continue;

        groupChildren.push(members);
        xGroups.push({
            start: cell.column,
            end: cell.column + cell.columnSpan,
            low: bounds.x - CONTAINER_MARGIN,
            high: getRight(bounds) + CONTAINER_MARGIN,
            shift: 0,
        });
        yGroups.push({
            start: cell.row,
            end: cell.row + cell.rowSpan,
            low: bounds.y - CONTAINER_MARGIN,
            high: getBottom(bounds) + CONTAINER_MARGIN,
            shift: 0,
        });
    }

    const xs = getColumnEdges(container);
    const ys = getRowEdges(container);
    fitEdges(xs, xGroups);
    fitEdges(ys, yGroups);

    let next = diagram;

    for (const [index, members] of groupChildren.entries()) {
        const dx = xGroups[index].shift;
        const dy = yGroups[index].shift;

        if (dx !== 0 || dy !== 0)
            next = moveItems(next, members.map((member) => member.id), [], dx, dy);
    }

    // Children of a grid record their cells, so that later changes keep them where they are.
    if (hasGrid(container)) {
        for (const child of children) {
            const cell = container.cells[cellIndexes.get(child.id)!];

            if (child.parentCell === undefined || !isSameCell(child.parentCell, cell))
                next = updateNode(next, child.id, { parentCell: { row: cell.row, column: cell.column } });
        }
    }

    const left = xs[0];
    const top = ys[0];
    const patch: Partial<DiagramNode> = {
        x: left,
        y: top,
        width: xs[xs.length - 1] - left,
        height: ys[ys.length - 1] - top,
        columnLines: xs.slice(1, -1).map((value) => value - left),
        rowLines: ys.slice(1, -1).map((value) => value - top),
    };
    const isUnchanged = patch.x === container.x
        && patch.y === container.y
        && patch.width === container.width
        && patch.height === container.height
        && patch.columnLines!.every((value, index) => value === container.columnLines[index])
        && patch.rowLines!.every((value, index) => value === container.rowLines[index]);

    return isUnchanged ? next : keepEndPlaces(updateNode(next, id, patch), container, { ...container, ...patch });
}

/** Grows the containers of the given nodes so that they hold those nodes. */
export function growParentsOf(diagram: Diagram, nodeIds: Iterable<string>, reference: Diagram = diagram): Diagram {
    const nodeMap = buildNodeMap(diagram);
    return growContainers(diagram, [...nodeIds].map((id) => nodeMap.get(id)?.parentId ?? null), reference);
}

/** Area that a child stays in: its cell less the margin. */
function getChildArea(container: DiagramNode, cellIndex: number): Rect {
    const rect = getCellRect(container, container.cells[cellIndex]);
    return {
        x: rect.x + CONTAINER_MARGIN,
        y: rect.y + CONTAINER_MARGIN,
        width: rect.width - CONTAINER_MARGIN * 2,
        height: rect.height - CONTAINER_MARGIN * 2,
    };
}

/**
 * Moves each node, with its descendants, into the inner area of its cell: the recorded cell, or the cell that its
 * center lies in. A node too large for that area is aligned to the area's top left corner, and the cell grows to hold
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

        next = settleIntoCell(next, container, getChildCellIndex(container, node), [node], []);
    }

    return growParentsOf(next, nodeIds);
}

/**
 * Settles nodes that were dropped together on one container. The nodes that go into the same cell move as one block,
 * so they keep their arrangement and the cell grows to hold all of them.
 *
 * Each node goes into the cell under its center. Nodes that together do not fit over the container all go into the
 * cell of the node at `point`, where the pointer dropped them. The free ends of the given lines move along when the
 * nodes stay in one block.
 */
export function settleDroppedNodes(diagram: Diagram, nodeIds: string[], lineIds: string[], point: Point): Diagram {
    const nodeMap = buildNodeMap(diagram);
    const nodes = nodeIds.map((id) => nodeMap.get(id)!);
    const bounds = unionRects(nodes);
    const container = bounds === null || nodes[0].parentId === null ? undefined : nodeMap.get(nodes[0].parentId);

    if (bounds === null || container === undefined)
        return diagram;

    const fits = bounds.width <= container.width
        && bounds.height <= container.height
        && nodes.every((node) => containsPoint(container, getCenter(node)));
    const grabbed = nodes.reduce((nearest, node) => {
        return distanceToRect(point, node) < distanceToRect(point, nearest) ? node : nearest;
    });
    const blocks = new Map<number, DiagramNode[]>();

    for (const node of nodes) {
        const cellIndex = getCellIndexAt(container, getCenter(fits ? node : grabbed));
        blocks.set(cellIndex, [...blocks.get(cellIndex) ?? [], node]);
    }

    let next = diagram;

    for (const [cellIndex, members] of blocks)
        next = settleIntoCell(next, container, cellIndex, members, blocks.size === 1 ? lineIds : []);

    return growParentsOf(next, nodeIds);
}

/**
 * Moves nodes as one block into the inner area of a cell, or to its top left corner when the block is too large for
 * it, and records the cell.
 */
function settleIntoCell(
    diagram: Diagram,
    container: DiagramNode,
    cellIndex: number,
    nodes: DiagramNode[],
    lineIds: string[],
): Diagram {
    const nodeIds = nodes.map((node) => node.id);
    const bounds = unionRects(nodes)!;
    const area = getChildArea(container, cellIndex);
    const dx = getShiftInto(bounds.x, bounds.width, area.x, area.width);
    const dy = getShiftInto(bounds.y, bounds.height, area.y, area.height);
    const moved = moveItems(diagram, nodeIds, lineIds, dx, dy);

    if (!hasGrid(container))
        return moved;

    const { row, column } = container.cells[cellIndex];
    return updateNodes(moved, nodeIds, { parentCell: { row, column } });
}

/** Shift that brings a span inside an area, or that aligns it to the area's start when it is too long to fit. */
function getShiftInto(start: number, length: number, areaStart: number, areaLength: number): number {
    if (length > areaLength || start < areaStart)
        return areaStart - start;

    return Math.min(0, areaStart + areaLength - (start + length));
}
