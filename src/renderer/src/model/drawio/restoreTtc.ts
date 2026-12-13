import { containsRect } from '../geometry';
import { countNameRows, getCellRect } from '../grid';
import type { Diagram, DiagramNode } from '../types';
import type { Cell, Report } from './cells';

/**
 * Restores TTC cards that draw.io drew as separate shapes, once the touching title and body rectangles are one box.
 * A card is a box with name rows above its body: rows of one cell across the box with text, no higher than the
 * editor's title. The shapes drawn inside a body cell become children of that cell. Smaller cards go first, so a
 * card drawn inside another body becomes a nested card with its own children. Nothing moves, so cards drawn apart
 * stay apart.
 */
export function restoreTtc(diagram: Diagram, cells: ReadonlyMap<string, Cell>, report: Report): Diagram {
    // Layer IDs are still significant here, even though layers are flattened on the canvas.
    const layerOf = (node: DiagramNode) => cells.get(node.id)?.parent;
    // Boxes that draw.io already nests are left as they are.
    const containers = new Set(diagram.nodes.map((node) => node.parentId));
    const current = new Map(diagram.nodes.map((node) => [node.id, node]));
    const getBodyTop = (node: DiagramNode) => node.rowLines[countNameRows(node) - 1];
    const cards = diagram.nodes.filter((node) => node.parentId === null && !containers.has(node.id)
        && countNameRows(node) > 0).sort((a, b) => {
        return a.width * (a.height - getBodyTop(a)) - b.width * (b.height - getBodyTop(b));
    });

    for (const card of cards) {
        const bodyCells = card.cells.filter((cell) => cell.row >= countNameRows(card));
        const getCell = (node: DiagramNode) => bodyCells.find((cell) => containsRect(getCellRect(card, cell), node));
        const children = [...current.values()].filter((node) => node.id !== card.id && node.parentId === null
            && layerOf(node) === layerOf(card) && getCell(node) !== undefined);

        if (children.length === 0 || children.some((child) => containers.has(child.id)))
            continue;

        for (const child of children) {
            const cell = getCell(child)!;
            current.set(child.id, { ...child, parentId: card.id, parentCell: { row: cell.row, column: cell.column } });
        }

        report('TTC 카드의 본문에 그린 도형을 카드에 넣습니다.');
    }

    return { ...diagram, nodes: diagram.nodes.map((node) => current.get(node.id)!) };
}
