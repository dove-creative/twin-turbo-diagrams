import { getMessages } from '../../i18n/messages';
import { DEFAULT_LINE_COLOR, DEFAULT_NODE_SIZES, FONT_SIZE, LINE_SIDES, TITLE_HEIGHT } from '../constants';
import { buildNodeMap } from '../diagram';
import { distanceToPolyline, getBottom, getCenter, getRight } from '../geometry';
import {
    compareCells,
    createCell,
    createSingleCell,
    findCellIndex,
    getCellIndexAt,
    getCellRect,
    getChildCellIndex,
    hasGrid,
    isValidGrid,
} from '../grid';
import { normalizeColor } from '../htmlText';
import { getAttachPoint, assignLineCells, getEndPosition, resolveEndCell, withEndPosition } from '../lineCells';
import { joinTextLines, joinTextRuns, PLAIN_STYLE, TEXT_ALIGNS, VERTICAL_ALIGNS } from '../richText';
import { fromArrowOffset, getTurnedSize, normalizeRotation, turnSide, withArrowFrame } from '../blockArrow';
import { isFigureType, type FigureType } from '../figures';
import type { MarkType } from '../marks';
import { getManualRoute, routeLine } from '../routing';
import { measureWidestWord } from '../textMeasure';
import type {
    CellRef,
    Diagram,
    DiagramLine,
    DiagramNode,
    GridCell,
    LineEnd,
    LineMarker,
    LineSide,
    Memo,
    Point,
    TextAlign,
    VerticalAlign,
} from '../types';
import {
    getStartSize,
    getTitleShift,
    isTitledBox,
    readCells,
    readLabel,
    readPadding,
    resolveCells,
    type Cell,
    type DrawioChange,
    type Report,
} from './cells';
import { readEdgeLabels } from './edgeLabels';
import { mergeTouchingBoxes } from './mergeBoxes';
import { restoreTtc } from './restoreTtc';
import { A4, DRAWIO_MARKER_SIZE, fromDrawioMarkerSize, numberAttribute } from './xml';

/** Shapes of draw.io's state diagrams that become marks. */
const MARK_TYPES: Partial<Record<string, MarkType>> = { startState: 'start', endState: 'end', rhombus: 'choice' };

/** Shapes that become figures. A double ellipse, an attribute with several values in an ERD, loses its inner line. */
const FIGURE_TYPES: Partial<Record<string, FigureType>> = {
    ellipse: 'ellipse',
    doubleEllipse: 'ellipse',
    rhombus: 'diamond',
    singleArrow: 'arrow',
};

/** Angles of the directions of draw.io shapes, which point east by themselves. */
const DIRECTION_ANGLES: Partial<Record<string, number>> = { south: 90, west: 180, north: 270 };
const MIRRORED_SIDES: Partial<Record<string, LineSide>> = { top: 'bottom', bottom: 'top' };

export interface DrawioImport {
    diagram: Diagram;
    changes: Map<DrawioChange, number>;
}

export interface DrawioImportOptions {
    /** Merges boxes that share a whole side into one box with a cell for each. */
    mergeTouching: boolean;
    /** Restores TTC cards drawn as separate shapes. It merges touching boxes as well. */
    recoverTtc: boolean;
}

