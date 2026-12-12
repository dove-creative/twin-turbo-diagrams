import { TITLE_HEIGHT } from '../constants';
import { containsRect, getBottom, getRight } from '../geometry';
import type { Diagram, DiagramNode } from '../types';
import type { Cell, Report } from './cells';

interface Match {
    title: DiagramNode;
    parts: DiagramNode[];
}

/**
 * Merge only an unambiguous header and one or two empty rectangles spanning its full width.
 * Inner boxes merge first, so a box drawn inside another body becomes a nested titled box.
 */
export function restoreTtc(
    diagram: Diagram,
    rectangles: Set<string>,
    cells: ReadonlyMap<string, Cell>,
    report: Report,
): Diagram {
    const nodes = diagram.nodes.filter((node) => rectangles.has(node.id));
    const bodies = nodes.filter((node) => !node.text.trim() && !node.link && !node.memo);
    const containers = new Set(diagram.nodes.map((node) => node.parentId));
    const close = (a: number, b: number) => Math.abs(a - b) < 0.01;
    // Layer IDs are still significant here, even though layers are flattened on the canvas.
    const layerOf = (node: DiagramNode) => cells.get(node.id)?.parent;
    const matches: Match[] = [];

    for (const title of nodes) {
        if (!title.text.trim() || title.height > TITLE_HEIGHT)
            continue;

        const parts = bodies.filter((body) => layerOf(body) === layerOf(title)
            && close(body.y, getBottom(title)) && body.x >= title.x - 0.01
            && getRight(body) <= getRight(title) + 0.01).sort((a, b) => a.x - b.x);

        if (parts.length === 0 || parts.length > 2 || !close(parts[0].x, title.x)
            || !close(getRight(parts[parts.length - 1]), getRight(title)))
            continue;

        const [left, right] = parts;

        if (right && (!close(getRight(left), right.x) || !close(left.height, right.height) || left.fill !== right.fill))
            continue;

        matches.push({ title, parts });
    }

    // A box drawn inside another body always has a smaller body, so this order merges inner boxes first.
    matches.sort((a, b) => a.title.width * a.parts[0].height - b.title.width * b.parts[0].height);

    const current = new Map(diagram.nodes.map((node) => [node.id, node]));
    const replacements = new Map<string, string>();
    // A node is taken once an earlier merge has given it a new parent.
    const isTaken = (node: DiagramNode) => current.get(node.id)!.parentId !== node.parentId;

    const moveSubtree = (parentId: string, dy: number): void => {
        for (const node of current.values()) {
            if (node.parentId !== parentId)
                continue;

            current.set(node.id, { ...node, y: node.y + dy });
            moveSubtree(node.id, dy);
        }
    };

    for (const { title, parts } of matches) {
        const merged = [title, ...parts];

        if (merged.some((node) => replacements.has(node.id) || isTaken(node)))
            continue;

        const children = diagram.nodes.filter((child) => layerOf(child) === layerOf(title)
            && !merged.includes(child) && !replacements.has(child.id) && !isTaken(child)
            && parts.some((part) => containsRect(part, current.get(child.id)!)));
        const mergedIds = new Set(merged.map((node) => node.id));
        const hasInternalLine = diagram.lines.some((line) => line.start.nodeId && line.end.nodeId
            && mergedIds.has(line.start.nodeId) && mergedIds.has(line.end.nodeId));

        if (hasInternalLine || [...merged, ...children].some((node) => containers.has(node.id)))
            continue;

        const [left, right] = parts;
        const extra = TITLE_HEIGHT - title.height;

        for (const part of parts)
            replacements.set(part.id, title.id);

        current.set(title.id, {
            ...title,
            type: 'titled-box',
            fill: left.fill,
            titleFill: title.fill,
            height: TITLE_HEIGHT + left.height,
            dividerOffset: right ? right.x - title.x : null,
        });

        // Coordinates are absolute, so an inner box merged earlier moves together with its own children.
        for (const child of children) {
            const node = current.get(child.id)!;
            current.set(child.id, { ...node, parentId: title.id, y: node.y + extra });

            if (extra)
                moveSubtree(child.id, extra);
        }

        report('제목과 본문을 제목 상자로 합치고 내부 도형을 연결합니다.');
    }

    if (!replacements.size)
        return diagram;

    const remap = (id: string | null) => id === null ? null : replacements.get(id) ?? id;
    const result = diagram.nodes.filter((node) => !replacements.has(node.id)).map((node) => {
        const next = current.get(node.id)!;
        const target = next.link.startsWith('#') && replacements.get(next.link.slice(1));
        return target ? { ...next, link: '#' + target } : next;
    });
    const lines = diagram.lines.map((line) => ({
        ...line,
        start: { ...line.start, nodeId: remap(line.start.nodeId) },
        end: { ...line.end, nodeId: remap(line.end.nodeId) },
    }));

    return { ...diagram, nodes: result, lines };
}
