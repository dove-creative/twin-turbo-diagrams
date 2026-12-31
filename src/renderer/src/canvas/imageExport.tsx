import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { getMessages } from '../i18n/messages';
import { FONT_FAMILY, FONT_SIZE, LABEL_FONT_SIZE, TRANSPARENT_FILL } from '../model/constants';
import { buildNodeMap, getRenderOrder } from '../model/diagram';
import { getFigureOutline, isFigure } from '../model/figures';
import { hasGrid } from '../model/grid';
import { getMarkShapes, isMark } from '../model/marks';
import { holdsText, type EmbeddedPictures } from '../model/pictures';
import { getTextRuns } from '../model/richText';
import { layOutLabels, type LabelLayout } from '../model/lineLabels';
import { routeLine } from '../model/routing';
import { getFontMetrics, type FontMetrics } from '../model/textMeasure';
import type { Diagram, DiagramLine, DiagramNode, GridCell, Point, Rect, TextRun } from '../model/types';
import {
    getMarkerCorners, getMarkerPath, getMarkerTransform, INK, isFilledMarker, MARKER_STROKE_WIDTH, type RouteEnd,
} from './lineMarkers';
import { getLineShape, LABEL_TEXT_ANCHORS, LINE_DASH_ARRAY, type LineShape } from './LinesLayer';
import { BORDER_DASH_ARRAY, getBorderLines, getCellBox, NodeView } from './NodeView';

// Pictures of the whole diagram. The nodes are laid out off screen by the same elements as on the canvas, and each
// line of their text becomes SVG text at the place that the browser gave it, so that text wraps as on the screen.

/** Space around the drawing. */
const MARGIN = 20;
const BACKGROUND = '#ffffff';
/** Color in place of a picture whose file is missing, as on the canvas. */
const MISSING_PICTURE_FILL = '#f3f4f6';
/** Close to the dashed CSS border of a text node on the canvas. */
const TEXT_BORDER_DASH_ARRAY = '3 3';
/** A PNG image has twice the pixels of the canvas at 100% for sharp text, unless that makes it too large. */
const PNG_SCALE = 2;
/** Longest side of a canvas that Chromium draws. */
const MAX_CANVAS_SIDE = 16384;
/** Longest side of a PDF page, 200 inches at 96 pixels each, which PDF readers accept. */
const MAX_PDF_SIDE = 200 * 96;

export interface DiagramImage {
    /** Size in pixels at 100%. */
    width: number;
    height: number;
    /** SVG text of the image, `scale` times as large as the diagram at 100%. */
    toSvg(scale?: number): string;
}

interface DrawnLine extends LineShape {
    line: DiagramLine;
    labels: LabelLayout[];
}

/** Text of a cell, in its size. */
interface LabelText {
    runs: TextRun[];
    fontSize: number;
    metrics: FontMetrics;
}

/** One line of text in one style, or part of one. */
interface TextPiece {
    x: number;
    top: number;
    height: number;
    text: string;
    run: TextRun;
}

/** Texts of a node as SVG, and the boxes of its labels, which a large text takes past the node's edges. */
interface NodeText {
    markup: string;
    labels: Rect[];
}

type Attributes = Record<string, string | number | undefined>;

/** Draws the diagram with the given pictures, or returns `null` when it has nothing to draw. */
export function drawDiagram(diagram: Diagram, pictures: EmbeddedPictures = new Map()): DiagramImage | null {
    const nodeMap = buildNodeMap(diagram);
    const nodes = getRenderOrder(diagram);
    const lines = diagram.lines.map((line): DrawnLine => {
        const route = routeLine(line, nodeMap);
        return { line, ...getLineShape(line, route), labels: layOutLabels(line, route) };
    });
    const texts = layOutTexts(nodes);
    const boxes = [
        ...nodes,
        ...texts.flatMap((text) => text.labels),
        ...lines.flatMap((line) => line.labels.map((label) => label.rect)),
    ];
    const bounds = getBounds(boxes, lines);

    if (bounds === null)
        return null;

    const content = [
        element('rect', { ...bounds, fill: BACKGROUND }),
        ...nodes.map((node, index) => drawNode(node, texts[index].markup, pictures)),
        ...lines.map(drawLine),
    ].join('');

    return {
        width: bounds.width,
        height: bounds.height,
        toSvg: (scale = 1) => element('svg', {
            xmlns: 'http://www.w3.org/2000/svg',
            width: bounds.width * scale,
            height: bounds.height * scale,
            viewBox: [bounds.x, bounds.y, bounds.width, bounds.height].join(' '),
            'font-family': FONT_FAMILY.replaceAll('"', "'"),
            'font-size': FONT_SIZE,
        }, content),
    };
}

