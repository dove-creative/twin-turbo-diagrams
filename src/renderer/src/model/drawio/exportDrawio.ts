import { FONT_SIZE, GRID_SIZE, RELATIONSHIP_MARKERS, TITLE_HEIGHT } from '../constants';
import { getRenderOrder, measureDiagram } from '../diagram';
import { getArrowFrame, getArrowRotation, isSlantedArrow, toArrowOffset, turnSideBack } from '../blockArrow';
import { isFigure } from '../figures';
import { getCellRect, getChildCellIndex, getColumnCount, hasGrid } from '../grid';
import { writeHtmlRuns } from '../htmlText';
import { layOutLabels } from '../lineLabels';
import { isMark } from '../marks';
import { hasMemo } from '../pages';
import type { EmbeddedPictures } from '../pictures';
import {
    DEFAULT_LINE_SPACING,
    DEFAULT_TEXT_ALIGNS,
    DEFAULT_TEXT_COLOR,
    DEFAULT_VERTICAL_ALIGN,
    TEXT_STYLE_NAMES,
} from '../richText';
import type { Diagram, DiagramLine, DiagramNode, DiagramPage, GridCell, LineMarker, LineSide, Point, Rect } from '../types';
import { EDGE_LABEL_POSITIONS, edgeLabelStyle, getEdgeLabelOffset } from './edgeLabels';
import { A4, toDrawioMarkerSize } from './xml';

const MARGIN = 60;
const ARROWS: Record<LineMarker, string> = {
    none: 'none',
    arrow: 'open',
    triangle: 'block',
    'hollow-triangle': 'block',
    diamond: 'diamond',
    'hollow-diamond': 'diamond',
    circle: 'oval',
    'hollow-circle': 'oval',
    one: 'ERone',
    'exactly-one': 'ERmandOne',
    many: 'ERmany',
    'zero-or-one': 'ERzeroToOne',
    'one-or-many': 'ERoneToMany',
    'zero-or-many': 'ERzeroToMany',
};

type Attributes = Record<string, string | number | undefined>;

type Append = (parent: Element, tag: string, attributes?: Attributes) => Element;

/** Writes the pages as the pages of one draw.io file, in the same order, with the given pictures. */
export function exportDrawio(
    pages: readonly Pick<DiagramPage, 'name' | 'diagram'>[],
    pictures: EmbeddedPictures = new Map(),
): string {
    const xml = document.implementation.createDocument(null, 'mxfile');

    const append: Append = (parent, tag, attributes = {}) => {
        const element = xml.createElement(tag);

        for (const [key, value] of Object.entries(attributes)) {
            if (value !== undefined)
                element.setAttribute(key, String(value));
        }

        parent.appendChild(element);
        return element;
    };

    pages.forEach(({ name, diagram }, index) => {
        const sheet = append(xml.documentElement, 'diagram', { id: `page-${index + 1}`, name });
        writePage(sheet, diagram, pictures, append);
    });

    return new XMLSerializer().serializeToString(xml) + '\n';
}