export function importDrawio(model: Element, options: DrawioImportOptions): DrawioImport {
    const changes = new Map<DrawioChange, number>();
    const report: Report = (change) => changes.set(change, (changes.get(change) ?? 0) + 1);
    const { cells, root } = readCells(model);
    const data = root.data;
    const origin = { x: numberAttribute(data, 'ttdOriginX'), y: numberAttribute(data, 'ttdOriginY') };
    const { vertices, edges } = resolveCells(cells, root, origin, report);
    const layers = Array.from(cells.values()).filter((item) => item.kind === 'layer' && item.parent === root.id
        && item.cell.getAttribute('visible') !== '0');

    if (layers.length > 1)
        report('mergedLayers');

    const swimlaneIds = new Set<string>();
    const grids = readGrids(vertices.map(({ cell }) => cell), report);
    const cellOwners = new Map<string, { gridId: string; cell: CellRef | null }>();

    for (const [gridId, grid] of grids) {
        for (const [partId, cell] of grid.parts)
            cellOwners.set(partId, { gridId, cell });
    }

    // The parts of a grid, such as the rectangles of its cells, become its cells, and their children become
    // children of the grid.
    const containerIds = new Set(vertices.map(({ parentId }) => parentId));
    const diagram: Diagram = {
        nodes: vertices.filter(({ cell }) => !cellOwners.has(cell.id)).map(({ cell, position, parentId }) => {
            const owner = parentId === null ? undefined : cellOwners.get(parentId);
            const grid = grids.get(cell.id);
            const holdsNodes = grid !== undefined || containerIds.has(cell.id);
            const node = readNode(cell, position, owner?.gridId ?? parentId, grid !== undefined, holdsNodes, report);

            if (owner?.cell)
                node.parentCell = { row: owner.cell.row, column: owner.cell.column };

            if (grid !== undefined) {
                Object.assign(node, { type: 'box', columnLines: grid.columnLines, rowLines: grid.rowLines });
                node.cells = grid.cells;
            } else if (hasGrid(node)) {
                swimlaneIds.add(node.id);
            }

            return node;
        }),
        lines: [],
    };
    const width = numberAttribute(model, 'pageWidth', A4.width);
    const height = numberAttribute(model, 'pageHeight', A4.height);
    const scale = numberAttribute(model, 'pageScale', 1);
    const visible = model.getAttribute('page') !== '0';
    const hasPaper = ['page', 'pageWidth', 'pageHeight', 'pageScale'].some((key) => model.hasAttribute(key));
    const autoFit = width === numberAttribute(data, 'ttdFitWidth') && height === numberAttribute(data, 'ttdFitHeight')
        && scale === 1 && visible;

    if (width <= 0 || height <= 0 || scale <= 0)
        throw new Error(getMessages().drawio.invalidPageSize);

    if (hasPaper && !autoFit)
        diagram.paper = { width, height, scale, visible };

    const nodes = buildNodeMap(diagram);
    const dividers = new Map<string, number[]>();

    for (const node of nodes.values()) {
        if (node.link.startsWith('#') && !nodes.has(node.link.slice(1)))
            report('missingLinkTarget');
    }

    for (const { cell: item, position: base, labels: labelCells } of edges) {
        turnConnectionPoints(item, vertices.map(({ cell }) => cell), report);

        const parent = item.parent === null ? undefined : nodes.get(item.parent);

        if (item.data.getAttribute('ttdDivider') === '1' && parent !== undefined && swimlaneIds.has(parent.id)) {
            const point = item.geometry?.querySelector('mxPoint[as="sourcePoint"]') ?? null;
            const offset = numberAttribute(point, 'x');

            if (offset > 0 && offset < parent.width)
                dividers.set(parent.id, [...dividers.get(parent.id) ?? [], offset]);
            else
                report('outerDividers');

            continue;
        }

        // An attached end keeps its connection point, or the middle of the shape it was drawn to, which picks its
        // cell once the boxes are final.
        const endPoint = (key: 'source' | 'target'): LineEnd | null => {
            const cellId = item.cell.getAttribute(key);
            const owner = cellId === null ? undefined : cellOwners.get(cellId);
            const id = cellId === null ? null : owner?.gridId ?? cellId;
            const point = item.geometry?.querySelector(`mxPoint[as="${key}Point"]`) ?? null;
            const node = id === null ? undefined : nodes.get(id);

            if (node) {
                const prefix = key === 'source' ? 'exit' : 'entry';
                const side = readSide(item.style, prefix, report);
                const ownerCell = owner?.cell ? findCellIndex(node, owner.cell) : -1;
                const at = readConnectionPoint(item.style, prefix, node)
                    ?? getCenter(ownerCell >= 0 ? getCellRect(node, node.cells[ownerCell]) : node);
                return withEndPosition(node, { nodeId: node.id, ...at, ...(side ? { side } : {}) });
            }

            if (!point)
                return null;

            if (id)
                report('looseLineEnds');

            return { nodeId: null, ...readPoint(point, base) };
        };

        const start = endPoint('source');
        const end = endPoint('target');

        if (!start || !end) {
            report('missingLineEnds');
            continue;
        }

        const { style } = item;
        const startMarker = marker(style.startArrow ?? 'none', style.startFill, report);
        // The link shape of draw.io is a double line, which has no arrowhead unless it names one.
        const isLink = style.shape === 'link';
        const endMarker = marker(style.endArrow ?? (isLink ? 'none' : 'classic'), style.endFill, report);
        const [sizedMarker, size] = endMarker === 'none'
            ? [startMarker, Number(style.startSize ?? style.endSize)]
            : [endMarker, Number(style.endSize)];
        const line: DiagramLine = {
            id: item.id, start, end, startMarker, endMarker, dashed: style.dashed === '1',
            double: isLink || style.ttdDouble === '1',
            markerSize: fromDrawioMarkerSize(
                Number.isFinite(size) && size > 0 ? size : DRAWIO_MARKER_SIZE,
                sizedMarker,
            ),
            color: readStrokeColor(style.strokeColor),
            straight: false,
            ...readMemo(item.data),
        };
        const points = Array.from(item.geometry?.querySelectorAll('Array[as="points"] > mxPoint') ?? []);

        if (points.length === 0)
            line.straight = isStraight(style, line, nodes);

        const route = routeLine(line, nodes).slice(1, -1);
        const changedPath = points.length > 0 && (points.length !== route.length || points.some((point, i) => {
            const { x, y } = readPoint(point, base);
            return Math.abs(route[i].x - x) > 0.01 || Math.abs(route[i].y - y) > 0.01;
        }));

        const manualRoute = changedPath && style.curved !== '1'
            ? readManualRoute(style, line, nodes, points.map((point) => readPoint(point, base)))
            : null;

        if (manualRoute !== null)
            line.manualRoute = manualRoute;
        else if (style.curved === '1' || changedPath)
            report('manualRoutes');

        if (style.strokeWidth !== undefined && Number(style.strokeWidth) !== 1)
            report('lineWidths');

        if (item.data.getAttribute('link'))
            report('lineLinks');

        const labels = readEdgeLabels(item, labelCells, line, routeLine(line, nodes), report);

        if (labels !== undefined)
            line.labels = labels;

        diagram.lines.push(line);
    }

    for (const [nodeId, offsets] of dividers)
        splitSwimlaneBody(nodes.get(nodeId)!, offsets);

    // A child of a swimlane goes into the body cell on its side of the dividers.
    for (const node of diagram.nodes) {
        const parent = node.parentId === null ? undefined : nodes.get(node.parentId);

        if (parent === undefined || !hasGrid(parent) || node.parentCell !== undefined)
            continue;

        const point = swimlaneIds.has(parent.id) ? { x: getCenter(node).x, y: getBottom(parent) } : getCenter(node);
        const cell = parent.cells[getCellIndexAt(parent, point)];
        node.parentCell = { row: cell.row, column: cell.column };
    }

    const merged = options.mergeTouching || options.recoverTtc ? mergeTouchingBoxes(diagram, cells, report) : diagram;
    const restored = options.recoverTtc ? restoreTtc(merged, cells, report) : merged;
    return { diagram: orderByCell(attachLineCells(restored, report)), changes };
}