export async function toPng(image: DiagramImage): Promise<Uint8Array> {
    const scale = Math.min(PNG_SCALE, MAX_CANVAS_SIDE / Math.max(image.width, image.height));
    const picture = new Image();
    picture.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(image.toSvg(scale))}`;
    await picture.decode();

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));

    if (blob === null)
        throw new Error(getMessages().document.cannotMakePng);

    return new Uint8Array(await blob.arrayBuffer());
}

/** SVG text to print on a PDF page of the diagram's size, made smaller if the page would be too large. */
export function toPdfSvg(image: DiagramImage): string {
    return image.toSvg(Math.min(1, MAX_PDF_SIDE / Math.max(image.width, image.height)));
}

function getBounds(boxes: Rect[], lines: DrawnLine[]): Rect | null {
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;

    const add = (point: Point): void => {
        left = Math.min(left, point.x);
        top = Math.min(top, point.y);
        right = Math.max(right, point.x);
        bottom = Math.max(bottom, point.y);
    };

    for (const box of boxes) {
        add(box);
        add({ x: box.x + box.width, y: box.y + box.height });
    }

    for (const { line, strokes, start, end } of lines) {
        strokes.flat().forEach(add);

        if (start !== null)
            getMarkerCorners(line.startMarker, line.markerSize, start).forEach(add);

        if (end !== null)
            getMarkerCorners(line.endMarker, line.markerSize, end).forEach(add);
    }

    if (left > right)
        return null;

    const x = Math.floor(left - MARGIN);
    const y = Math.floor(top - MARGIN);
    return { x, y, width: Math.ceil(right + MARGIN) - x, height: Math.ceil(bottom + MARGIN) - y };
}

/** SVG text of each node's labels, laid out by the canvas elements. */
function layOutTexts(nodes: DiagramNode[]): NodeText[] {
    const host = document.createElement('div');
    host.style.cssText = 'position: fixed; left: 0; top: 0; visibility: hidden; pointer-events: none';
    document.body.append(host);
    const root = createRoot(host);

    try {
        flushSync(() => root.render(nodes.map((node) => (
            <NodeView key={node.id} node={node} editingCell={null} slide={null} />
        ))));

        const origin = host.getBoundingClientRect();
        let clipCount = 0;
        const nextClipId = (): string => `clip-${++clipCount}`;

        return nodes.map((node, index) => {
            const labels = [...host.children[index].querySelectorAll<HTMLElement>('.node-label')];
            const cells = holdsText(node) ? node.cells : [];
            const markup = cells.map((cell, cellIndex) => {
                const text = {
                    runs: getTextRuns(cell),
                    fontSize: cell.fontSize,
                    metrics: getFontMetrics(cell.fontSize),
                };
                return writeLabel(labels[cellIndex], text, origin, nextClipId);
            }).join('');
            return {
                markup,
                labels: labels.map((label) => {
                    const { left, top, width, height } = label.getBoundingClientRect();
                    return { x: left - origin.left, y: top - origin.top, width, height };
                }),
            };
        });
    } finally {
        root.unmount();
        host.remove();
    }
}

/** Writes the visible text of a label, line by line, at the places that the browser laid it out. */
function writeLabel(
    label: HTMLElement,
    { runs, fontSize, metrics }: LabelText,
    origin: DOMRect,
    nextClipId: () => string,
): string {
    // Only a label that hides lines clips its text, a little outside its box.
    const { overflowY, overflowClipMargin } = getComputedStyle(label);
    const clips = overflowY === 'clip';
    const clipMargin = clips ? parseFloat(overflowClipMargin) || 0 : 0;
    const box = label.getBoundingClientRect();
    const bounds = new DOMRect(
        box.x - clipMargin,
        box.y - clipMargin,
        box.width + clipMargin * 2,
        box.height + clipMargin * 2,
    );
    const range = document.createRange();
    const pieces: TextPiece[] = [];
    let isClipped = false;

    Array.from(label.children).forEach((span, index) => {
        const text = span.firstChild;

        if (!(text instanceof Text))
            return;

        let piece: TextPiece | null = null;
        let offset = 0;

        for (const char of text.data) {
            range.setStart(text, offset);
            range.setEnd(text, offset + char.length);
            offset += char.length;
            const rect = range.getBoundingClientRect();

            // A label clips the text that does not fit, which then starts a new piece where it shows again.
            if (char === '\n' || (clips && !overlaps(rect, bounds))) {
                piece = null;
                continue;
            }

            if (clips && char.trim() !== '' && !contains(bounds, rect))
                isClipped = true;

            if (piece !== null && Math.abs(rect.top - piece.top) < 1) {
                piece.text += char;
            } else {
                const x = rect.left - origin.left;
                piece = { x, top: rect.top, height: rect.height, text: char, run: runs[index] };
                pieces.push(piece);
            }
        }
    });

    const markup = pieces.map((piece, index) => {
        // Spaces at the end of a line take no room on the canvas.
        const next = pieces[index + 1];
        const text = next === undefined || Math.abs(next.top - piece.top) >= 1 ? piece.text.trimEnd() : piece.text;
        const { run } = piece;

        return text === '' ? '' : element('text', {
            x: piece.x,
            y: piece.top - origin.top + (piece.height - metrics.height) / 2 + metrics.ascent,
            'xml:space': 'preserve',
            'font-size': fontSize === FONT_SIZE ? undefined : fontSize,
            'font-weight': run.bold ? 700 : undefined,
            'font-style': run.italic ? 'italic' : undefined,
            'text-decoration': run.underline ? 'underline' : undefined,
            fill: run.color,
        }, escapeXml(text));
    }).join('');

    if (!isClipped || markup === '')
        return markup;

    const id = nextClipId();
    const clip = {
        x: bounds.left - origin.left,
        y: bounds.top - origin.top,
        width: bounds.width,
        height: bounds.height,
    };
    return element('clipPath', { id }, element('rect', clip)) + element('g', { 'clip-path': `url(#${id})` }, markup);
}

