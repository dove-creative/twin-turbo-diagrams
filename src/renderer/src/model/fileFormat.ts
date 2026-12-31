import { getMessages } from '../i18n/messages';
import {
    DEFAULT_LINE_COLOR,
    DEFAULT_MARKER_SIZE,
    DEFAULT_NODE_FILLS,
    DEFAULT_NODE_SIZES,
    FONT_SIZE,
    LABEL_PLACES,
    LINE_MARKERS,
    LINE_SIDES,
    TITLE_HEIGHT,
    TRANSPARENT_FILL,
    MAX_CELL_PADDING,
} from './constants';
import { buildChildrenMap, buildNodeMap, createId } from './diagram';
import { normalizeRotation, withArrowFrame } from './blockArrow';
import { isFigureType } from './figures';
import { getCenter } from './geometry';
import { createCell, createSingleCell, getCellIndexAt, getChildCellIndex, hasGrid, isValidGrid } from './grid';
import {
    DEFAULT_LINE_SPACING,
    DEFAULT_TEXT_ALIGNS,
    DEFAULT_TEXT_COLOR,
    DEFAULT_VERTICAL_ALIGN,
    getTextStyle,
    joinTextRuns,
    TEXT_ALIGNS,
    TEXT_STYLE_NAMES,
    VERTICAL_ALIGNS,
} from './richText';
import { assignLineCells, getEndPosition, resolveEndCell } from './lineCells';
import { isMarkType } from './marks';
import { createDocument } from './pages';
import { holdsText } from './pictures';
import { getManualRoute, routeLine } from './routing';
import type {
    ArrowShape,
    CellRef,
    Diagram,
    DiagramDocument,
    DiagramLine,
    DiagramNode,
    GridCell,
    LabelPlace,
    LineEnd,
    LineMarker,
    LineSide,
    NodeType,
    Paper,
    Picture,
    PictureFit,
    TextAlign,
    TextRun,
    TextStyle,
    VerticalAlign,
} from './types';

// Saved file format. It is written for people and agents to read, so containment is a nested tree,
// every coordinate is absolute, and each line records the route that the editor draws.

export const FILE_FORMAT = 'twin-turbo-diagrams';
export const FILE_VERSION = 13;

/** Tells whoever opens the file what it is and where its format is described. Readers ignore it. */
export const FILE_ABOUT = 'Twin Turbo Diagrams diagram, saved as JSON for people and agents to read. '
    + 'Editor and file format: https://github.com/dove-creative/twin-turbo-diagrams';

/** Character styles. Each style is left out when it is off, and the color when it is the default. */
interface FileCharacterStyle {
    bold?: true;
    italic?: true;
    underline?: true;
    textColor?: string;
}

/** A piece of a text in one style. */
interface FileRun extends FileCharacterStyle {
    text: string;
}

/**
 * Styles of a text. Each character style holds for the whole text, and `runs` gives the pieces while the styles vary.
 * The layout items are left out at their defaults.
 */
interface FileTextStyle extends FileCharacterStyle {
    runs?: FileRun[];
    align?: TextAlign;
    verticalAlign?: VerticalAlign;
    /** Text size in pixels. */
    fontSize?: number;
    /** Line height in percent of the default line height for the text size. */
    lineSpacing?: number;
}

/** Picture of a cell or an image: the path of its file from the folder of the document. */
interface FilePicture {
    image?: string;
    /** Left out for a picture that shows whole. An image always does. */
    imageFit?: PictureFit;
}

interface FileCell extends FileTextStyle, FilePicture {
    row: number;
    column: number;
    rowSpan?: number;
    columnSpan?: number;
    text?: string;
    /** Space that the cell keeps between its left and right, or top and bottom, edges and its children. */
    paddingX?: number;
    paddingY?: number;
    dashed?: true;
    fill?: string;
}

interface FileNode extends FileTextStyle, FilePicture {
    id: string;
    type: NodeType;
    /** Cell of the container that holds this node, as `[row, column]`, when the container has several cells. */
    cell?: [number, number];
    /** Text of a figure, or of a box or text with one cell. */
    text?: string;
    x: number;
    y: number;
    width: number;
    height: number;
    /** The user set the size of this text, which wraps in its width. The size of other texts follows their text. */
    fixedSize?: true;
    /** Angle and shape of an arrow, when it does not point right in the default shape. */
    arrow?: ArrowShape;
    /** Column widths from left to right, when the node has several columns. */
    columns?: number[];
    /** Row heights from top to bottom, when the node has several rows. */
    rows?: number[];
    cells?: FileCell[];
    /** Space that a box with one cell keeps around its children. */
    paddingX?: number;
    paddingY?: number;
    dashed?: true;
    fill?: string;
    summary?: string;
    detail?: string;
    link?: string;
    children?: FileNode[];
}

