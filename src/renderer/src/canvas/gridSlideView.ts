import { collectWithDescendants } from '../model/diagram';
import { getChildCellIndex } from '../model/grid';
import { resolveEndCell } from '../model/lineCells';
import { routeLine } from '../model/routing';
import type { Diagram, DiagramLine, DiagramNode, LineEnd, Point } from '../model/types';
import { getCellOffset, type GridSlide } from '../store/gridSlide';

// What goes along with the sliding cells of a box: the nodes inside them and the lines attached to either.

function shiftNode(node: DiagramNode, { x, y }: Point): DiagramNode {
    return x === 0 && y === 0 ? node : { ...node, x: node.x + x, y: node.y + y };
}

/** The nodes inside sliding cells, where they show. */
export function getSlidNodes(diagram: Diagram, slide: GridSlide): Map<string, DiagramNode> {
    const slidNodes = new Map<string, DiagramNode>();

    for (const child of diagram.nodes) {
        if (child.parentId !== slide.node.id)
            continue;

        const offset = getCellOffset(slide, slide.node.cells[getChildCellIndex(slide.node, child)]);

        if (offset.x === 0 && offset.y === 0)
            continue;

        const ids = collectWithDescendants(diagram, [child.id]);

        for (const node of diagram.nodes) {
            if (ids.has(node.id))
                slidNodes.set(node.id, shiftNode(node, offset));
        }
    }

    return slidNodes;
}

/** Routes of the lines, where those attached to sliding cells or to nodes inside them follow. */
export function getSlidRoutes(
    lines: DiagramLine[],
    routes: ReadonlyMap<string, Point[]>,
    nodeMap: ReadonlyMap<string, DiagramNode>,
    slide: GridSlide,
    slidNodes: ReadonlyMap<string, DiagramNode>,
): ReadonlyMap<string, Point[]> {
    const crossSides = slide.axis === 'column' ? ['left', 'right'] : ['top', 'bottom'];

    // The route sees the whole box moved as far as the cell of the end. An end fixed on a side that the cells slide to
    // or from stays there, as the outline of the box does.
    const getEndNode = (end: LineEnd): DiagramNode | undefined => {
        if (end.nodeId !== slide.node.id)
            return slidNodes.get(end.nodeId ?? '');

        if (end.side !== undefined && crossSides.includes(end.side))
            return undefined;

        const shifted = shiftNode(slide.node, getCellOffset(slide, slide.node.cells[resolveEndCell(slide.node, end)]));
        return shifted === slide.node ? undefined : shifted;
    };

    return new Map(lines.map((line) => {
        const moved = [line.start, line.end].flatMap((end) => getEndNode(end) ?? []);

        // The ends of a line from a box to itself may move apart, so it waits until the cells are in their places.
        if (moved.length === 0 || line.start.nodeId === line.end.nodeId)
            return [line.id, routes.get(line.id)!];

        return [line.id, routeLine(line, new Map([...nodeMap, ...moved.map((node) => [node.id, node] as const)]))];
    }));
}