/**
 * Gives each attached end the outer cell at its connection point, once merging has made the boxes final. A line drawn
 * to one of the merged boxes keeps the cell that the box became. A fixed end keeps its place along the part of its side
 * that its cell covers, away from the corners. A path kept as drawn becomes automatic again if the final boxes route
 * it the same way.
 */
function attachLineCells(diagram: Diagram, report: Report): Diagram {
    const nodes = buildNodeMap(diagram);
    const placeEnd = (end: LineEnd): LineEnd => {
        const node = end.nodeId === null ? undefined : nodes.get(end.nodeId);

        if (node === undefined || end.side === undefined)
            return end;

        const placed = withEndPosition(node, end);
        const position = getEndPosition(node, placed);
        const point = getAttachPoint(node, node.cells[resolveEndCell(node, placed)], end.side, position);

        if (Math.abs(point.x - end.x) > 0.02 || Math.abs(point.y - end.y) > 0.02)
            report('movedConnections');

        return position === undefined ? placed : { ...placed, position };
    };
    const placedLines = diagram.lines.map((line) => {
        return { ...line, start: placeEnd(line.start), end: placeEnd(line.end) };
    });
    const attached = assignLineCells({ ...diagram, lines: placedLines }, nodes);
    const isSamePath = (first: Point[], second: Point[]) => first.length === second.length
        && first.every((point, index) => Math.hypot(point.x - second[index].x, point.y - second[index].y) < 0.01);
    const lines = attached.lines.map((line) => {
        if (line.manualRoute === undefined)
            return line;

        const { manualRoute: _, ...automatic } = line;
        return isSamePath(routeLine(line, nodes), routeLine(automatic, nodes)) ? automatic : line;
    });
    return { ...attached, lines };
}

/**
 * Whether a line without waypoints runs straight at an angle. draw.io draws one so without an edge style. Where the
 * editor's own route joins two boxes in one horizontal or vertical segment, that route stays, so that boxes drawn a
 * little out of line do not tilt their line. Lines of figures keep their angle, as those that fan out from an entity
 * do.
 */
function isStraight(style: Cell['style'], line: DiagramLine, nodes: ReadonlyMap<string, DiagramNode>): boolean {
    const hasEdgeStyle = ![undefined, 'none'].includes(style.edgeStyle) && style.noEdgeStyle !== '1';

    if (hasEdgeStyle || style.curved === '1')
        return false;

    if (style.ttdStraight === '1')
        return true;

    const [from, to] = routeLine({ ...line, straight: true }, nodes);
    const isSlanted = Math.abs(from.x - to.x) > 0.01 && Math.abs(from.y - to.y) > 0.01;
    const joinsFigure = [line.start, line.end].some(({ nodeId }) => {
        const type = nodeId === null ? undefined : nodes.get(nodeId)?.type;
        return type !== undefined && type !== 'arrow' && isFigureType(type);
    });
    return isSlanted && (joinsFigure || routeLine(line, nodes).length > 2);
}

/**
 * Measures the connection points of a line on the rectangles around turned arrows. draw.io measures them on the arrow as
 * it points east, unless the arrow says otherwise, and always before it rotates.
 */