interface FileLine {
    id: string;
    from?: string;
    /** Row and column of the cell of `from` that the start attaches to. */
    fromCell?: [number, number];
    fromSide?: LineSide;
    /** Distance from the left or top end of the cell's part of the side. Omitted for the middle. */
    fromPosition?: number;
    to?: string;
    toCell?: [number, number];
    toSide?: LineSide;
    toPosition?: number;
    /** Text at the middle of the line, and how far it was dragged from the place that it finds by itself. */
    label?: string;
    labelOffset?: [number, number];
    startLabel?: string;
    startLabelOffset?: [number, number];
    endLabel?: string;
    endLabelOffset?: [number, number];
    startMarker: LineMarker;
    endMarker: LineMarker;
    markerSize?: number;
    dashed?: true;
    /** The line is drawn as two parallel strokes. */
    double?: true;
    /** Color of the line and its end markers. */
    color?: string;
    /** The line runs straight from end to end, at any angle. */
    straight?: true;
    summary?: string;
    detail?: string;
    /** The points are a route the user shaped, and they are kept instead of an automatic route. */
    manualRoute?: true;
    points: [number, number][];
}

interface FilePage {
    id: string;
    name: string;
    paper?: Paper;
    nodes: FileNode[];
    lines: FileLine[];
}

interface DocumentFile {
    about: typeof FILE_ABOUT;
    format: typeof FILE_FORMAT;
    version: number;
    /** Memo of the whole file, ahead of the pages so that readers meet it first. */
    summary?: string;
    detail?: string;
    pages: FilePage[];
}

export function serializeDocument(document: DiagramDocument): string {
    const file: DocumentFile = {
        about: FILE_ABOUT,
        format: FILE_FORMAT,
        version: FILE_VERSION,
        ...(document.summary === '' ? {} : { summary: document.summary }),
        ...(document.detail === '' ? {} : { detail: document.detail }),
        pages: document.pages.map(({ id, name, diagram }) => ({ id, name, ...toFilePage(diagram) })),
    };

    // Keep each array of numbers, such as an [x, y] pair, on one line.
    return `${JSON.stringify(file, null, 2).replace(/\[(\s*-?[\d.e+-]+,)*\s*-?[\d.e+-]+\s*\]/g, (match) => {
        return match.replace(/\s+/g, '').replaceAll(',', ', ');
    })}\n`;
}

