import { buildChildrenMap, buildNodeMap } from './diagram';
import { routeLine } from './routing';
import type { Diagram, DiagramLine, DiagramNode, LineEnd, NodeType } from './types';

// Saved file format. It is written for people and agents to read, so containment is a nested tree,
// every coordinate is absolute, and each line records the route that the editor draws.

export const FILE_FORMAT = 'twin-turbo-diagrams';
export const FILE_VERSION = 1;
export const FILE_EXTENSION = '.ttd.json';

interface FileNode {
    id: string;
    type: NodeType;
    text: string;
    x: number;
    y: number;
    width: number;
    height: number;
    bold?: true;
    underline?: true;
    dashed?: true;
    dividerX?: number;
    memo?: string;
    link?: string;
    children?: FileNode[];
}

interface FileLine {
    id: string;
    from?: string;
    to?: string;
    arrowhead: boolean;
    dashed?: true;
    points: [number, number][];
}

interface DiagramFile {
    format: typeof FILE_FORMAT;
    version: number;
    nodes: FileNode[];
    lines: FileLine[];
}

const NODE_TYPES: readonly NodeType[] = ['titled-box', 'box', 'text'];

export function serializeDiagram(diagram: Diagram): string {
    const childrenMap = buildChildrenMap(diagram);
    const nodeMap = buildNodeMap(diagram);

    const toFileNode = (node: DiagramNode): FileNode => {
        const children = childrenMap.get(node.id) ?? [];
        const fileNode: FileNode = {
            id: node.id,
            type: node.type,
            text: node.text,
            x: round(node.x),
            y: round(node.y),
            width: round(node.width),
            height: round(node.height),
        };

        if (node.bold)
            fileNode.bold = true;

        if (node.underline)
            fileNode.underline = true;

        if (node.dashed)
            fileNode.dashed = true;

        if (node.type === 'titled-box' && node.dividerOffset !== null)
            fileNode.dividerX = round(node.x + node.dividerOffset);

        if (node.memo !== '')
            fileNode.memo = node.memo;

        if (node.link !== '')
            fileNode.link = node.link;

        if (children.length > 0)
            fileNode.children = children.map(toFileNode);

        return fileNode;
    };

    const toFileLine = (line: DiagramLine): FileLine => ({
        id: line.id,
        ...(line.start.nodeId === null ? {} : { from: line.start.nodeId }),
        ...(line.end.nodeId === null ? {} : { to: line.end.nodeId }),
        arrowhead: line.arrowhead,
        ...(line.dashed ? { dashed: true as const } : {}),
        points: routeLine(line, nodeMap).map((point): [number, number] => [round(point.x), round(point.y)]),
    });

    const file: DiagramFile = {
        format: FILE_FORMAT,
        version: FILE_VERSION,
        nodes: (childrenMap.get(null) ?? []).map(toFileNode),
        lines: diagram.lines.map(toFileLine),
    };

    // Keep each [x, y] pair on one line.
    return `${JSON.stringify(file, null, 2).replace(/\[\s+(-?[\d.e+-]+),\s+(-?[\d.e+-]+)\s+\]/g, '[$1, $2]')}\n`;
}

export function parseDiagram(text: string): Diagram {
    let file: unknown;

    try {
        file = JSON.parse(text);
    } catch {
        throw new Error('JSON 형식이 올바르지 않은 파일입니다.');
    }

    if (!isRecord(file) || file.format !== FILE_FORMAT)
        throw new Error('Twin Turbo Diagrams 파일이 아닙니다.');

    if (typeof file.version !== 'number' || file.version > FILE_VERSION)
        throw new Error('이 버전의 앱에서 열 수 없는 파일입니다. 앱을 업데이트해 주세요.');

    const nodes: DiagramNode[] = [];

    const readNode = (value: unknown, parentId: string | null): void => {
        if (!isRecord(value) || typeof value.id !== 'string')
            throw new Error('상자 정보가 올바르지 않습니다.');

        const type = NODE_TYPES.includes(value.type as NodeType) ? value.type as NodeType : 'box';
        const x = readNumber(value.x);
        const dividerX = typeof value.dividerX === 'number' ? value.dividerX : null;

        nodes.push({
            id: value.id,
            type,
            parentId,
            text: typeof value.text === 'string' ? value.text : '',
            x,
            y: readNumber(value.y),
            width: readNumber(value.width, 120),
            height: readNumber(value.height, 40),
            bold: value.bold === true,
            underline: value.underline === true,
            dashed: value.dashed === true,
            dividerOffset: type === 'titled-box' && dividerX !== null ? dividerX - x : null,
            memo: typeof value.memo === 'string' ? value.memo : '',
            link: typeof value.link === 'string' ? value.link : '',
        });

        if (Array.isArray(value.children)) {
            for (const child of value.children)
                readNode(child, value.id);
        }
    };

    for (const node of Array.isArray(file.nodes) ? file.nodes : [])
        readNode(node, null);

    const nodeIds = new Set(nodes.map((node) => node.id));
    const lines: DiagramLine[] = [];

    for (const value of Array.isArray(file.lines) ? file.lines : []) {
        if (!isRecord(value) || typeof value.id !== 'string')
            throw new Error('선 정보가 올바르지 않습니다.');

        const points = Array.isArray(value.points) ? value.points.filter(isPointPair) : [];
        const first = points[0] ?? [0, 0];
        const last = points[points.length - 1] ?? first;

        const readEnd = (nodeId: unknown, point: [number, number]): LineEnd => {
            return typeof nodeId === 'string' && nodeIds.has(nodeId)
                ? { nodeId, x: point[0], y: point[1] }
                : { nodeId: null, x: point[0], y: point[1] };
        };

        lines.push({
            id: value.id,
            start: readEnd(value.from, first),
            end: readEnd(value.to, last),
            arrowhead: value.arrowhead !== false,
            dashed: value.dashed === true,
        });
    }

    return { nodes, lines };
}

function round(value: number): number {
    return Math.round(value * 100) / 100;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readNumber(value: unknown, fallback = 0): number {
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function isPointPair(value: unknown): value is [number, number] {
    return Array.isArray(value) && value.length === 2 && value.every((item) => typeof item === 'number');
}