function turnConnectionPoints({ cell, style }: Cell, vertices: Cell[], report: Report): void {
    for (const [key, prefix] of [['source', 'exit'], ['target', 'entry']] as const) {
        const item = vertices.find(({ id }) => id === cell.getAttribute(key));
        const shape = item?.style;
        const x = Number(style[`${prefix}X`] ?? NaN);
        const y = Number(style[`${prefix}Y`] ?? NaN);
        const [notedSide, ...notedPoint] = (style[`ttd${prefix}Side`] ?? '').split(',');
        const isNoteValid = shape?.shape === 'singleArrow' && notedPoint.length === 2
            && Math.abs(Number(notedPoint[0]) - x) < 0.0001 && Math.abs(Number(notedPoint[1]) - y) < 0.0001;

        // A line that was connected anew in draw.io is no longer on the side that the export noted.
        if (isNoteValid) {
            // The note tells the side of an arrow that points right. A mirrored arrow has its two sides swapped.
            const isMirrored = (shape!.flipH === '1') !== (shape!.flipV === '1');
            const side = isMirrored ? MIRRORED_SIDES[notedSide] ?? notedSide : notedSide;
            const turned = getDirectionAngle(shape!) + (Number(shape!.rotation) || 0);
            style[`ttd${prefix}Side`] = turnSide(side as LineSide, turned);
        } else {
            delete style[`ttd${prefix}Side`];
        }

        if (item === undefined || shape?.shape !== 'singleArrow' || !Number.isFinite(x + y))
            continue;

        const angle = shape.anchorPointDirection === '0' ? 0 : DIRECTION_ANGLES[shape.direction ?? ''] ?? 0;
        const turned = { 0: [x, y], 90: [1 - y, x], 180: [1 - x, 1 - y], 270: [y, 1 - x] }[angle]!;

        if (shape.flipH === '1')
            turned[0] = 1 - turned[0];

        if (shape.flipV === '1')
            turned[1] = 1 - turned[1];

        [style[`${prefix}X`], style[`${prefix}Y`]] = turned.map(String);
        const rotation = Number(shape.rotation) || 0;

        if (rotation === 0)
            continue;

        const width = numberAttribute(item.geometry, 'width', 120);
        const height = numberAttribute(item.geometry, 'height', 40);
        const side = readSide(style, prefix, report);
        const size = getTurnedSize(width, height, normalizeRotation(rotation));
        const point = fromArrowOffset(
            { center: { x: 0.5, y: 0.5 }, rotation, length: width, breadth: height, head: 0, shaft: 0 },
            { x: (turned[0] - 0.5) * width, y: (turned[1] - 0.5) * height },
        );
        style[`${prefix}X`] = String(0.5 + (point.x - 0.5) / size.width);
        style[`${prefix}Y`] = String(0.5 + (point.y - 0.5) / size.height);

        // The editor's own files already name the side as it shows.
        if (side !== undefined && style[`ttd${prefix}Side`] === undefined)
            style[`ttd${prefix}Side`] = turnSide(side, rotation);
    }
}

/** Angle that a draw.io arrow points at before it rotates. */
function getDirectionAngle(style: Cell['style']): number {
    let angle = DIRECTION_ANGLES[style.direction ?? ''] ?? 0;

    if (style.flipH === '1')
        angle = 180 - angle;

    if (style.flipV === '1')
        angle = 360 - angle;

    return normalizeRotation(angle);
}

/** The arrow of a draw.io shape, with the angle that its direction and its rotation give together. */
function readArrow(node: DiagramNode, style: Cell['style']): DiagramNode {
    const angle = getDirectionAngle(style);
    const isUpright = angle % 180 === 90;
    const length = isUpright ? node.height : node.width;
    const breadth = isUpright ? node.width : node.height;
    // The shares that draw.io takes when the style names none.
    const readShare = (value: string | undefined, fallback: number): number => {
        const share = Number(value ?? NaN);
        return Number.isFinite(share) ? Math.min(1, Math.max(0, share)) : fallback;
    };
    return withArrowFrame(node, {
        center: getCenter(node),
        rotation: angle + (Number(style.rotation) || 0),
        length,
        breadth,
        head: length * readShare(style.arrowSize, 0.2),
        shaft: breadth * readShare(style.arrowWidth, 0.3),
    });
}

/** Canvas position of an end's connection point, whether draw.io fixes the end there or not. */
function readConnectionPoint(style: Cell['style'], prefix: 'exit' | 'entry', node: DiagramNode): Point | null {
    const x = Number(style[`${prefix}X`] ?? NaN);
    const y = Number(style[`${prefix}Y`] ?? NaN);

    if (!Number.isFinite(x) || !Number.isFinite(y))
        return null;

    return { x: node.x + x * node.width, y: node.y + y * node.height };
}

/**
 * Puts the children of each box with several cells in the order of their cells, keeping their order within a cell.
 * draw.io keeps the children of a cell inside its rectangle, so a box exported and imported again gets them in this
 * order. Children of different cells do not overlap, so their drawing order does not matter.
 */
function orderByCell(diagram: Diagram): Diagram {
    const nodes = buildNodeMap(diagram);
    const getCellIndex = (node: DiagramNode): number => {
        const parent = node.parentId === null ? undefined : nodes.get(node.parentId);
        return parent === undefined || !hasGrid(parent) ? 0 : getChildCellIndex(parent, node);
    };
    const queues = new Map<string | null, DiagramNode[]>();

    for (const node of diagram.nodes)
        queues.set(node.parentId, [...queues.get(node.parentId) ?? [], node]);

    for (const queue of queues.values())
        queue.sort((a, b) => getCellIndex(a) - getCellIndex(b));

    // Each sibling takes the place of the sibling that the sorted order puts before it.
    return { ...diagram, nodes: diagram.nodes.map((node) => queues.get(node.parentId)!.shift()!) };
}