function toFilePage(diagram: Diagram): Omit<FilePage, 'id' | 'name'> {
    const childrenMap = buildChildrenMap(diagram);
    const nodeMap = buildNodeMap(diagram);

    const toFileNode = (node: DiagramNode): FileNode => {
        const children = childrenMap.get(node.id) ?? [];
        const parent = node.parentId === null ? undefined : nodeMap.get(node.parentId);
        // The keys go in the order that people read them.
        const fileNode = { id: node.id, type: node.type } as FileNode;

        if (parent !== undefined && hasGrid(parent)) {
            const cell = parent.cells[getChildCellIndex(parent, node)];
            fileNode.cell = [cell.row, cell.column];
        }

        if (node.type === 'image')
            writePicture(fileNode, node.cells[0], node.type);
        else if (!hasGrid(node) && holdsText(node))
            fileNode.text = node.cells[0].text;

        Object.assign(fileNode, {
            x: round(node.x),
            y: round(node.y),
            width: round(node.width),
            height: round(node.height),
        });

        if (node.fixedSize)
            fileNode.fixedSize = true;

        if (node.arrow !== undefined)
            fileNode.arrow = node.arrow;

        if (hasGrid(node)) {
            if (node.columnLines.length > 0)
                fileNode.columns = toSizes(node.columnLines, node.width);

            if (node.rowLines.length > 0)
                fileNode.rows = toSizes(node.rowLines, node.height);

            fileNode.cells = node.cells.map((cell) => toFileCell(cell, node.type));
        } else if (holdsText(node)) {
            const [cell] = node.cells;
            writeTextStyle(fileNode, cell, node.type);

            writePadding(fileNode, cell);

            if (cell.dashed)
                fileNode.dashed = true;

            if (cell.fill !== DEFAULT_NODE_FILLS[node.type])
                fileNode.fill = cell.fill;

            writePicture(fileNode, cell, node.type);
        }

        if (node.summary !== '')
            fileNode.summary = node.summary;

        if (node.detail !== '')
            fileNode.detail = node.detail;

        if (node.link !== '')
            fileNode.link = node.link;

        if (children.length > 0)
            fileNode.children = children.map(toFileNode);

        return fileNode;
    };

    // Every attached end records its cell.
    const getCell = (end: LineEnd): [number, number] | undefined => {
        const node = end.nodeId === null ? undefined : nodeMap.get(end.nodeId);

        if (node === undefined)
            return undefined;

        const { row, column } = node.cells[resolveEndCell(node, end)];
        return [row, column];
    };
    const getPosition = (end: LineEnd): number | undefined => {
        const node = end.nodeId === null ? undefined : nodeMap.get(end.nodeId);
        const position = node === undefined ? undefined : getEndPosition(node, end);
        return position === undefined ? undefined : round(position);
    };
    // `JSON.stringify` leaves out the undefined values.
    const toFileLine = (line: DiagramLine): FileLine => ({
        id: line.id,
        ...(line.start.nodeId === null ? {} : { from: line.start.nodeId, fromCell: getCell(line.start) }),
        ...(line.start.nodeId === null || !line.start.side ? {} : { fromSide: line.start.side }),
        fromPosition: getPosition(line.start),
        ...(line.end.nodeId === null ? {} : { to: line.end.nodeId, toCell: getCell(line.end) }),
        ...(line.end.nodeId === null || !line.end.side ? {} : { toSide: line.end.side }),
        toPosition: getPosition(line.end),
        ...toFileLabels(line),
        startMarker: line.startMarker,
        endMarker: line.endMarker,
        ...(line.markerSize === DEFAULT_MARKER_SIZE ? {} : { markerSize: line.markerSize }),
        ...(line.dashed ? { dashed: true as const } : {}),
        ...(line.double ? { double: true as const } : {}),
        ...(line.color === DEFAULT_LINE_COLOR ? {} : { color: line.color }),
        ...(line.straight ? { straight: true as const } : {}),
        ...(line.summary === '' ? {} : { summary: line.summary }),
        ...(line.detail === '' ? {} : { detail: line.detail }),
        ...(getManualRoute(line, nodeMap) === null ? {} : { manualRoute: true as const }),
        points: routeLine(line, nodeMap).map((point): [number, number] => [round(point.x), round(point.y)]),
    });

    return {
        paper: diagram.paper,
        nodes: (childrenMap.get(null) ?? []).map(toFileNode),
        lines: diagram.lines.map(toFileLine),
    };
}

/** Names of the texts of a line's labels in a file. The name of a label's offset adds `Offset`. */
const LABEL_KEYS = { start: 'startLabel', middle: 'label', end: 'endLabel' } as const satisfies
    Record<LabelPlace, string>;

function toFileLabels(line: DiagramLine): Partial<FileLine> {
    const labels: Partial<FileLine> = {};

    // The label in the middle, which most lines have alone, comes first.
    for (const place of ['middle', 'start', 'end'] as const) {
        const label = line.labels?.[place];
        const key = LABEL_KEYS[place];

        if (label === undefined || label.text.trim() === '')
            continue;

        labels[key] = label.text;

        if (label.offset !== undefined)
            labels[`${key}Offset`] = [round(label.offset.x), round(label.offset.y)];
    }

    return labels;
}

function toSizes(lines: number[], length: number): number[] {
    return [...lines, length].map((value, index) => round(value - (index === 0 ? 0 : lines[index - 1])));
}