function writePage(sheet: Element, diagram: Diagram, pictures: EmbeddedPictures, append: Append): void {
    // Fit the copy without changing canvas coordinates in the original document.
    const { nodes, routes, bounds } = measureDiagram(diagram);
    const page = diagram.paper ?? (bounds === null ? A4 : {
        width: Math.ceil(bounds.width) + MARGIN * 2,
        height: Math.ceil(bounds.height) + MARGIN * 2,
        visible: true,
        scale: 1,
    });
    const origin = diagram.paper || !bounds ? { x: 0, y: 0 } : { x: bounds.x - MARGIN, y: bounds.y - MARGIN };
    const model = append(sheet, 'mxGraphModel', {
        grid: 1, gridSize: GRID_SIZE, page: Number(page.visible),
        pageWidth: page.width, pageHeight: page.height, pageScale: page.scale,
    });
    const root = append(model, 'root');
    const ids = new Set([...nodes.keys(), ...diagram.lines.map((line) => line.id)]);

    const reserve = (base: string): string => {
        let id = base;

        while (ids.has(id))
            id = '_' + id;

        ids.add(id);
        return id;
    };

    const rootId = reserve('0');
    const layer = reserve('1');

    if (diagram.paper) {
        append(root, 'mxCell', { id: rootId });
    } else {
        const data = append(root, 'UserObject', {
            id: rootId, label: '', ttdOriginX: origin.x, ttdOriginY: origin.y,
            ttdFitWidth: page.width, ttdFitHeight: page.height,
        });
        append(data, 'mxCell');
    }

    append(root, 'mxCell', { id: layer, parent: rootId });

    // Child coordinates in draw.io are relative to the top left of their container. A box with several cells is a
    // container of one rectangle per cell, and its children go into the rectangles of their cells.
    const containers = new Set(diagram.nodes.map((node) => node.parentId));
    const cellIds = new Map<string, string[]>();

    for (const node of getRenderOrder(diagram)) {
        const parent = node.parentId === null ? undefined : nodes.get(node.parentId);
        const parentCell = parent !== undefined && isCellGrid(parent) ? getChildCellIndex(parent, node) : -1;
        const parentId = parentCell >= 0 ? cellIds.get(parent!.id)![parentCell] : parent?.id ?? layer;
        const base = parentCell >= 0 ? getCellRect(parent!, parent!.cells[parentCell]) : parent ?? origin;
        const link = node.link;
        const isUrl = /^(https?:|mailto:|obsidian:)/i.test(link);
        const isGrid = isCellGrid(node);
        const bodyFontSize = isSwimlane(node) ? node.cells[1].fontSize : FONT_SIZE;
        const data = append(root, 'UserObject', {
            id: node.id,
            label: isGrid ? '' : getLabel(node.cells[0]),
            ttdLineSpacing: isGrid ? undefined : getLineSpacing(node.cells[0]),
            ttdPadding: isGrid ? undefined : getPadding(node.cells[0]),
            ttdBodyPadding: isSwimlane(node) ? getPadding(node.cells[1]) : undefined,
            ttdBodyFontSize: bodyFontSize === FONT_SIZE ? undefined : bodyFontSize,
            ttdFixedSize: node.fixedSize ? 1 : undefined,
            // Without a text, it would come back as a choice mark.
            ttdDiamond: node.type === 'diamond' ? 1 : undefined,
            ttdSummary: node.summary || undefined,
            ttdDetail: node.detail || undefined,
            link: isUrl ? link : undefined,
            ttdLink: !isUrl && link ? link : undefined,
            ttdColumns: isGrid ? toSizes(node.columnLines, node.width) : undefined,
            ttdRows: isGrid ? toSizes(node.rowLines, node.height) : undefined,
        });
        const rect = getShapeRect(node);
        const cell = append(data, 'mxCell', {
            vertex: 1, parent: parentId, style: nodeStyle(node, containers.has(node.id) || isGrid, pictures),
        });
        append(cell, 'mxGeometry', {
            x: rect.x - base.x, y: rect.y - base.y, width: rect.width, height: rect.height, as: 'geometry',
        });

        if (isGrid) {
            cellIds.set(node.id, node.cells.map((gridCell) => {
                const rect = getCellRect(node, gridCell);
                const id = reserve(`${node.id}-cell-${gridCell.row}-${gridCell.column}`);
                const cellData = append(root, 'UserObject', {
                    id,
                    label: getLabel(gridCell),
                    ttdLineSpacing: getLineSpacing(gridCell),
                    ttdPadding: getPadding(gridCell),
                    ttdCell: [gridCell.row, gridCell.column, gridCell.rowSpan, gridCell.columnSpan].join(','),
                });
                const vertex = append(cellData, 'mxCell', {
                    vertex: 1, parent: node.id, style: cellStyle(node, gridCell, pictures),
                });
                append(vertex, 'mxGeometry', {
                    x: rect.x - node.x, y: rect.y - node.y, width: rect.width, height: rect.height, as: 'geometry',
                });
                return id;
            }));
        }

        if (!isSwimlane(node))
            continue;

        // draw.io has no divider in a swimlane, so a free line inside the box marks each line between body cells.
        for (const [index, offset] of node.columnLines.entries()) {
            const divider = append(root, 'UserObject', {
                id: reserve(`${node.id}-divider${index === 0 ? '' : index + 1}`), label: '', ttdDivider: 1,
            });
            const edge = append(divider, 'mxCell', {
                edge: 1, parent: node.id, connectable: 0, style: 'endArrow=none;startArrow=none;strokeColor=#111111;',
            });
            const geometry = append(edge, 'mxGeometry', { relative: 1, as: 'geometry' });
            append(geometry, 'mxPoint', { x: offset, y: TITLE_HEIGHT, as: 'sourcePoint' });
            append(geometry, 'mxPoint', { x: offset, y: node.height, as: 'targetPoint' });
        }
    }

    for (const [index, line] of diagram.lines.entries()) {
        const points = routes[index];
        const start = line.start.nodeId === null ? undefined : nodes.get(line.start.nodeId);
        const end = line.end.nodeId === null ? undefined : nodes.get(line.end.nodeId);
        const first = points[0];
        const last = points[points.length - 1];
        const style = `rounded=0;strokeColor=${line.color};edgeStyle=none;` + (line.dashed ? 'dashed=1;' : '')
            + doubleStyle(line)
            + (line.straight ? 'ttdStraight=1;' : '')
            + markerStyle('start', line.startMarker, line.markerSize)
            + markerStyle('end', line.endMarker, line.markerSize)
            + anchorStyle('exit', start, first, line.start.side)
            + anchorStyle('entry', end, last, line.end.side);
        const labels = layOutLabels(line, points);
        const middleLabel = labels.find(({ place }) => place === 'middle');
        const label = middleLabel && line.labels!.middle!.text;
        // An object around the edge carries the memo, as one does for each box.
        const data = hasMemo(line)
            ? append(root, 'UserObject', {
                id: line.id, label: label ?? '',
                ttdSummary: line.summary || undefined, ttdDetail: line.detail || undefined,
            })
            : null;
        const edge = append(data ?? root, 'mxCell', {
            ...(data === null ? { id: line.id, value: label } : {}),
            parent: layer, edge: 1, source: start?.id, target: end?.id,
            style: style + (middleLabel ? edgeLabelStyle(line, middleLabel) : ''),
        });
        const geometry = append(edge, 'mxGeometry', { relative: 1, as: 'geometry' });
        const project = (point: Point) => ({ x: point.x - origin.x, y: point.y - origin.y });

        if (!start)
            append(geometry, 'mxPoint', { ...project(first), as: 'sourcePoint' });

        if (!end)
            append(geometry, 'mxPoint', { ...project(last), as: 'targetPoint' });

        if (points.length > 2) {
            const waypoints = append(geometry, 'Array', { as: 'points' });

            for (const point of points.slice(1, -1))
                append(waypoints, 'mxPoint', project(point));
        }

        if (middleLabel)
            append(geometry, 'mxPoint', { ...getEdgeLabelOffset(middleLabel, points), as: 'offset' });

        // An edge has one label, so the labels at its ends are cells inside it.
        for (const label of labels.filter(({ place }) => place !== 'middle')) {
            const cell = append(root, 'mxCell', {
                id: reserve(`${line.id}-${label.place}-label`), parent: line.id, vertex: 1, connectable: 0,
                value: line.labels![label.place]!.text, style: 'edgeLabel;resizable=0;' + edgeLabelStyle(line, label),
            });
            const place = append(cell, 'mxGeometry', {
                x: EDGE_LABEL_POSITIONS[label.place], relative: 1, as: 'geometry',
            });
            append(place, 'mxPoint', { ...getEdgeLabelOffset(label, points), as: 'offset' });
        }
    }
}

