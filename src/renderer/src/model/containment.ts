import { GRID_SIZE, MIN_CELL_SIZE } from './constants';
import { buildNodeMap, collectWithDescendants, getAncestorIds, moveItems, updateNode, updateNodes } from './diagram';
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
import type { Diagram, DiagramLine, DiagramNode, GridCell, Point, Rect } from './types';

// Keeps contained nodes inside the cells of their containers, one grid step away from the cell's edges.
// A child that reaches an edge between cells pushes that edge, and the edge in turn pushes the children of the cell
// on its other side.

export const CONTAINER_MARGIN = GRID_SIZE;

/** Distance that the children of a cell keep from its edges along an axis. */
export function getCellMargin(cell: GridCell, axis: 'x' | 'y'): number {
    return (axis === 'x' ? cell.paddingX : cell.paddingY) ?? CONTAINER_MARGIN;
}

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
 * cells that they have in `reference`, the diagram before the change. `ignoredIds` are children that count for no
 * container, as they are leaving, and `withAncestors` tells whether the containers around the given ones grow too.
 */
export function growContainers(
    diagram: Diagram,
    containerIds: Iterable<string | null>,
    reference: Diagram = diagram,
    ignoredIds: ReadonlySet<string> = new Set(),
    withAncestors = true,
): Diagram {
    const nodeMap = buildNodeMap(diagram);
    const pendingIds = new Set<string>();

    for (const id of containerIds) {
        let current = id;

        while (current !== null && nodeMap.has(current) && !pendingIds.has(current)) {
            pendingIds.add(current);
            current = withAncestors ? nodeMap.get(current)!.parentId : null;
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
        next = growContainer(next, id, referenceMap, ignoredIds);

    return next;
}

/** Grows one container around its children, moving the edges between its cells and the children they push. */
function growContainer(
    diagram: Diagram,
    id: string,
    referenceMap: Map<string, DiagramNode>,
    ignoredIds: ReadonlySet<string>,
): Diagram {
    const container = diagram.nodes.find((node) => node.id === id)!;
    const children = diagram.nodes.filter((node) => node.parentId === id && !ignoredIds.has(node.id));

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

        // A cell that keeps a padding pushes no edge here, since that would take room from the cells beside it.
        // `keepPadding` moves them as a whole.
        const [marginX, marginY] = [getCellMargin(cell, 'x'), getCellMargin(cell, 'y')];
        groupChildren.push(members);
        xGroups.push({
            start: cell.column,
            end: cell.column + cell.columnSpan,
            low: cell.paddingX === undefined ? bounds.x - marginX : Infinity,
            high: cell.paddingX === undefined ? getRight(bounds) + marginX : -Infinity,
            shift: 0,
        });
        yGroups.push({
            start: cell.row,
            end: cell.row + cell.rowSpan,
            low: cell.paddingY === undefined ? bounds.y - marginY : Infinity,
            high: cell.paddingY === undefined ? getBottom(bounds) + marginY : -Infinity,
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
    const cell = container.cells[cellIndex];
    const rect = getCellRect(container, cell);
    const [marginX, marginY] = [getCellMargin(cell, 'x'), getCellMargin(cell, 'y')];
    return {
        x: rect.x + marginX,
        y: rect.y + marginY,
        width: rect.width - marginX * 2,
        height: rect.height - marginY * 2,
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
    const { paddingX, paddingY } = container.cells[cellIndex];
    // The inner area of a cell that keeps a padding is just as large as the children in it, so nodes that join them stay
    // where they are, and the cell follows.
    const joinsOthers = (paddingX !== undefined || paddingY !== undefined) && diagram.nodes.some((node) => {
        return node.parentId === container.id && !nodeIds.includes(node.id)
            && getChildCellIndex(container, node) === cellIndex;
    });
    const dx = joinsOthers && paddingX !== undefined ? 0 : getShiftInto(bounds.x, bounds.width, area.x, area.width);
    const dy = joinsOthers && paddingY !== undefined ? 0 : getShiftInto(bounds.y, bounds.height, area.y, area.height);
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

// Padding

/** Children of a cell along one axis, and the padding that the cell keeps there, if it has one. */
interface PaddedCell {
    start: number;
    end: number;
    low: number;
    high: number;
    padding: number | undefined;
}

/**
 * Fits the edges along one axis to the padding of its cells, from the first edge, which stays. Where a cell with a
 * padding ends, the edge lies right at the padding, or as far as the other cells that end there need. The bands of the
 * other cells keep their size. Gives how far each edge and the children of each cell move.
 */
function fitPadding(edges: number[], cells: PaddedCell[]): { edges: number[]; children: number[] } {
    const moves = edges.map(() => 0);
    const childMoves = cells.map(() => 0);

    for (let edge = 1; edge < edges.length; edge++) {
        const current = edges[edge] + moves[edge - 1];
        let needed = -Infinity;
        let isKept = false;

        for (const [index, { start, end, low, high, padding }] of cells.entries()) {
            if (end !== edge)
                continue;

            const gap = low - edges[start];
            const inner = padding === undefined ? Math.max(0, CONTAINER_MARGIN - gap) : padding - gap;
            childMoves[index] = moves[start] + inner;
            needed = Math.max(needed, high + childMoves[index] + (padding ?? CONTAINER_MARGIN));
            isKept ||= padding !== undefined;
        }

        const next = isKept
            ? Math.max(needed, edges[edge - 1] + moves[edge - 1] + MIN_CELL_SIZE)
            : Math.max(current, needed);
        moves[edge] = next - edges[edge];
    }

    return { edges: moves, children: childMoves };
}

/**
 * Fits a box to the padding of its cells. The children in the cell that `getAnchor` picks stay where they are and the box
 * moves around them. Without one, the sides that did not move since `frame` stay, or the top left corner when it is
 * the box itself. `ignoredIds` are children that are leaving. `isReframed` tells that the sides of the box moved before,
 * so that line ends beyond them go back in place.
 */
function fitBox(
    diagram: Diagram,
    node: DiagramNode,
    ignoredIds: ReadonlySet<string>,
    getAnchor: ((members: Map<number, DiagramNode[]>) => number | null) | null,
    frame: Rect = node,
    isReframed = false,
): Diagram {
    const members = new Map<number, DiagramNode[]>();

    for (const child of diagram.nodes) {
        if (child.parentId === node.id && !ignoredIds.has(child.id)) {
            const index = getChildCellIndex(node, child);
            members.set(index, [...members.get(index) ?? [], child]);
        }
    }

    const cellIndexes = [...members.keys()];
    const anchor = cellIndexes.indexOf(getAnchor?.(members) ?? -1);
    const bounds = cellIndexes.map((index) => unionRects(members.get(index)!)!);
    const xs = getColumnEdges(node);
    const ys = getRowEdges(node);
    const fit = (
        edges: number[],
        cells: PaddedCell[],
        [first, last]: [number, number],
    ): { edges: number[]; children: number[]; shift: number } => {
        if (cells.every(({ padding }) => padding === undefined))
            return { edges: edges.map(() => 0), children: cells.map(() => 0), shift: 0 };

        const fitted = fitPadding(edges, cells);

        if (anchor >= 0)
            return { ...fitted, shift: -fitted.children[anchor] };

        const end = edges[edges.length - 1];
        const fittedEnd = end + fitted.edges[edges.length - 1];
        const isStartMoved = Math.abs(edges[0] - first) > 0.001;
        const isEndMoved = Math.abs(end - last) > 0.001;

        // A dragged side gives way, and the opposite one stays. When both moved, the middle does.
        if (isStartMoved && isEndMoved)
            return { ...fitted, shift: (first + last - edges[0] - fittedEnd) / 2 };

        return { ...fitted, shift: isStartMoved ? last - fittedEnd : first - edges[0] };
    };
    const x = fit(xs, cellIndexes.map((index, item) => {
        const { column, columnSpan, paddingX } = node.cells[index];
        const { x: low } = bounds[item];
        return { start: column, end: column + columnSpan, low, high: getRight(bounds[item]), padding: paddingX };
    }), [frame.x, getRight(frame)]);
    const y = fit(ys, cellIndexes.map((index, item) => {
        const { row, rowSpan, paddingY } = node.cells[index];
        const { y: low } = bounds[item];
        return { start: row, end: row + rowSpan, low, high: getBottom(bounds[item]), padding: paddingY };
    }), [frame.y, getBottom(frame)]);
    const moves = [...x.edges, ...x.children, x.shift, ...y.edges, ...y.children, y.shift];

    if (moves.every((move) => Math.abs(move) < 0.001))
        return diagram;

    let next = diagram;

    for (const [item, index] of cellIndexes.entries()) {
        const ids = members.get(index)!.map(({ id }) => id);
        next = moveItems(next, ids, [], x.children[item] + x.shift, y.children[item] + y.shift);
    }

    const patch = {
        x: node.x + x.shift,
        y: node.y + y.shift,
        width: node.width + x.edges[xs.length - 1],
        height: node.height + y.edges[ys.length - 1],
        columnLines: node.columnLines.map((line, index) => line + x.edges[index + 1]),
        rowLines: node.rowLines.map((line, index) => line + y.edges[index + 1]),
    };
    return keepEndPlaces(updateNode(next, node.id, patch), node, { ...node, ...patch }, isReframed);
}

/** Whether a cell keeps a padding, which makes it follow its children. */
function keepsPadding(cell: GridCell): boolean {
    return cell.paddingX !== undefined || cell.paddingY !== undefined;
}

/** What a change does to the nodes, which the diagram alone does not tell. */
export interface PaddingContext {
    /** Nodes that a drag is taking out of their containers. */
    leavingIds?: ReadonlySet<string>;
    /** Boxes that stay as they are while a drag takes a child to another of their cells. */
    heldIds?: ReadonlySet<string>;
    /** Boxes whose own size or lines the user changes, which may push their children. */
    reframedIds?: ReadonlySet<string>;
}

/**
 * Fits every box whose cells keep a padding to its children, the inner boxes first, and grows the containers around
 * them. The children that changed since `reference` stay where they are, and the edges follow them. A diagram that
 * already fits comes back as it is.
 */
export function keepPadding(
    diagram: Diagram,
    reference: Diagram,
    { leavingIds = new Set(), heldIds = new Set(), reframedIds = new Set() }: PaddingContext = {},
): Diagram {
    const boxes = diagram.nodes.filter((node) => node.cells.some(keepsPadding) && !heldIds.has(node.id));

    if (boxes.length === 0)
        return diagram;

    const nodeMap = buildNodeMap(diagram);
    const referenceMap = buildNodeMap(reference);
    const depths = new Map(boxes.map(({ id }) => [id, getAncestorIds(diagram, id).size]));
    const isChanged = (child: DiagramNode): boolean => {
        const before = referenceMap.get(child.id);
        return before === undefined || before.parentId !== child.parentId || isMoved(child) || isResized(child);
    };
    const isMoved = (child: DiagramNode): boolean => {
        const before = referenceMap.get(child.id);
        return before === undefined || before.x !== child.x || before.y !== child.y;
    };
    const isResized = (child: DiagramNode): boolean => {
        const before = referenceMap.get(child.id);
        return before === undefined || before.width !== child.width || before.height !== child.height;
    };
    let next = diagram;

    for (const { id } of boxes.sort((a, b) => depths.get(b.id)! - depths.get(a.id)!)) {
        const node = next === diagram ? nodeMap.get(id)! : next.nodes.find((candidate) => candidate.id === id)!;
        const before = referenceMap.get(id);
        // The children that a change of the box itself pushed do not hold it. Those that the user resized along with it
        // do, and those that stayed.
        const isReframed = before !== undefined && (reframedIds.has(id) || before.cells.length !== node.cells.length
            || before.columnLines.length !== node.columnLines.length || before.rowLines.length !== node.rowLines.length);
        const fitted = fitBox(next, node, leavingIds, (members) => {
            const indexes = [...members.keys()].sort((a, b) => a - b);

            if (isReframed) {
                const isHolding = (child: DiagramNode): boolean => reframedIds.has(child.id) && isResized(child);
                return indexes.find((index) => members.get(index)!.some(isHolding))
                    ?? indexes.find((index) => !members.get(index)!.some(isMoved)) ?? null;
            }

            return indexes.find((index) => members.get(index)!.some(isChanged))
                ?? indexes.find((index) => keepsPadding(node.cells[index])) ?? null;
        }, isReframed ? before : node, isReframed);

        if (fitted !== next)
            next = growContainers(fitted, [node.parentId], next, leavingIds);
    }

    if (next === diagram || leavingIds.size === 0)
        return next;

    // Boxes that moved took the nodes that are leaving them along, which stay under the pointer instead.
    const leaving = collectWithDescendants(diagram, leavingIds);
    return { ...next, nodes: next.nodes.map((node) => (leaving.has(node.id) ? nodeMap.get(node.id)! : node)) };
}

/**
 * Grows boxes whose own size or lines changed around their children, fits them to the padding of their cells, and then
 * grows their containers, so that no container grows around a size that the padding takes back. A box that comes back to
 * its size gets the ends of its lines back too.
 */
export function growResizedBoxes(diagram: Diagram, ids: string[], reference: Diagram): Diagram {
    const grown = growContainers(diagram, ids, reference, new Set(), false);
    const fitted = keepPadding(grown, reference, { reframedIds: new Set(ids) });
    const next = growContainers(fitted, ids, reference);

    if (fitted === grown)
        return next;

    const nodeMap = buildNodeMap(next);
    const referenceMap = buildNodeMap(reference);
    const restoredIds = new Set(ids.filter((id) => {
        const [before, after] = [referenceMap.get(id), nodeMap.get(id)];
        return before !== undefined && after !== undefined && before.x === after.x && before.y === after.y
            && before.width === after.width && before.height === after.height
            && before.columnLines.join() === after.columnLines.join() && before.rowLines.join() === after.rowLines.join();
    }));
    const lineMap = new Map(reference.lines.map((line) => [line.id, line]));
    const isRestored = ({ nodeId }: DiagramLine['start']): boolean => nodeId !== null && restoredIds.has(nodeId);
    return {
        ...next,
        lines: next.lines.map((line) => {
            const before = lineMap.get(line.id);

            if (before === undefined || (!isRestored(line.start) && !isRestored(line.end)))
                return line;

            return {
                ...line,
                start: isRestored(line.start) ? before.start : line.start,
                end: isRestored(line.end) ? before.end : line.end,
            };
        }),
    };
}

/** Changed padding of cells in pixels, where `null` clears it. */
export type PaddingPatch = Partial<Record<'paddingX' | 'paddingY', number | null>>;

/**
 * Sets the padding of cells of a box or clears it. The children of each cell keep their arrangement, the box keeps its
 * top left corner, and its containers grow to hold it. Clearing the padding leaves the box as large as it is.
 */
export function setCellPadding(
    diagram: Diagram,
    nodeId: string,
    cellIndexes: Iterable<number>,
    patch: PaddingPatch,
): Diagram {
    const node = diagram.nodes.find((candidate) => candidate.id === nodeId);

    if (node === undefined || node.type !== 'box')
        return diagram;

    const changedIndexes = new Set(cellIndexes);
    const cells = node.cells.map((cell, index): GridCell => {
        if (!changedIndexes.has(index))
            return cell;

        const { paddingX, paddingY, ...plain } = cell;
        const values = { paddingX, paddingY, ...patch };
        return {
            ...plain,
            ...(typeof values.paddingX === 'number' ? { paddingX: values.paddingX } : {}),
            ...(typeof values.paddingY === 'number' ? { paddingY: values.paddingY } : {}),
        };
    });
    const changed = { ...node, cells };
    const next = fitBox(updateNode(diagram, nodeId, { cells }), changed, new Set(), null);
    return growParentsOf(growContainers(next, [nodeId], diagram), [nodeId], diagram);
}
