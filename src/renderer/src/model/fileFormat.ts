import { DEFAULT_MARKER_SIZE, DEFAULT_NODE_FILLS, LINE_MARKERS, LINE_SIDES, TRANSPARENT_FILL } from './constants';
import { buildChildrenMap, buildNodeMap } from './diagram';
import { getManualRoute, routeLine } from './routing';
import type { Diagram, DiagramLine, DiagramNode, LineEnd, LineMarker, LineSide, NodeType } from './types';

// Saved file format. It is written for people and agents to read, so containment is a nested tree,
// every coordinate is absolute, and each line records the route that the editor draws.

export const FILE_FORMAT = 'twin-turbo-diagrams';
export const FILE_VERSION = 2;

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
    fill?: string;
    titleFill?: string;
    memo?: string;
    link?: string;
    children?: FileNode[];
}

interface FileLine {
    id: string;
    from?: string;
    fromSide?: LineSide;
    to?: string;
    toSide?: LineSide;
    startMarker: LineMarker;
    endMarker: LineMarker;
    markerSize?: number;
    dashed?: true;
    /** The points are a route the user shaped, and they are kept instead of an automatic route. */
    manualRoute?: true;
    points: [number, number][];
}

interface DiagramFile {
    format: typeof FILE_FORMAT;
    version: number;
    page?: Diagram['page'];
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

        if (node.fill !== DEFAULT_NODE_FILLS[node.type])
            fileNode.fill = node.fill;

        if (node.type === 'titled-box' && node.titleFill !== node.fill)
            fileNode.titleFill = node.titleFill;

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
        ...(line.start.nodeId === null || !line.start.side ? {} : { fromSide: line.start.side }),
        ...(line.end.nodeId === null ? {} : { to: line.end.nodeId }),
        ...(line.end.nodeId === null || !line.end.side ? {} : { toSide: line.end.side }),
        startMarker: line.startMarker,
        endMarker: line.endMarker,
        ...(line.markerSize === DEFAULT_MARKER_SIZE ? {} : { markerSize: line.markerSize }),
        ...(line.dashed ? { dashed: true as const } : {}),
        ...(getManualRoute(line, nodeMap) === null ? {} : { manualRoute: true as const }),
        points: routeLine(line, nodeMap).map((point): [number, number] => [round(point.x), round(point.y)]),
    });

    const file: DiagramFile = {
        format: FILE_FORMAT,
        version: FILE_VERSION,
        page: diagram.page,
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
        const fill = readFill(value.fill, DEFAULT_NODE_FILLS[type]);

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
            fill,
            // Without its own color, the title row follows the body.
            titleFill: readFill(value.titleFill, fill),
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

        const readEnd = (nodeId: unknown, side: unknown, point: [number, number]): LineEnd => {
            if (typeof nodeId !== 'string' || !nodeIds.has(nodeId))
                return { nodeId: null, x: point[0], y: point[1] };

            const end: LineEnd = { nodeId, x: point[0], y: point[1] };

            if (LINE_SIDES.includes(side as LineSide))
                end.side = side as LineSide;

            return end;
        };

        const line: DiagramLine = {
            id: value.id,
            start: readEnd(value.from, value.fromSide, first),
            end: readEnd(value.to, value.toSide, last),
            startMarker: readMarker(value.startMarker, 'none'),
            // Version 1 files have a single arrowhead flag for the end of the line.
            endMarker: readMarker(value.endMarker, value.arrowhead === false ? 'none' : 'arrow'),
            markerSize: readMarkerSize(value.markerSize),
            dashed: value.dashed === true,
        };

        if (value.manualRoute === true && points.length >= 2)
            line.manualRoute = points.map(([x, y]) => ({ x, y }));

        lines.push(line);
    }

    const diagram: Diagram = { nodes, lines };

    if (isRecord(file.page)) {
        const width = readNumber(file.page.width);
        const height = readNumber(file.page.height);
        const scale = readNumber(file.page.scale, 1);

        if (width > 0 && height > 0 && scale > 0)
            diagram.page = { width, height, scale, visible: file.page.visible !== false };
    }

    return diagram;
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

function readFill(value: unknown, fallback: string): string {
    if (value === TRANSPARENT_FILL)
        return TRANSPARENT_FILL;

    return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;
}

function readMarker(value: unknown, fallback: LineMarker): LineMarker {
    return LINE_MARKERS.includes(value as LineMarker) ? value as LineMarker : fallback;
}

function readMarkerSize(value: unknown): number {
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : DEFAULT_MARKER_SIZE;
}

function isPointPair(value: unknown): value is [number, number] {
    return Array.isArray(value) && value.length === 2 && value.every((item) => typeof item === 'number');
}
