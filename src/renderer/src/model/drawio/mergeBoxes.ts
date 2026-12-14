import { getBottom, getRight } from '../geometry';
import { compareCells, getChildCellIndex, getNodeName, getRowCount, transposeNode } from '../grid';
import type { CellRef, Diagram, DiagramNode, GridCell, LineEnd } from '../types';
import type { Cell, Report } from './cells';

// Boxes drawn edge to edge in draw.io become one box with a cell for each of them. A card attached right below
// another card, for example, becomes one box whose name rows stack the base above the derived card.

/** Distance within which two edges drawn by hand count as one. */
const TOLERANCE = 0.5;

type Axis = 'column' | 'row';

interface Pair {
    /** The upper box, or the left box. */
    first: DiagramNode;
    second: DiagramNode;
    /** `row` stacks the boxes, and `column` puts them side by side. */
    axis: Axis;
}

/**
 * Merges every pair of sibling boxes that share a whole side, until no such pair is left. The merged box keeps the
 * id of the upper or left box, takes the children of both, and the lines attached to either.
 */
export function mergeTouchingBoxes(diagram: Diagram, cells: ReadonlyMap<string, Cell>, report: Report): Diagram {
    let nodes = diagram.nodes;
    let lines = diagram.lines;
    const replacements = new Map<string, string>();

    for (let pair = findPair(nodes, lines, cells); pair !== null; pair = findPair(nodes, lines, cells)) {
        const { first, second } = pair;
        const { node, refs } = mergePair(pair, report);
        const parts = [first, second];
        const cellOf = (child: DiagramNode, part: DiagramNode): CellRef => {
            return refs.get(part.id)![getChildCellIndex(part, child)];
        };

        replacements.set(second.id, first.id);
        nodes = nodes.filter((item) => item.id !== second.id).map((item) => {
            if (item.id === first.id)
                return node;

            const part = parts.find((candidate) => candidate.id === item.parentId);
            return part === undefined ? item : { ...item, parentId: first.id, parentCell: cellOf(item, part) };
        });
        // The cells of both boxes change, so an end finds its cell again from its point, which the merged box covers.
        const moveEnd = (end: LineEnd): LineEnd => {
            if (end.nodeId !== first.id && end.nodeId !== second.id)
                return end;

            const { cell: _cell, ...rest } = end;
            return { ...rest, nodeId: first.id };
        };
        lines = lines.map((line) => ({ ...line, start: moveEnd(line.start), end: moveEnd(line.end) }));
        report('붙어 있는 상자를 한 상자의 칸으로 합칩니다.');
    }

    if (replacements.size === 0)
        return diagram;

    // An internal link to a merged box now leads to the box that took it.
    const resolve = (id: string): string => {
        let current = id;

        while (replacements.has(current))
            current = replacements.get(current)!;

        return current;
    };

    nodes = nodes.map((node) => {
        return node.link.startsWith('#') && replacements.has(node.link.slice(1))
            ? { ...node, link: '#' + resolve(node.link.slice(1)) }
            : node;
    });

    return { ...diagram, nodes, lines };
}

/** The first pair in reading order of boxes with the same container that share a whole side. */
function findPair(
    nodes: DiagramNode[],
    lines: Diagram['lines'],
    cells: ReadonlyMap<string, Cell>,
): Pair | null {
    const close = (a: number, b: number): boolean => Math.abs(a - b) <= TOLERANCE;
    // Layers are flattened on the canvas, but boxes on different layers were drawn apart.
    const getGroup = (node: DiagramNode): string => {
        const cell = node.parentCell === undefined ? '' : `${node.parentCell.row},${node.parentCell.column}`;
        return `${node.parentId ?? cells.get(node.id)?.parent ?? ''}|${cell}`;
    };
    const isLinked = (a: DiagramNode, b: DiagramNode): boolean => lines.some(({ start, end }) => {
        return (start.nodeId === a.id && end.nodeId === b.id) || (start.nodeId === b.id && end.nodeId === a.id);
    });
    const boxes = nodes.filter((node) => node.type === 'box').sort((a, b) => a.y - b.y || a.x - b.x);

    for (const [index, a] of boxes.entries()) {
        for (const b of boxes.slice(index + 1)) {
            if (getGroup(a) !== getGroup(b) || isLinked(a, b))
                continue;

            if (close(a.x, b.x) && close(a.width, b.width)) {
                if (close(getBottom(a), b.y))
                    return { first: a, second: b, axis: 'row' };

                if (close(getBottom(b), a.y))
                    return { first: b, second: a, axis: 'row' };
            }

            if (close(a.y, b.y) && close(a.height, b.height)) {
                if (close(getRight(a), b.x))
                    return { first: a, second: b, axis: 'column' };

                if (close(getRight(b), a.x))
                    return { first: b, second: a, axis: 'column' };
            }
        }
    }

    return null;
}