interface Grid {
    columnLines: number[];
    rowLines: number[];
    cells: GridCell[];
    /**
     * draw.io shapes that make up the grid, such as the rectangles of its cells, each with the cell it became. A
     * shape that became no cell, such as a table row or a separator, has none.
     */
    parts: Map<string, CellRef | null>;
}

/** Distance within which two edges drawn by hand count as one. */
const TOLERANCE = 0.5;

/**
 * Boxes that come with their own cells: grids that the editor exported, UML classes and tables. A shape whose parts
 * do not fill a grid keeps its parts as boxes.
 */
function readGrids(vertices: Cell[], report: Report): Map<string, Grid> {
    const grids = new Map<string, Grid>();
    const childrenOf = (box: Cell) => vertices.filter((item) => item.parent === box.id);

    for (const box of vertices) {
        let grid: Grid | null | undefined;

        if (box.data.hasAttribute('ttdColumns'))
            grid = readExportedGrid(box, childrenOf(box), report);
        else if (isTitledBox(box) && box.style.childLayout === 'stackLayout')
            grid = readClass(box, childrenOf(box), vertices, report);
        else if (box.style.shape === 'table')
            grid = readTable(box, childrenOf(box), vertices, report);

        if (grid)
            grids.set(box.id, grid);
    }

    return grids;
}

/** A box that the editor exported with column and row sizes, holding one rectangle per cell. */
function readExportedGrid(box: Cell, children: Cell[], report: Report): Grid | null {
    const toLines = (text: string | null, length: number): number[] | null => {
        const sizes = (text ?? '').split(',').map(Number);

        if (sizes.some((size) => !Number.isFinite(size) || size <= 0)
            || Math.abs(sizes.reduce((sum, size) => sum + size, 0) - length) > TOLERANCE)
            return null;

        const lines: number[] = [];

        for (const size of sizes.slice(0, -1))
            lines.push((lines[lines.length - 1] ?? 0) + size);

        return lines;
    };

    const width = numberAttribute(box.geometry, 'width');
    const height = numberAttribute(box.geometry, 'height');
    const columnLines = toLines(box.data.getAttribute('ttdColumns'), width);
    const rowLines = toLines(box.data.getAttribute('ttdRows'), height);
    const parts = children.filter((item) => item.data.hasAttribute('ttdCell'));
    const cells = parts.map((part): GridCell => {
        const [row, column, rowSpan, columnSpan] = (part.data.getAttribute('ttdCell') ?? '').split(',').map(Number);
        const fill = color(part.style.fillColor, '#ffffff', report);

        // The picture of a cell stays behind, as an image becomes a box.
        if (part.style.image)
            report('unsupportedShapes');

        return { ...createCell(row, column, '', fill, part.style.dashed === '1'), rowSpan, columnSpan,
            ...readLabel(part, report) };
    });
    const grid: Grid = {
        columnLines: columnLines ?? [],
        rowLines: rowLines ?? [],
        cells,
        parts: new Map(parts.map((part, index) => [part.id, cells[index]])),
    };

    if (columnLines === null || rowLines === null || !isValidGrid({ ...grid, width, height })) {
        report('mismatchedCells');
        return null;
    }

    return grid;
}

/**
 * A UML class: a swimlane that stacks text rows, with separator lines between its compartments. Each compartment
 * becomes a cell below the title, holding the text of its rows.
 */
function readClass(box: Cell, children: Cell[], vertices: Cell[], report: Report): Grid | null {
    const width = numberAttribute(box.geometry, 'width');
    const isRow = (item: Cell) => item.style.shape === 'text' || item.style.shape === 'line';
    const spansBox = (item: Cell) => Math.abs(numberAttribute(item.geometry, 'x')) <= TOLERANCE
        && Math.abs(numberAttribute(item.geometry, 'width', width) - width) <= TOLERANCE;
    const hasChildren = (item: Cell) => vertices.some((other) => other.parent === item.id);
    const texts = children.filter((item) => item.style.shape === 'text');

    if (texts.length === 0 || !children.every((item) => isRow(item) && spansBox(item) && !hasChildren(item)))
        return null;

    // A header lower than the editor's title moves the rows down, and the box grows by as much.
    const shift = getTitleShift(box);
    const height = numberAttribute(box.geometry, 'height') + shift;
    const top = (item: Cell) => numberAttribute(item.geometry, 'y') + shift;
    const rowLines = [getStartSize(box) + shift];

    for (const separator of children.filter((item) => item.style.shape === 'line').sort((a, b) => top(a) - top(b))) {
        const line = top(separator) + numberAttribute(separator.geometry, 'height') / 2;

        if (line > rowLines[rowLines.length - 1] + TOLERANCE && line < height - TOLERANCE)
            rowLines.push(line);
    }

    const silent: Report = () => undefined;
    const dashed = box.style.dashed === '1';
    const title = { ...createCell(0, 0, '', color(box.style.fillColor, '#ffffff', silent), dashed),
        ...readLabel(box, silent) };
    const fill = color(box.style.swimlaneFillColor, 'none', silent);
    const edges = [...rowLines, height];
    const compartments = rowLines.map((line, index) => {
        const rows = texts.filter((item) => {
            const center = top(item) + numberAttribute(item.geometry, 'height') / 2;
            return center >= line && center < edges[index + 1];
        }).sort((a, b) => top(a) - top(b)).map((item) => readLabel(item, report));
        // The rows of a compartment stack from its top, so their shared layout becomes the cell's layout. The cell
        // takes the size of its first row.
        const isShared = (key: 'align' | 'verticalAlign') => rows.every((row) => row[key] === rows[0][key]);
        return {
            ...createCell(index + 1, 0, '', fill, dashed),
            ...joinTextRuns(joinTextLines(rows), PLAIN_STYLE),
            align: rows.length > 0 && isShared('align') ? rows[0].align : 'center',
            verticalAlign: rows.length > 0 && isShared('verticalAlign') ? rows[0].verticalAlign : 'middle',
            fontSize: rows.length > 0 ? rows[0].fontSize : title.fontSize,
        };
    });

    report('classCompartments');
    return {
        columnLines: [],
        rowLines,
        cells: [title, ...compartments],
        parts: new Map(children.map((item) => [item.id, null])),
    };
}