/**
 * A box with a title row above one body row of plain cells looks like a draw.io swimlane, and draw.io users expect
 * one. Its body cells share one background and text size and have no text, and all of its cells share one border
 * style. A swimlane has no text size for its body, so an exported copy keeps it aside. It has no pictures either, so a
 * box with one is no swimlane.
 */
function isSwimlane(node: DiagramNode): boolean {
    if (node.rowLines.length !== 1 || node.rowLines[0] !== TITLE_HEIGHT)
        return false;

    const [title, ...body] = node.cells;
    return node.cells.every((cell) => cell.picture === undefined)
        && title.row === 0 && title.columnSpan === getColumnCount(node)
        && body.every((cell) => cell.row === 1 && cell.rowSpan === 1 && cell.columnSpan === 1 && cell.text === ''
            && hasDefaultText(cell) && cell.fontSize === body[0].fontSize && cell.fill === body[0].fill
            && cell.dashed === title.dashed && cell.paddingX === body[0].paddingX
            && cell.paddingY === body[0].paddingY);
}

/** Whether a cell's text settings besides the size are all defaults, so that an empty cell has only that to keep. */
function hasDefaultText(cell: GridCell): boolean {
    return TEXT_STYLE_NAMES.every((name) => !cell[name]) && cell.color === DEFAULT_TEXT_COLOR
        && cell.align === DEFAULT_TEXT_ALIGNS.box && cell.verticalAlign === DEFAULT_VERTICAL_ALIGN
        && cell.lineSpacing === DEFAULT_LINE_SPACING;
}