/** Writes the styles of a cell's text in the order that people read them. */
function writeTextStyle(target: FileTextStyle, cell: GridCell, type: NodeType): void {
    const writeStyles = (item: FileCharacterStyle, style: TextStyle): void => {
        for (const name of TEXT_STYLE_NAMES) {
            if (style[name])
                item[name] = true;
        }

        if (style.color !== DEFAULT_TEXT_COLOR)
            item.textColor = style.color;
    };

    writeStyles(target, cell);

    if (cell.runs !== undefined) {
        target.runs = cell.runs.map((run) => {
            const fileRun: FileRun = { text: run.text };
            writeStyles(fileRun, run);
            return fileRun;
        });
    }

    if (cell.align !== DEFAULT_TEXT_ALIGNS[type])
        target.align = cell.align;

    if (cell.verticalAlign !== DEFAULT_VERTICAL_ALIGN)
        target.verticalAlign = cell.verticalAlign;

    if (cell.fontSize !== FONT_SIZE)
        target.fontSize = cell.fontSize;

    if (cell.lineSpacing !== DEFAULT_LINE_SPACING)
        target.lineSpacing = cell.lineSpacing;
}

function writePicture(target: FilePicture, { picture }: GridCell, type: NodeType): void {
    if (picture === undefined)
        return;

    target.image = picture.path;

    if (type !== 'image' && picture.fit !== 'contain')
        target.imageFit = picture.fit;
}

function writePadding(target: Pick<FileCell, 'paddingX' | 'paddingY'>, { paddingX, paddingY }: GridCell): void {
    if (paddingY !== undefined)
        target.paddingY = paddingY;

    if (paddingX !== undefined)
        target.paddingX = paddingX;
}

function toFileCell(cell: GridCell, type: NodeType): FileCell {
    const defaultFill = DEFAULT_NODE_FILLS[type];
    const fileCell: FileCell = { row: cell.row, column: cell.column };

    if (cell.rowSpan > 1)
        fileCell.rowSpan = cell.rowSpan;

    if (cell.columnSpan > 1)
        fileCell.columnSpan = cell.columnSpan;

    if (cell.text !== '')
        fileCell.text = cell.text;

    writeTextStyle(fileCell, cell, type);

    writePadding(fileCell, cell);

    if (cell.dashed)
        fileCell.dashed = true;

    if (cell.fill !== defaultFill)
        fileCell.fill = cell.fill;

    writePicture(fileCell, cell, type);
    return fileCell;
}

export function parseDocument(text: string): DiagramDocument {
    let file: unknown;

    try {
        file = JSON.parse(text);
    } catch {
        throw new Error(getMessages().fileFormat.invalidJson);
    }

    if (!isRecord(file) || file.format !== FILE_FORMAT)
        throw new Error(getMessages().fileFormat.notDiagram);

    if (typeof file.version !== 'number' || file.version > FILE_VERSION)
        throw new Error(getMessages().fileFormat.newerVersion);

    // Before version 4, a file held one canvas, with its paper settings under `page`.
    if (file.version < 4)
        return createDocument(readDiagram(file, file.page));

    if (!Array.isArray(file.pages) || file.pages.length === 0)
        throw new Error(getMessages().fileFormat.noPages);

    const ids = new Set<string>();

    return {
        // Before version 7, a file had no memo of its own.
        summary: readText(file.summary),
        detail: readText(file.detail),
        pages: file.pages.map((value: unknown, index) => {
            if (!isRecord(value))
                throw new Error(getMessages().fileFormat.invalidPage);

            const id = typeof value.id === 'string' && value.id !== '' && !ids.has(value.id) ? value.id : createId();
            const name = typeof value.name === 'string' && value.name.trim() !== ''
                ? value.name
                : getMessages().pages.defaultName(index + 1);
            ids.add(id);
            return { id, name, diagram: readDiagram(value, value.paper) };
        }),
    };
}

const NODE_TYPES: readonly NodeType[] = [
    'box', 'ellipse', 'diamond', 'arrow', 'text', 'image', 'start', 'end', 'choice',
];

/** Angles of the directions that arrows had before they turned freely. */
const DIRECTION_ANGLES: Partial<Record<string, number>> = { down: 90, left: 180, up: 270 };

/**
 * Place and shape of an arrow. The rectangle around an arrow at an angle follows from its length and breadth, or from
 * the size of the node when they are missing, and keeps its middle.
 */