/** A draw.io table: rows that hold one rectangle per cell. A merged cell spans the rows and columns it covers. */
function readTable(box: Cell, rows: Cell[], vertices: Cell[], report: Report): Grid | null {
    const width = numberAttribute(box.geometry, 'width');
    const height = numberAttribute(box.geometry, 'height');
    const y = (item: Cell) => numberAttribute(item.geometry, 'y');
    const sortedRows = [...rows].sort((a, b) => y(a) - y(b));
    const parts = sortedRows.flatMap((row) => vertices.filter((item) => item.parent === row.id).map((item) => ({
        item,
        left: numberAttribute(item.geometry, 'x'),
        top: y(row) + y(item),
    })));

    if (sortedRows.length === 0 || sortedRows.some((row) => row.style.shape !== 'tableRow') || parts.length === 0)
        return null;

    const toLines = (values: number[], length: number): number[] => values
        .filter((value) => value > TOLERANCE && value < length - TOLERANCE)
        .sort((a, b) => a - b)
        .filter((value, index, sorted) => index === 0 || value - sorted[index - 1] > TOLERANCE);
    const columnLines = toLines(parts.flatMap(({ item, left }) => {
        return [left, left + numberAttribute(item.geometry, 'width')];
    }), width);
    const rowLines = toLines(sortedRows.flatMap((row) => [y(row), y(row) + numberAttribute(row.geometry, 'height')])
        .concat(parts.flatMap(({ item, top }) => [top, top + numberAttribute(item.geometry, 'height')])), height);
    const indexOf = (lines: number[], length: number, value: number): number => {
        const edges = [0, ...lines, length];
        return edges.reduce((best, edge, index) => {
            return Math.abs(edge - value) < Math.abs(edges[best] - value) ? index : best;
        }, 0);
    };
    const tableFill = color(box.style.fillColor, '#ffffff', report);
    const cells = parts.map(({ item, left, top }): GridCell => {
        const column = indexOf(columnLines, width, left);
        const row = indexOf(rowLines, height, top);
        const fillColor = item.style.fillColor;
        const fill = fillColor === undefined || fillColor === 'none' || fillColor === 'default'
            ? tableFill
            : color(fillColor, tableFill, report);
        return {
            ...createCell(row, column, '', fill, item.style.dashed === '1' || box.style.dashed === '1'),
            ...readLabel(item, report),
            rowSpan: indexOf(rowLines, height, top + numberAttribute(item.geometry, 'height')) - row,
            columnSpan: indexOf(columnLines, width, left + numberAttribute(item.geometry, 'width')) - column,
        };
    }).sort(compareCells);
    const grid: Grid = {
        columnLines,
        rowLines,
        cells,
        parts: new Map<string, CellRef | null>([
            ...sortedRows.map((row): [string, null] => [row.id, null]),
            ...parts.map(({ item, left, top }): [string, CellRef] => [item.id, {
                row: indexOf(rowLines, height, top),
                column: indexOf(columnLines, width, left),
            }]),
        ]),
    };

    if (!isValidGrid({ ...grid, width, height })) {
        report('mismatchedTables');
        return null;
    }

    report('tables');
    return grid;
}

/** Splits the body row of a swimlane at the dividers, and the title spans every column. */
function splitSwimlaneBody(node: DiagramNode, offsets: number[]): void {
    if (node.rowLines.length !== 1)
        return;

    const columnLines = [...new Set(offsets)].sort((a, b) => a - b);
    const [title, body] = node.cells;
    node.columnLines = columnLines;
    node.cells = [
        { ...title, columnSpan: columnLines.length + 1 },
        ...[body, ...columnLines].map((_, column) => ({ ...body, column })),
    ];
}