/** A box with several cells that is not a swimlane, which draw.io gets as one rectangle per cell. */
function isCellGrid(node: DiagramNode): boolean {
    return hasGrid(node) && !isSwimlane(node);
}

function toSizes(lines: number[], length: number): string {
    return [...lines, length].map((value, index) => value - (index === 0 ? 0 : lines[index - 1])).join(',');
}

/** Label of a cell: its text, or HTML while its styles vary within the text. */
function getLabel(cell: GridCell): string {
    return cell.runs === undefined ? cell.text : writeHtmlRuns(cell.runs, cell);
}

/** Line spacing of a cell, which draw.io has no style for, when it is not the default. */
/** Padding of a cell as `x,y`, which only this editor reads. */
function getPadding({ paddingX, paddingY }: GridCell): string | undefined {
    return paddingX === undefined && paddingY === undefined ? undefined : `${paddingX ?? ''},${paddingY ?? ''}`;
}

function getLineSpacing(cell: GridCell): number | undefined {
    return cell.lineSpacing === DEFAULT_LINE_SPACING ? undefined : cell.lineSpacing;
}

/** Label settings of a cell. `fontStyle` and `fontColor` hold the styles of the whole text. */
function textStyle(cell: GridCell): string {
    const fontStyle = Number(cell.bold) + (cell.italic ? 2 : 0) + (cell.underline ? 4 : 0);
    return `html=${Number(cell.runs !== undefined)};whiteSpace=wrap;rounded=0;fontSize=${cell.fontSize};`
        + `fontStyle=${fontStyle};fontColor=${cell.color};align=${cell.align};verticalAlign=${cell.verticalAlign};`;
}

/** draw.io writes a data address in a style without its `;base64`, since a semicolon ends an item of the style. */
function toStyleAddress(address: string): string {
    return address.replace(';base64,', ',');
}

/**
 * Picture of a cell, at the size that it has whole in the cell. draw.io cannot cut the edges of a picture to fill a
 * cell, so a picture that covers its cell shows whole as well.
 */
function pictureStyle(node: DiagramNode, cell: GridCell, pictures: EmbeddedPictures): string {
    const embedded = cell.picture && pictures.get(cell.picture.path);

    if (embedded === undefined)
        return '';

    // A vector image may tell no size, and then takes that of the cell.
    const rect = getCellRect(node, cell);
    const width = embedded.size.width || rect.width;
    const height = embedded.size.height || rect.height;
    const scale = Math.min(rect.width / width, rect.height / height);
    return `shape=label;imageAlign=center;imageVerticalAlign=middle;imageWidth=${Math.round(width * scale)};`
        + `imageHeight=${Math.round(height * scale)};image=${toStyleAddress(embedded.address)};`;
}

function nodeStyle(node: DiagramNode, hasChildren: boolean, pictures: EmbeddedPictures): string {
    // The symbols of draw.io's own state diagrams.
    if (node.type === 'choice')
        return 'rhombus;fillColor=#ffffff;strokeColor=#111111;';

    if (isMark(node))
        return `ellipse;shape=${node.type}State;fillColor=#111111;strokeColor=#111111;`;

    const [first] = node.cells;

    if (node.type === 'image') {
        const embedded = first.picture && pictures.get(first.picture.path);
        return embedded === undefined
            ? 'dashed=1;strokeColor=#9ca3af;fillColor=#f3f4f6;'
            : `shape=image;aspect=fixed;imageAspect=1;image=${toStyleAddress(embedded.address)};`;
    }

    const common = textStyle(first) + `dashed=${Number(first.dashed)};`;

    if (node.type === 'arrow')
        return arrowStyle(node) + `strokeColor=#111111;fillColor=${first.fill};` + common;

    if (isFigure(node)) {
        const shape = node.type === 'ellipse' ? 'ellipse' : 'rhombus';
        return `${shape};strokeColor=#111111;fillColor=${first.fill};` + common;
    }

    if (isSwimlane(node)) {
        return `swimlane;startSize=${TITLE_HEIGHT};horizontal=1;collapsible=0;strokeColor=#111111;`
            + `fillColor=${first.fill};swimlaneFillColor=${node.cells[1].fill};` + common;
    }

    // The cells of a grid draw its background and border. Where a dashed cell meets a solid one, draw.io draws both
    // rectangles, so the line looks solid as in the editor.
    const isGrid = hasGrid(node);
    const fill = isGrid ? 'none' : first.fill;
    const border = isGrid || (node.type === 'text' && !first.dashed) ? 'none' : '#111111';
    const shape = node.type === 'text' ? 'text;' : hasChildren ? 'container=1;collapsible=0;' : '';
    const picture = isGrid ? '' : pictureStyle(node, first, pictures);
    return shape + picture + `strokeColor=${border};fillColor=${fill};` + common;
}