function overlaps(rect: DOMRect, bounds: DOMRect): boolean {
    return rect.right > bounds.left && rect.left < bounds.right && rect.bottom > bounds.top && rect.top < bounds.bottom;
}

function contains(bounds: DOMRect, rect: DOMRect): boolean {
    const tolerance = 0.5;
    return rect.left >= bounds.left - tolerance && rect.right <= bounds.right + tolerance
        && rect.top >= bounds.top - tolerance && rect.bottom <= bounds.bottom + tolerance;
}

/** Pictures lie inside the border of a box, which is one pixel wide. An image has none. */
function drawPicture(node: DiagramNode, cell: GridCell, pictures: EmbeddedPictures): string {
    if (cell.picture === undefined)
        return '';

    const box = getCellBox(node, cell);
    const { x, y, width, height } = node.type === 'image'
        ? node
        : { ...box, x: node.x + 1 + box.x, y: node.y + 1 + box.y };
    const embedded = pictures.get(cell.picture.path);

    if (embedded === undefined)
        return element('rect', { x, y, width, height, fill: MISSING_PICTURE_FILL });

    const preserveAspectRatio = `xMidYMid ${cell.picture.fit === 'cover' ? 'slice' : 'meet'}`;
    return element('image', { x, y, width, height, preserveAspectRatio, href: embedded.address });
}