/**
 * A box, figure or text. A box that comes with its own cells takes them from its grid afterwards. A figure that
 * holds other shapes becomes a box, since a figure holds none.
 */
function readNode(
    item: Cell,
    position: Point,
    parentId: string | null,
    isGrid: boolean,
    holdsNodes: boolean,
    report: Report,
): DiagramNode {
    const { id, geometry, data, style } = item;
    const markType = MARK_TYPES[style.shape ?? ''];

    // A mark has no text, so one with a label becomes a figure or a box as other shapes do.
    if (markType !== undefined && item.label === '' && !data.hasAttribute('ttdDiamond')) {
        const size = DEFAULT_NODE_SIZES[markType];
        return {
            id, type: markType, parentId, ...position,
            width: Math.max(1, numberAttribute(geometry, 'width', size.width)),
            height: Math.max(1, numberAttribute(geometry, 'height', size.height)),
            columnLines: [],
            rowLines: [],
            cells: createSingleCell(markType, ''),
            ...readNotes(data, report),
        };
    }

    const shape = style.shape ?? (style.strokeColor === 'none' && style.fillColor === 'none' ? 'text' : 'rectangle');
    const figureType = holdsNodes || style.image ? undefined : FIGURE_TYPES[shape];
    const type = figureType ?? (shape === 'text' ? 'text' : isTitledBox(item) ? 'titled-box' : 'box');
    const shift = getTitleShift(item);

    if (type === 'box' && !isGrid && (shape !== 'rectangle' || style.image))
        report('unsupportedShapes');

    if (style.rounded === '1' || (type !== 'arrow' && Number(style.rotation)) || style.gradientColor || style.shadow === '1')
        report('shapeEffects');

    // The rectangles of an exported grid draw its border.
    if (hasCustomStroke(style) || (type !== 'text' && style.strokeColor === 'none' && !data.hasAttribute('ttdColumns')))
        report('borders');

    if ((style.align && !TEXT_ALIGNS.includes(style.align as TextAlign))
        || (style.verticalAlign && !VERTICAL_ALIGNS.includes(style.verticalAlign as VerticalAlign)))
        report('textAlignment');

    if (shift > 0)
        report('lowHeaders');
    else if (type === 'titled-box' && Number(style.startSize) !== TITLE_HEIGHT)
        report('headerHeights');

    const title = color(style.fillColor, type === 'text' || shape === 'group' ? 'none' : '#ffffff', report);
    const fill = type === 'titled-box' ? color(style.swimlaneFillColor, 'none', report) : title;
    const width = Math.max(1, numberAttribute(geometry, 'width', 120));
    const height = Math.max(type === 'titled-box' ? TITLE_HEIGHT : 1, numberAttribute(geometry, 'height', 40) + shift);
    // A swimlane is a box with a title row above its body row. One without a body has only the title.
    const dashed = style.dashed === '1';
    const label: GridCell = { ...createCell(0, 0, '', title, dashed), ...readLabel(item, report) };
    const hasBody = type === 'titled-box' && height > TITLE_HEIGHT;
    const bodySize = Number(data.getAttribute('ttdBodyFontSize'));
    const bodyFontSize = Number.isFinite(bodySize) && bodySize > 0 ? bodySize : FONT_SIZE;
    // The editor's font can be wider than draw.io's, so a text grows until it breaks none of its words. One whose size
    // the user set in the editor keeps it.
    const fixedSize = type === 'text' && data.getAttribute('ttdFixedSize') === '1';
    const fittedWidth = type === 'text' && !fixedSize ? Math.max(width, measureWidestWord(label)) : width;

    if (fittedWidth > width)
        report('widenedText');

    const body: GridCell = {
        ...createCell(1, 0, '', fill, dashed), fontSize: bodyFontSize,
        ...readPadding(data, 'ttdBodyPadding'),
    };
    const node: DiagramNode = {
        id, type: type === 'titled-box' ? 'box' : type, parentId, ...position, width: fittedWidth, height,
        ...(fixedSize ? { fixedSize } : {}),
        columnLines: [],
        rowLines: hasBody ? [TITLE_HEIGHT] : [],
        cells: hasBody ? [label, body] : [label],
        ...readNotes(data, report),
    };
    return type === 'arrow' ? readArrow(node, style) : node;
}

function readNotes(data: Element, report: Report): Pick<DiagramNode, 'summary' | 'detail' | 'link'> {
    let link = data.getAttribute('link') ?? data.getAttribute('ttdLink') ?? '';

    if (/^(javascript|data|vbscript):/i.test(link.trim())) {
        link = '';
        report('unsupportedLinks');
    }

    return { ...readMemo(data), link };
}

function readMemo(data: Element): Memo {
    return {
        // A tooltip written in draw.io is a short note, as a summary is.
        summary: data.getAttribute('ttdSummary') ?? data.getAttribute('tooltip') ?? '',
        detail: data.getAttribute('ttdDetail') ?? '',
    };
}