function readArrow(node: DiagramNode, value: Record<string, unknown>): Partial<DiagramNode> {
    const arrow = isRecord(value.arrow) ? value.arrow : {};
    const readSize = (size: unknown): number | undefined => {
        return typeof size === 'number' && Number.isFinite(size) && size > 0 ? size : undefined;
    };
    const rotation = normalizeRotation(readNumber(arrow.rotation, DIRECTION_ANGLES[String(value.direction)] ?? 0));
    const isUpright = rotation % 180 === 90;
    const isSlanted = rotation % 90 !== 0;
    const length = (isSlanted ? readSize(arrow.length) : undefined) ?? (isUpright ? node.height : node.width);
    const breadth = (isSlanted ? readSize(arrow.breadth) : undefined) ?? (isUpright ? node.width : node.height);
    const [head, shaft] = [readSize(arrow.head), readSize(arrow.shaft)];
    return withArrowFrame(node, {
        center: getCenter(node),
        rotation,
        length,
        breadth,
        ...(head === undefined ? {} : { head: breadth * head / 100 }),
        ...(shaft === undefined ? {} : { shaft: breadth * shaft / 100 }),
    });
}

/** Reads the nodes and lines of one canvas. */
function readDiagram(file: Record<string, unknown>, paper: unknown): Diagram {
    const nodes: DiagramNode[] = [];
    /** Cells that version 2 titled boxes give to their children: the body cell on the child's side. */
    const titledBoxIds = new Set<string>();

    const readNode = (value: unknown, parentId: string | null): void => {
        if (!isRecord(value) || typeof value.id !== 'string')
            throw new Error(getMessages().fileFormat.invalidNode);

        const isTitledBox = value.type === 'titled-box';
        const type = NODE_TYPES.includes(value.type as NodeType) ? value.type as NodeType : 'box';
        const defaultSize = DEFAULT_NODE_SIZES[type === 'text' ? 'box' : type];
        const node: DiagramNode = {
            id: value.id,
            type,
            parentId,
            x: readNumber(value.x),
            y: readNumber(value.y),
            width: readNumber(value.width, defaultSize.width),
            height: readNumber(value.height, defaultSize.height),
            columnLines: [],
            rowLines: [],
            cells: [],
            // Before version 6, a node had one memo, which is its summary now.
            summary: readText(value.summary ?? value.memo),
            detail: readText(value.detail),
            link: typeof value.link === 'string' ? value.link : '',
        };

        if (type === 'text' && value.fixedSize === true)
            node.fixedSize = true;

        if (type === 'arrow')
            Object.assign(node, readArrow(node, value));

        if (isPair(value.cell))
            node.parentCell = { row: value.cell[0], column: value.cell[1] };

        if (isMarkType(type)) {
            node.cells = createSingleCell(type, '');
        } else if (type === 'image') {
            const picture = readPicture({ image: value.image });
            node.cells = createSingleCell(type, '').map((cell) => (picture === null ? cell : { ...cell, picture }));
        } else if (isTitledBox) {
            readTitledBox(node, value);
            titledBoxIds.add(node.id);
        } else if (Array.isArray(value.cells) && !isFigureType(type)) {
            readGrid(node, value);
        } else {
            const cell = readCell({ ...value, row: 0, column: 0 }, DEFAULT_NODE_FILLS[type], type);
            node.cells = [cell];
        }

        nodes.push(node);

        if (Array.isArray(value.children)) {
            for (const child of value.children)
                readNode(child, value.id);
        }
    };

    for (const node of Array.isArray(file.nodes) ? file.nodes : [])
        readNode(node, null);

    settleParentCells(nodes, titledBoxIds);

    const nodeIds = new Set(nodes.map((node) => node.id));
    const lines: DiagramLine[] = [];

    for (const value of Array.isArray(file.lines) ? file.lines : []) {
        if (!isRecord(value) || typeof value.id !== 'string')
            throw new Error(getMessages().fileFormat.invalidLine);

        const points = Array.isArray(value.points) ? value.points.filter(isPointPair) : [];
        const first = points[0] ?? [0, 0];
        const last = points[points.length - 1] ?? first;

        // An end without a cell, as in files before version 5, attaches to the outer cell at its point.
        const readEnd = (
            nodeId: unknown,
            cell: unknown,
            side: unknown,
            position: unknown,
            point: [number, number],
        ): LineEnd => {
            if (typeof nodeId !== 'string' || !nodeIds.has(nodeId))
                return { nodeId: null, x: point[0], y: point[1] };

            const end: LineEnd = { nodeId, x: point[0], y: point[1] };

            if (isPair(cell))
                end.cell = { row: cell[0], column: cell[1] };

            if (LINE_SIDES.includes(side as LineSide)) {
                end.side = side as LineSide;

                if (typeof position === 'number' && Number.isFinite(position))
                    end.position = position;
            }

            return end;
        };

        const line: DiagramLine = {
            id: value.id,
            start: readEnd(value.from, value.fromCell, value.fromSide, value.fromPosition, first),
            end: readEnd(value.to, value.toCell, value.toSide, value.toPosition, last),
            startMarker: readMarker(value.startMarker, 'none'),
            // Version 1 files have a single arrowhead flag for the end of the line.
            endMarker: readMarker(value.endMarker, value.arrowhead === false ? 'none' : 'arrow'),
            markerSize: readMarkerSize(value.markerSize),
            dashed: value.dashed === true,
            double: value.double === true,
            color: readColor(value.color, DEFAULT_LINE_COLOR),
            straight: value.straight === true,
            summary: readText(value.summary),
            detail: readText(value.detail),
        };

        const labels = readLabels(value);

        if (labels !== undefined)
            line.labels = labels;

        if (value.manualRoute === true && !line.straight && points.length >= 2)
            line.manualRoute = points.map(([x, y]) => ({ x, y }));

        lines.push(line);
    }

    let diagram: Diagram = { nodes, lines };
    diagram = assignLineCells(diagram, buildNodeMap(diagram));

    if (isRecord(paper)) {
        const width = readNumber(paper.width);
        const height = readNumber(paper.height);
        const scale = readNumber(paper.scale, 1);

        if (width > 0 && height > 0 && scale > 0)
            diagram.paper = { width, height, scale, visible: paper.visible !== false };
    }

    return diagram;
}