function drawNode(node: DiagramNode, text: string, pictures: EmbeddedPictures): string {
    const parts: string[] = [];

    const fill = (box: Rect, color: string): void => {
        if (color !== TRANSPARENT_FILL)
            parts.push(element('rect', { x: box.x, y: box.y, width: box.width, height: box.height, fill: color }));
    };

    if (hasGrid(node)) {
        // Cells lie inside the node's border, which is one pixel wide.
        for (const cell of node.cells) {
            const box = getCellBox(node, cell);
            fill({ ...box, x: node.x + 1 + box.x, y: node.y + 1 + box.y }, cell.fill);
        }
    } else if (isFigure(node)) {
        const { tag, attributes } = getFigureOutline(node);
        const [cell] = node.cells;
        parts.push(element(tag, {
            ...attributes,
            transform: `translate(${node.x} ${node.y})`,
            fill: cell.fill,
            stroke: INK,
            'stroke-dasharray': cell.dashed ? BORDER_DASH_ARRAY : undefined,
        }));
    } else {
        fill(node, node.cells[0].fill);
    }

    parts.push(...node.cells.map((cell) => drawPicture(node, cell, pictures)));

    if (node.type === 'text' && node.cells[0].dashed) {
        parts.push(element('rect', {
            x: node.x + 0.5,
            y: node.y + 0.5,
            width: node.width - 1,
            height: node.height - 1,
            fill: 'none',
            stroke: INK,
            'stroke-dasharray': TEXT_BORDER_DASH_ARRAY,
        }));
    }

    if (isMark(node)) {
        for (const { tag, attributes, isFilled } of getMarkShapes(node)) {
            parts.push(element(tag, {
                ...attributes,
                transform: `translate(${node.x} ${node.y})`,
                fill: isFilled ? INK : BACKGROUND,
                stroke: isFilled ? undefined : INK,
            }));
        }
    }

    parts.push(text);

    if (node.type === 'box') {
        for (const { x1, y1, x2, y2, dashed } of getBorderLines(node)) {
            parts.push(element('line', {
                x1: node.x + x1,
                y1: node.y + y1,
                x2: node.x + x2,
                y2: node.y + y2,
                stroke: INK,
                'stroke-dasharray': dashed ? BORDER_DASH_ARRAY : undefined,
            }));
        }
    }

    return parts.join('');
}

function drawLine({ line, strokes, start, end, labels }: DrawnLine): string {
    if (strokes[0].length < 2)
        return '';

    const parts = strokes.map((points) => element('polyline', {
        points: points.map((point) => `${formatNumber(point.x)},${formatNumber(point.y)}`).join(' '),
        fill: 'none',
        stroke: line.color,
        'stroke-linejoin': 'round',
        'stroke-dasharray': line.dashed ? LINE_DASH_ARRAY : undefined,
    }));

    const drawMarker = (marker: DiagramLine['startMarker'], routeEnd: RouteEnd | null): void => {
        const path = routeEnd === null ? null : getMarkerPath(marker, line.markerSize);

        if (path === null || routeEnd === null)
            return;

        const { tip, angle } = routeEnd;
        parts.push(element('path', {
            d: path,
            transform: getMarkerTransform({ tip: { x: round(tip.x), y: round(tip.y) }, angle: round(angle) }),
            fill: isFilledMarker(marker) ? line.color : 'none',
            stroke: line.color,
            'stroke-width': MARKER_STROKE_WIDTH,
            'stroke-linejoin': 'miter',
        }));
    };

    drawMarker(line.startMarker, start);
    drawMarker(line.endMarker, end);

    for (const { align, lines } of labels) {
        parts.push(...lines.filter(({ text }) => text.trim() !== '').map(({ text, x, y }) => element('text', {
            x,
            y,
            'xml:space': 'preserve',
            'font-size': LABEL_FONT_SIZE,
            'text-anchor': LABEL_TEXT_ANCHORS[align],
            fill: line.color,
        }, escapeXml(text))));
    }

    return parts.join('');
}

function element(name: string, attributes: Attributes, content?: string): string {
    const list = Object.entries(attributes)
        .filter((entry): entry is [string, string | number] => entry[1] !== undefined)
        .map(([key, value]) => ` ${key}="${typeof value === 'number' ? formatNumber(value) : escapeXml(value)}"`)
        .join('');
    return content === undefined ? `<${name}${list}/>` : `<${name}${list}>${content}</${name}>`;
}

/** Rounds to hundredths, which is finer than any device draws. */
function round(value: number): number {
    return Math.round(value * 100) / 100 || 0;
}

function formatNumber(value: number): string {
    return String(round(value));
}

function escapeXml(text: string): string {
    return text
        // XML 1.0 has no place for these control characters.
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}