/** Line color of a draw.io edge. `default`, `none` and colors that cannot be read take the default ink. */
function readStrokeColor(value: string | undefined): string {
    const color = value === undefined || ['default', 'none'].includes(value) ? null : normalizeColor(value);
    return color ?? DEFAULT_LINE_COLOR;
}

function hasCustomStroke(style: Cell['style']): boolean {
    return style.shape === 'doubleEllipse' || style.double === '1'
        || (style.strokeWidth !== undefined && Number(style.strokeWidth) !== 1)
        || (style.strokeColor !== undefined && !['default', '#111111', '#000000', 'none'].includes(style.strokeColor));
}

/** draw.io fixes an end that has a connection point. A point on a side keeps the end on that side. */
function readSide(style: Cell['style'], prefix: 'exit' | 'entry', report: Report) {
    const xText = style[`${prefix}X`];
    const yText = style[`${prefix}Y`];
    const x = Number(xText);
    const y = Number(yText);
    const notedSide = LINE_SIDES.find((item) => item === style[`ttd${prefix}Side`]);

    if (notedSide !== undefined)
        return notedSide;

    if (xText === undefined || yText === undefined || style[`${prefix}Perimeter`] === '0'
        || !Number.isFinite(x) || !Number.isFinite(y))
        return undefined;

    // Distance from each side and position along it, both relative to the box size.
    const sides: [LineSide, number, number][] = [
        ['top', y, x],
        ['right', 1 - x, y],
        ['bottom', 1 - y, x],
        ['left', x, y],
    ];
    const side = sides.find(([, distance, along]) => {
        return Math.abs(distance) < 0.000001 && along > 0.000001 && along < 0.999999;
    })?.[0];

    if (!side)
        report('offSideConnections');

    return side;
}

/**
 * Waypoints that run only horizontally and vertically and leave each box head-on become a route the user shaped.
 * draw.io draws such a path through its waypoints with or without an orthogonal edge style.
 */
function readManualRoute(
    style: Cell['style'],
    line: DiagramLine,
    nodes: ReadonlyMap<string, DiagramNode>,
    waypoints: Point[],
): Point[] | null {
    const getTerminal = (end: LineEnd, prefix: 'exit' | 'entry', next: Point): Point | null => {
        const node = end.nodeId === null ? undefined : nodes.get(end.nodeId);

        if (!node)
            return { x: end.x, y: end.y };

        const x = Number(style[`${prefix}X`] ?? NaN);
        const y = Number(style[`${prefix}Y`] ?? NaN);

        if (Number.isFinite(x) && Number.isFinite(y))
            return { x: node.x + x * node.width, y: node.y + y * node.height };

        // A floating end meets the outline where a horizontal or vertical segment from the next point does.
        const isWithinX = next.x >= node.x && next.x <= getRight(node);
        const isWithinY = next.y >= node.y && next.y <= getBottom(node);

        if (isWithinX && !isWithinY)
            return { x: next.x, y: next.y > getBottom(node) ? getBottom(node) : node.y };

        if (isWithinY && !isWithinX)
            return { x: next.x > getRight(node) ? getRight(node) : node.x, y: next.y };

        return null;
    };

    const start = getTerminal(line.start, 'exit', waypoints[0]);
    const end = getTerminal(line.end, 'entry', waypoints[waypoints.length - 1]);

    if (start === null || end === null)
        return null;

    const path = [start, ...waypoints, end];
    const fitted = getManualRoute({ ...line, manualRoute: path }, nodes);
    const isSamePath = fitted !== null
        && path.every((point) => distanceToPolyline(point, fitted) < 0.01)
        && fitted.every((point) => path.some((other) => Math.hypot(other.x - point.x, other.y - point.y) < 0.01));
    return isSamePath ? fitted : null;
}

function readPoint(point: Element, base: Point): Point {
    return { x: base.x + numberAttribute(point, 'x'), y: base.y + numberAttribute(point, 'y') };
}

function color(value: string | undefined, fallback: string, report: Report): string {
    if (!value || value === 'default')
        return fallback;

    if (/^(none|#[0-9a-f]{6})$/i.test(value))
        return value.toLowerCase();

    report('backgrounds');
    return fallback;
}

function marker(arrow: string, fill: string | undefined, report: Report): LineMarker {
    switch (arrow) {
        case 'none':
            return 'none';
        case 'open':
        case 'openThin':
            return 'arrow';
        case 'block':
        case 'blockThin':
        case 'classic':
        case 'classicThin':
            return fill === '0' ? 'hollow-triangle' : 'triangle';
        case 'diamond':
        case 'diamondThin':
            return fill === '0' ? 'hollow-diamond' : 'diamond';
        case 'oval':
            return fill === '0' ? 'hollow-circle' : 'circle';
        case 'ERone':
            return 'one';
        case 'ERmandOne':
            return 'exactly-one';
        case 'ERmany':
            return 'many';
        case 'ERzeroToOne':
            return 'zero-or-one';
        case 'ERoneToMany':
            return 'one-or-many';
        case 'ERzeroToMany':
            return 'zero-or-many';
        default:
            report('lineMarkers');
            return 'arrow';
    }
}