function readLabels(value: Record<string, unknown>): DiagramLine['labels'] {
    const labels: NonNullable<DiagramLine['labels']> = {};

    for (const place of LABEL_PLACES) {
        const text = value[LABEL_KEYS[place]];
        const offset = value[`${LABEL_KEYS[place]}Offset`];

        if (typeof text === 'string' && text.trim() !== '')
            labels[place] = { text, ...(isPointPair(offset) ? { offset: { x: offset[0], y: offset[1] } } : {}) };
    }

    return Object.keys(labels).length === 0 ? undefined : labels;
}

/** Version 2 titled box: a title row above a body that a divider may split into two cells. */
function readTitledBox(node: DiagramNode, value: Record<string, unknown>): void {
    const fill = readFill(value.fill, DEFAULT_NODE_FILLS.box);
    const dashed = value.dashed === true;
    const title = readCell({ ...value, row: 0, column: 0, fill: value.titleFill ?? fill }, fill, 'box');

    // A titled box without a body is a box with one cell.
    if (node.height <= TITLE_HEIGHT) {
        node.cells = [title];
        return;
    }

    const dividerOffset = typeof value.dividerX === 'number' ? value.dividerX - node.x : null;
    node.rowLines = [TITLE_HEIGHT];

    if (dividerOffset === null || dividerOffset <= 0 || dividerOffset >= node.width) {
        node.cells = [title, createCell(1, 0, '', fill, dashed)];
        return;
    }

    node.columnLines = [dividerOffset];
    node.cells = [
        { ...title, columnSpan: 2 },
        createCell(1, 0, '', fill, dashed),
        createCell(1, 1, '', fill, dashed),
    ];
}

function readGrid(node: DiagramNode, value: Record<string, unknown>): void {
    const toLines = (sizes: unknown, length: number): number[] | null => {
        if (sizes === undefined)
            return [];

        if (!Array.isArray(sizes) || !sizes.every((size) => typeof size === 'number' && size > 0))
            return null;

        // The last size follows from the node's size.
        const lines: number[] = [];

        for (const size of sizes.slice(0, -1))
            lines.push((lines[lines.length - 1] ?? 0) + size);

        return lines.every((line) => line < length) ? lines : null;
    };

    const columnLines = toLines(value.columns, node.width);
    const rowLines = toLines(value.rows, node.height);

    if (columnLines === null || rowLines === null)
        throw new Error(getMessages().fileFormat.invalidGridSize(node.id));

    node.columnLines = columnLines;
    node.rowLines = rowLines;
    node.cells = (value.cells as unknown[]).map((cell) => {
        if (!isRecord(cell))
            throw new Error(getMessages().fileFormat.invalidCell(node.id));

        // A dashed outline on the node itself dashes every cell.
        return readCell({ dashed: value.dashed, ...cell }, DEFAULT_NODE_FILLS[node.type], node.type);
    });

    if (!isValidGrid(node))
        throw new Error(getMessages().fileFormat.gridNotFilled(node.id));
}

