import { isInArrowFrame, isSlantedArrow } from './blockArrow';
import { getMessages } from '../i18n/messages';
import {
    DEFAULT_LINE_COLOR,
    DEFAULT_MARKER_SIZE,
    DEFAULT_NODE_FONT_SIZES,
    DEFAULT_NODE_SIZES,
    DEFAULT_TITLED_BOX_SIZE,
    GRID_SIZE,
    TITLE_HEIGHT,
} from './constants';
import { containsPoint, unionRects } from './geometry';
import { createCell, createSingleCell } from './grid';
import { routeLine } from './routing';
import type { Diagram, DiagramLine, DiagramNode, LineMarker, NodeType, Point } from './types';

// Pure operations on the diagram. Every function returns a new diagram and leaves its input untouched.

/** Copied nodes and lines, kept with their original ids until they are inserted. */
export interface DiagramFragment {
    nodes: DiagramNode[];
    lines: DiagramLine[];
}

export interface InsertResult {
    diagram: Diagram;
    nodeIds: string[];
    lineIds: string[];
}

// Creation

export function createEmptyDiagram(): Diagram {
    return { nodes: [], lines: [] };
}

export function createId(): string {
    return crypto.randomUUID().replaceAll('-', '').slice(0, 10);
}

/** Text of a new node. A box starts empty; a text node has no outline, so it needs text to be seen. */
export function getDefaultNodeText(type: NodeType): string {
    return type === 'text' ? getMessages().newShapes.text : '';
}

export function createNode(type: NodeType, position: Point, parentId: string | null): DiagramNode {
    const size = DEFAULT_NODE_SIZES[type];
    return {
        id: createId(),
        type,
        parentId,
        x: position.x,
        y: position.y,
        width: size.width,
        height: size.height,
        columnLines: [],
        rowLines: [],
        cells: createSingleCell(type, getDefaultNodeText(type)),
        summary: '',
        detail: '',
        link: '',
    };
}

/** A box with a title row above its body row. */
export function createTitledBox(position: Point, parentId: string | null): DiagramNode {
    return {
        ...createNode('box', position, parentId),
        ...DEFAULT_TITLED_BOX_SIZE,
        rowLines: [TITLE_HEIGHT],
        cells: [createCell(0, 0, getMessages().newShapes.title), createCell(1, 0)]
            .map((cell) => ({ ...cell, fontSize: DEFAULT_NODE_FONT_SIZES.box })),
    };
}

export function createLine(start: DiagramLine['start'], end: DiagramLine['end'], endMarker: LineMarker): DiagramLine {
    return {
        id: createId(),
        start,
        end,
        startMarker: 'none',
        endMarker,
        markerSize: DEFAULT_MARKER_SIZE,
        dashed: false,
        double: false,
        color: DEFAULT_LINE_COLOR,
        straight: false,
        summary: '',
        detail: '',
    };
}

// Queries

export function buildNodeMap(diagram: Diagram): Map<string, DiagramNode> {
    return new Map(diagram.nodes.map((node) => [node.id, node]));
}

/** Use the same routed extent for fitting the viewport and creating a draw.io page. */
export function measureDiagram(diagram: Diagram) {
    const nodes = buildNodeMap(diagram);
    const routes = diagram.lines.map((line) => routeLine(line, nodes));
    const bounds = unionRects([
        ...diagram.nodes,
        ...routes.flat().map((point) => ({ ...point, width: 0, height: 0 })),
    ]);

    return { nodes, routes, bounds };
}

/** Distance from the origin to the top left of a page's content once its origin is aligned. */
export const ORIGIN_MARGIN = 40;

/**
 * Moves the content of a page so that its top left lies `ORIGIN_MARGIN` from the origin on both axes. The content
 * moves by whole grid steps, so content off the grid starts up to a step further. A page with paper keeps its place,
 * because the paper starts at the origin. Returns the same diagram when nothing moves.
 */
export function alignOrigin(diagram: Diagram): Diagram {
    const { bounds } = measureDiagram(diagram);

    if (diagram.paper || bounds === null)
        return diagram;

    const getShift = (value: number) => ORIGIN_MARGIN - Math.floor(value / GRID_SIZE) * GRID_SIZE;
    const nodeIds = diagram.nodes.map((node) => node.id);
    const lineIds = diagram.lines.map((line) => line.id);
    return moveItems(diagram, nodeIds, lineIds, getShift(bounds.x), getShift(bounds.y));
}

export function buildChildrenMap(diagram: Diagram): Map<string | null, DiagramNode[]> {
    const nodeMap = buildNodeMap(diagram);
    const childrenMap = new Map<string | null, DiagramNode[]>();

    for (const node of diagram.nodes) {
        const parentId = node.parentId !== null && nodeMap.has(node.parentId) ? node.parentId : null;
        const siblings = childrenMap.get(parentId);

        if (siblings)
            siblings.push(node);
        else
            childrenMap.set(parentId, [node]);
    }

    return childrenMap;
}