function cellStyle(node: DiagramNode, cell: GridCell, pictures: EmbeddedPictures): string {
    return 'container=1;collapsible=0;' + pictureStyle(node, cell, pictures) + textStyle(cell)
        + `dashed=${Number(cell.dashed)};strokeColor=#111111;fillColor=${cell.fill};`;
}

/** Directions of draw.io shapes at right angles, clockwise from the one that shapes have by themselves. */
const DRAWIO_DIRECTIONS = ['east', 'south', 'west', 'north'] as const;

/** Style of a block arrow. Its connection points are measured on the arrow as it shows, not as it points east. */
function arrowStyle(node: DiagramNode): string {
    const { rotation, length, breadth, head, shaft } = getArrowFrame(node);
    const angle = isSlantedArrow(node) ? `rotation=${rotation};` : `direction=${DRAWIO_DIRECTIONS[rotation / 90]};`;
    return `shape=singleArrow;${angle}anchorPointDirection=0;arrowWidth=${shaft / breadth};arrowSize=${head / length};`;
}

/** Rectangle of a shape in draw.io, which turns an arrow at an angle around its middle. */
function getShapeRect(node: DiagramNode): Rect {
    if (!isSlantedArrow(node))
        return node;

    const { center, length, breadth } = getArrowFrame(node);
    return { x: center.x - length / 2, y: center.y - breadth / 2, width: length, height: breadth };
}

/**
 * Style of a double line. The link shape of draw.io draws two strokes but no end markers, so a line with markers keeps
 * them on a single stroke, and only notes for this editor that it is double.
 */
function doubleStyle({ double, startMarker, endMarker }: DiagramLine): string {
    if (!double)
        return '';

    return startMarker === 'none' && endMarker === 'none' ? 'shape=link;width=4;' : 'ttdDouble=1;';
}

function markerStyle(side: 'start' | 'end', marker: LineMarker, size: number): string {
    const isOpen = marker === 'arrow' || marker.startsWith('hollow-') || RELATIONSHIP_MARKERS.includes(marker);
    return `${side}Arrow=${ARROWS[marker]};${side}Fill=${Number(!isOpen)};`
        + `${side}Size=${toDrawioMarkerSize(size, marker)};`;
}

/**
 * A connection point on the outline keeps a fixed side in draw.io as well. Turning the perimeter off marks an
 * automatic end, so draw.io draws the editor's route exactly and the end stays automatic when imported again.
 */
function anchorStyle(prefix: 'entry' | 'exit', node: DiagramNode | undefined, point: Point, side?: LineSide): string {
    if (!node || !node.width || !node.height)
        return '';

    let x = (point.x - node.x) / node.width;
    let y = (point.y - node.y) / node.height;

    // draw.io turns the connection points of a turned shape with it.
    if (isSlantedArrow(node)) {
        const frame = getArrowFrame(node);
        const offset = toArrowOffset(frame, point);
        x = offset.x / frame.length + 0.5;
        y = offset.y / frame.breadth + 0.5;
    }

    const place = `${prefix}X=${x};${prefix}Y=${y};`;

    if (side === undefined)
        return `${place}${prefix}Perimeter=0;`;

    // The shaft of an arrow lies inside its sides, where draw.io would move a point on a side to the rectangle around
    // the arrow. The point stays with the perimeter off, and the side is noted for this editor
    // as on an arrow that points right, with the point, which tells whether draw.io moved the end since.
    return node.type === 'arrow' ? `${place}${prefix}Perimeter=0;ttd${prefix}Side=${turnSideBack(side, getArrowRotation(node))},${x},${y};` : place;
}