/**
 * Stacks the grids of two boxes. Side by side boxes are stacked as transposed boxes, so the merge is written once
 * for rows. Each box keeps its own lines across the other box's cells, which grow to span them.
 */
function mergePair({ first, second, axis }: Pair, report: Report): {
    node: DiagramNode;
    /** For each merged box, the new cell of each of its cells, in the order of its cells. */
    refs: Map<string, CellRef[]>;
} {
    const flip = (node: DiagramNode): DiagramNode => (axis === 'row' ? node : transposeNode(node));
    const upper = flip(first);
    const lower = flip(second);
    const width = upper.width;
    const columnLines = [...upper.columnLines, ...lower.columnLines]
        .filter((line) => line > TOLERANCE && line < width - TOLERANCE)
        .sort((a, b) => a - b)
        .filter((line, index, sorted) => index === 0 || line - sorted[index - 1] > TOLERANCE);
    const edges = [0, ...columnLines, width];
    const getColumn = (offset: number): number => {
        return edges.reduce((best, edge, index) => {
            return Math.abs(edge - offset) < Math.abs(edges[best] - offset) ? index : best;
        }, 0);
    };
    const stack = (node: DiagramNode, rowOffset: number): GridCell[] => {
        const nodeEdges = [0, ...node.columnLines, node.width];
        return node.cells.map((cell) => {
            const column = getColumn(nodeEdges[cell.column]);
            const end = getColumn(nodeEdges[cell.column + cell.columnSpan]);
            return { ...cell, row: cell.row + rowOffset, column, columnSpan: end - column };
        });
    };

    // A small gap or overlap between the boxes goes to the upper box.
    const upperHeight = lower.y - upper.y;
    const cells = [...stack(upper, 0), ...stack(lower, getRowCount(upper))];
    const merged = flip({
        ...upper,
        height: upperHeight + lower.height,
        columnLines,
        rowLines: [...upper.rowLines, upperHeight, ...lower.rowLines.map((line) => line + upperHeight)],
        cells,
        ...mergeNotes(first, second, report),
    });
    const refs = merged.cells.map((cell) => ({ row: cell.row, column: cell.column }));

    return {
        node: { ...merged, cells: [...merged.cells].sort(compareCells) },
        refs: new Map([
            [first.id, refs.slice(0, first.cells.length)],
            [second.id, refs.slice(first.cells.length)],
        ]),
    };
}

type Notes = Pick<DiagramNode, 'summary' | 'detail' | 'link'>;

/** A box has one memo and one link, so each part of the memos of merged boxes is joined under their names. */
function mergeNotes(first: DiagramNode, second: DiagramNode, report: Report): Notes {
    let isJoined = false;

    const join = (part: 'summary' | 'detail'): string => {
        const nodes = [first, second].filter((node) => node[part].trim() !== '');

        if (nodes.length < 2)
            return nodes[0]?.[part] ?? '';

        isJoined = true;
        return nodes.map((node) => `**${getNodeName(node).replaceAll('\n', ' ')}**\n${node[part]}`).join('\n\n');
    };

    const notes = { summary: join('summary'), detail: join('detail'), link: first.link || second.link };

    if (isJoined)
        report('붙어 있는 상자의 메모를 이름별로 나누어 한 메모로 합칩니다.');

    if (first.link !== '' && second.link !== '' && first.link !== second.link)
        report('붙어 있는 상자의 링크 중 위쪽 또는 왼쪽 상자의 링크만 유지합니다.');

    return notes;
}