/** Nodes in drawing order: each parent comes before its children. */
export function getRenderOrder(diagram: Diagram): DiagramNode[] {
    const childrenMap = buildChildrenMap(diagram);
    const ordered: DiagramNode[] = [];

    const visit = (parentId: string | null): void => {
        for (const child of childrenMap.get(parentId) ?? []) {
            ordered.push(child);
            visit(child.id);
        }
    };

    visit(null);
    return ordered;
}

/** The given ids together with every descendant. */
export function collectWithDescendants(diagram: Diagram, ids: Iterable<string>): Set<string> {
    const childrenMap = buildChildrenMap(diagram);
    const collected = new Set<string>();
    const pending = [...ids];

    while (pending.length > 0) {
        const id = pending.pop()!;

        if (collected.has(id))
            continue;

        collected.add(id);

        for (const child of childrenMap.get(id) ?? [])
            pending.push(child.id);
    }

    return collected;
}

export function getAncestorIds(diagram: Diagram, id: string): Set<string> {
    const nodeMap = buildNodeMap(diagram);
    const ancestors = new Set<string>();
    let current = nodeMap.get(id)?.parentId ?? null;

    while (current !== null && !ancestors.has(current)) {
        ancestors.add(current);
        current = nodeMap.get(current)?.parentId ?? null;
    }

    return ancestors;
}

/** Drops ids whose ancestor is also in the list, so a moved container does not move its children twice. */
export function getTopLevelIds(diagram: Diagram, ids: string[]): string[] {
    const idSet = new Set(ids);
    return ids.filter((id) => ![...getAncestorIds(diagram, id)].some((ancestorId) => idSet.has(ancestorId)));
}

export function findTopmostNodeAt(
    diagram: Diagram,
    point: Point,
    options: { excludedIds?: ReadonlySet<string>; containersOnly?: boolean } = {},
): DiagramNode | null {
    const ordered = getRenderOrder(diagram);

    for (let index = ordered.length - 1; index >= 0; index--) {
        const node = ordered[index];

        if (options.excludedIds?.has(node.id))
            continue;

        if (options.containersOnly && node.type !== 'box')
            continue;

        // The rectangle around an arrow at an angle has large empty corners.
        if (containsPoint(node, point) && (!isSlantedArrow(node) || isInArrowFrame(node, point)))
            return node;
    }

    return null;
}

// Editing

export function addNodes(diagram: Diagram, nodes: DiagramNode[]): Diagram {
    return { ...diagram, nodes: [...diagram.nodes, ...nodes] };
}

export function addLine(diagram: Diagram, line: DiagramLine): Diagram {
    return { ...diagram, lines: [...diagram.lines, line] };
}

export function updateNodes(diagram: Diagram, ids: Iterable<string>, patch: Partial<DiagramNode>): Diagram {
    const idSet = new Set(ids);
    return { ...diagram, nodes: diagram.nodes.map((node) => (idSet.has(node.id) ? { ...node, ...patch } : node)) };
}

export function updateNode(diagram: Diagram, id: string, patch: Partial<DiagramNode>): Diagram {
    return updateNodes(diagram, [id], patch);
}

export function updateLines(diagram: Diagram, ids: Iterable<string>, patch: Partial<DiagramLine>): Diagram {
    const idSet = new Set(ids);
    return { ...diagram, lines: diagram.lines.map((line) => (idSet.has(line.id) ? { ...line, ...patch } : line)) };
}

export function updateLine(diagram: Diagram, id: string, patch: Partial<DiagramLine>): Diagram {
    return updateLines(diagram, [id], patch);
}

/** Moves nodes with their descendants, and the free ends of the given lines. */
export function moveItems(diagram: Diagram, nodeIds: string[], lineIds: string[], dx: number, dy: number): Diagram {
    if (dx === 0 && dy === 0)
        return diagram;

    const movedNodeIds = collectWithDescendants(diagram, nodeIds);
    const movedLineIds = new Set(lineIds);

    const moveEnd = (end: DiagramLine['start']): DiagramLine['start'] => {
        return end.nodeId === null ? { ...end, x: end.x + dx, y: end.y + dy } : end;
    };

    // A shaped route moves along only when both of its ends move.
    const moveRoute = (line: DiagramLine): Partial<DiagramLine> => {
        const isMoved = (end: DiagramLine['start']) => {
            return end.nodeId === null ? movedLineIds.has(line.id) : movedNodeIds.has(end.nodeId);
        };

        if (!line.manualRoute || !isMoved(line.start) || !isMoved(line.end))
            return {};

        return { manualRoute: line.manualRoute.map((point) => ({ x: point.x + dx, y: point.y + dy })) };
    };

    return {
        ...diagram,
        nodes: diagram.nodes.map((node) => {
            return movedNodeIds.has(node.id) ? { ...node, x: node.x + dx, y: node.y + dy } : node;
        }),
        lines: diagram.lines.map((line) => {
            const route = moveRoute(line);

            if (!movedLineIds.has(line.id))
                return route.manualRoute ? { ...line, ...route } : line;

            return { ...line, ...route, start: moveEnd(line.start), end: moveEnd(line.end) };
        }),
    };
}