function readCell(value: Record<string, unknown>, defaultFill: string, type: NodeType): GridCell {
    const readIndex = (item: unknown, fallback: number): number => {
        return typeof item === 'number' && Number.isInteger(item) ? item : fallback;
    };

    const cell: GridCell = {
        row: readIndex(value.row, -1),
        column: readIndex(value.column, -1),
        rowSpan: readIndex(value.rowSpan, 1),
        columnSpan: readIndex(value.columnSpan, 1),
        text: typeof value.text === 'string' ? value.text : '',
        bold: value.bold === true,
        italic: value.italic === true,
        underline: value.underline === true,
        color: readColor(value.textColor, DEFAULT_TEXT_COLOR),
        align: TEXT_ALIGNS.includes(value.align as TextAlign) ? value.align as TextAlign : DEFAULT_TEXT_ALIGNS[type],
        verticalAlign: VERTICAL_ALIGNS.includes(value.verticalAlign as VerticalAlign)
            ? value.verticalAlign as VerticalAlign
            : DEFAULT_VERTICAL_ALIGN,
        fontSize: typeof value.fontSize === 'number' && value.fontSize > 0 ? value.fontSize : FONT_SIZE,
        lineSpacing: typeof value.lineSpacing === 'number' && value.lineSpacing > 0
            ? value.lineSpacing
            : DEFAULT_LINE_SPACING,
        fill: readFill(value.fill, defaultFill),
        dashed: value.dashed === true,
    };
    const picture = type === 'box' ? readPicture(value) : null;
    const runs = readRuns(value.runs);

    if (picture !== null)
        cell.picture = picture;

    for (const name of ['paddingX', 'paddingY'] as const) {
        const padding = value[name];

        if (type === 'box' && typeof padding === 'number' && padding >= 0)
            cell[name] = Math.min(MAX_CELL_PADDING, padding);
    }

    // Pieces that no longer join to the text, such as after another program changed only the text, are left out.
    if (runs !== null && runs.map((run) => run.text).join('') === cell.text)
        Object.assign(cell, joinTextRuns(runs, getTextStyle(cell)));

    return cell;
}

function readPicture(value: Record<string, unknown>): Picture | null {
    if (typeof value.image !== 'string' || value.image.trim() === '')
        return null;

    return { path: value.image, fit: value.imageFit === 'cover' ? 'cover' : 'contain' };
}

function readRuns(value: unknown): TextRun[] | null {
    if (!Array.isArray(value) || !value.every((run) => isRecord(run) && typeof run.text === 'string'))
        return null;

    return (value as Record<string, unknown>[]).map((run) => ({
        text: run.text as string,
        bold: run.bold === true,
        italic: run.italic === true,
        underline: run.underline === true,
        color: readColor(run.textColor, DEFAULT_TEXT_COLOR),
    }));
}

function readColor(value: unknown, fallback: string): string {
    return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;
}

/**
 * Drops recorded cells that the container lacks, and records the cell of every child of a grid. A child of a
 * version 2 titled box goes into the body cell on the side of the divider that its center lies on.
 */
function settleParentCells(nodes: DiagramNode[], titledBoxIds: Set<string>): void {
    const nodeMap = new Map(nodes.map((node) => [node.id, node]));

    for (const node of nodes) {
        const parent = node.parentId === null ? undefined : nodeMap.get(node.parentId);

        if (parent === undefined || !hasGrid(parent)) {
            delete node.parentCell;
            continue;
        }

        let cell: CellRef;

        if (titledBoxIds.has(parent.id)) {
            const center = getCenter(node);
            cell = parent.cells[getCellIndexAt(parent, { x: center.x, y: parent.y + parent.height })];
        } else {
            cell = parent.cells[getChildCellIndex(parent, node)];
        }

        node.parentCell = { row: cell.row, column: cell.column };
    }
}

function round(value: number): number {
    return Math.round(value * 100) / 100;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readText(value: unknown): string {
    return typeof value === 'string' ? value : '';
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

function isPair(value: unknown): value is [number, number] {
    return Array.isArray(value) && value.length === 2 && value.every((item) => Number.isInteger(item));
}

function isPointPair(value: unknown): value is [number, number] {
    return Array.isArray(value) && value.length === 2 && value.every((item) => typeof item === 'number');
}