/** Moves nodes into a new container. Moved nodes and their descendants go to the top of the stacking order. */
export function reparentNodes(diagram: Diagram, ids: string[], parentId: string | null): Diagram {
    const changedIds = new Set(ids.filter((id) => {
        const node = diagram.nodes.find((candidate) => candidate.id === id);
        return node !== undefined && node.parentId !== parentId && id !== parentId;
    }));

    if (changedIds.size === 0)
        return diagram;

    // A node that enters a container goes into the cell under its center.
    const raisedIds = collectWithDescendants(diagram, changedIds);
    const updated = diagram.nodes.map((node) => {
        return changedIds.has(node.id) ? { ...node, parentId, parentCell: undefined } : node;
    });
    return {
        ...diagram,
        nodes: [
            ...updated.filter((node) => !raisedIds.has(node.id)),
            ...updated.filter((node) => raisedIds.has(node.id)),
        ],
    };
}

/** Removes nodes with their descendants, the given lines, and every line attached to a removed node. */
export function removeItems(diagram: Diagram, nodeIds: string[], lineIds: string[]): Diagram {
    const removedNodeIds = collectWithDescendants(diagram, nodeIds);
    const removedLineIds = new Set(lineIds);

    const isAttachedToRemoved = (line: DiagramLine): boolean => {
        return (line.start.nodeId !== null && removedNodeIds.has(line.start.nodeId))
            || (line.end.nodeId !== null && removedNodeIds.has(line.end.nodeId));
    };

    return {
        ...diagram,
        nodes: diagram.nodes.filter((node) => !removedNodeIds.has(node.id)),
        lines: diagram.lines.filter((line) => !removedLineIds.has(line.id) && !isAttachedToRemoved(line)),
    };
}

// Copy and paste

/** Copies nodes with their descendants, the given lines and every line between copied nodes. */
export function copyFragment(diagram: Diagram, nodeIds: string[], lineIds: string[]): DiagramFragment {
    const copiedNodeIds = collectWithDescendants(diagram, nodeIds);
    const copiedLineIds = new Set(lineIds);
    const nodeMap = buildNodeMap(diagram);

    const isBetweenCopiedNodes = (line: DiagramLine): boolean => {
        return line.start.nodeId !== null
            && line.end.nodeId !== null
            && copiedNodeIds.has(line.start.nodeId)
            && copiedNodeIds.has(line.end.nodeId);
    };

    const lines = diagram.lines
        .filter((line) => copiedLineIds.has(line.id) || isBetweenCopiedNodes(line))
        .map((line) => {
            // An end attached outside the copy becomes a free end at its current position.
            const points = routeLine(line, nodeMap);
            const first = points[0];
            const last = points[points.length - 1];
            const start = line.start.nodeId !== null && copiedNodeIds.has(line.start.nodeId)
                ? line.start
                : { nodeId: null, x: first.x, y: first.y };
            const end = line.end.nodeId !== null && copiedNodeIds.has(line.end.nodeId)
                ? line.end
                : { nodeId: null, x: last.x, y: last.y };
            return { ...line, start, end };
        });

    return {
        nodes: diagram.nodes.filter((node) => copiedNodeIds.has(node.id)),
        lines,
    };
}

/**
 * Inserts a fragment with fresh ids. A copied node keeps its container when that container still exists, and a link
 * to a node of the fragment goes to its copy.
 */
export function insertFragment(diagram: Diagram, fragment: DiagramFragment, offset: Point): InsertResult {
    const idMap = new Map(fragment.nodes.map((node) => [node.id, createId()]));
    const existingIds = new Set(diagram.nodes.map((node) => node.id));

    const remapParent = (parentId: string | null): string | null => {
        if (parentId === null)
            return null;

        return idMap.get(parentId) ?? (existingIds.has(parentId) ? parentId : null);
    };

    const remapEnd = (end: DiagramLine['start']): DiagramLine['start'] => {
        return end.nodeId === null
            ? { ...end, x: end.x + offset.x, y: end.y + offset.y }
            : { ...end, nodeId: idMap.get(end.nodeId) ?? null };
    };

    const remapLink = (link: string): string => {
        const target = link.startsWith('#') ? idMap.get(link.slice(1)) : undefined;
        return target === undefined ? link : `#${target}`;
    };

    const nodes = fragment.nodes.map((node) => ({
        ...node,
        id: idMap.get(node.id)!,
        parentId: remapParent(node.parentId),
        x: node.x + offset.x,
        y: node.y + offset.y,
        link: remapLink(node.link),
    }));

    const lines = fragment.lines.map((line) => ({
        ...line,
        id: createId(),
        start: remapEnd(line.start),
        end: remapEnd(line.end),
        ...(line.manualRoute
            ? { manualRoute: line.manualRoute.map((point) => ({ x: point.x + offset.x, y: point.y + offset.y })) }
            : {}),
    }));

    const nodeIdSet = new Set(nodes.map((node) => node.id));
    return {
        diagram: { ...diagram, nodes: [...diagram.nodes, ...nodes], lines: [...diagram.lines, ...lines] },
        nodeIds: nodes.filter((node) => node.parentId === null || !nodeIdSet.has(node.parentId)).map((node) => node.id),
        lineIds: lines.map((line) => line.id),
    };
}
