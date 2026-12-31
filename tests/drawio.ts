import resources from '../guidelines/blackthunder-conventions/conventions/resources/resources.drawio?raw';
import classSample from '../samples/class.ttd?raw';
import stateSample from '../samples/state.ttd?raw';
import erdSample from '../samples/erd.ttd?raw';
import ttcSample from '../samples/ttc.ttd?raw';
import type {
    DesktopApi, ExportFormat, ExportRequest, FolderEntry, OpenedFile, OpenFileSource, TextFileResult,
} from '../src/shared/desktopApi';
import { resolveLanguage } from '../src/shared/language';
import { App } from '../src/renderer/src/App';
import { Canvas } from '../src/renderer/src/canvas/Canvas';
import {
    getAnchorHits, getConnectionHandlePoints, getResizeHandles, getShapedLine,
} from '../src/renderer/src/canvas/canvasGeometry';
import { getSlidNodes, getSlidRoutes } from '../src/renderer/src/canvas/gridSlideView';
import { drawDiagram, toPng } from '../src/renderer/src/canvas/imageExport';
import { getLineShape } from '../src/renderer/src/canvas/LinesLayer';
import { getMarkerPath } from '../src/renderer/src/canvas/lineMarkers';
import { getLanguage, getMessages, setLanguage } from '../src/renderer/src/i18n/messages';
import { DEFAULT_NODE_FONT_SIZES, FONT_FAMILY, FONT_SIZE, TEXT_PADDING } from '../src/renderer/src/model/constants';
import {
    LINE_MARKERS, LINE_SIDES, MARKER_DIMENSIONS, RELATIONSHIP_MARKERS,
} from '../src/renderer/src/model/constants';
import {
    alignOrigin, buildNodeMap, createEmptyDiagram, createLine, createNode, createTitledBox, findTopmostNodeAt, insertFragment,
    measureDiagram, moveItems, ORIGIN_MARGIN, removeItems, updateNode,
} from '../src/renderer/src/model/diagram';
import type { DrawioChange } from '../src/renderer/src/model/drawio/cells';
import { exportDrawio } from '../src/renderer/src/model/drawio/exportDrawio';
import { importDrawio } from '../src/renderer/src/model/drawio/importDrawio';
import { readDrawioPages, readPageModel } from '../src/renderer/src/model/drawio/xml';
import { parseDocument, serializeDocument } from '../src/renderer/src/model/fileFormat';
import { createDocument, createPage, EMPTY_MEMO } from '../src/renderer/src/model/pages';
import { CONTAINER_MARGIN, growContainers, keepPadding } from '../src/renderer/src/model/containment';
import { containsRect, getBottom, getCenter, getRight, inflateRect } from '../src/renderer/src/model/geometry';
import { crossesArrow, fromArrowOffset, getArrowFrame, withArrowFrame } from '../src/renderer/src/model/blockArrow';
import { getFigureOutline } from '../src/renderer/src/model/figures';
import { readHtmlRuns, writeHtmlRuns } from '../src/renderer/src/model/htmlText';
import {
    DEFAULT_TEXT_COLOR, getNextFontSize, getTextRuns, joinTextRuns, PLAIN_STYLE, withTextRuns,
} from '../src/renderer/src/model/richText';
import { measureTextNode, measureWidestWord } from '../src/renderer/src/model/textMeasure';
import {
    createCell, getBorderSegments, getCellRect, getColumnCount, getNodeName, getRowCount,
} from '../src/renderer/src/model/grid';
import {
    findAttachCell, getCellAnchors, getEndPosition, getSidePoint, resolveEndCell, snapToSide,
} from '../src/renderer/src/model/lineCells';
import type { MarkType } from '../src/renderer/src/model/marks';
import { createImage, resizeImage } from '../src/renderer/src/model/pictures';
import { crossesRect, layOutLabels } from '../src/renderer/src/model/lineLabels';
import { getLineResize, resizeLines } from '../src/renderer/src/model/lineResizing';
import { searchBoxes } from '../src/renderer/src/model/boxSearch';
import { describeSelection } from '../src/renderer/src/model/selectionReference';
import {
    canSeparateGridLines, getBoxMerge, getMovableLines, insertCellBeside, insertGridLine, mergeBoxes, mergeGridCells,
    moveGridLine, removeGridLines, reorderGridLines, resizeBox, separateGridLines, splitGridCells, updateCells, type GridAxis, type ResizeMode,
} from '../src/renderer/src/model/gridEditing';
import { getManualRoute, moveSegment, routeLine, SIDE_DIRECTIONS } from '../src/renderer/src/model/routing';
import type {
    CellRef, Diagram, DiagramDocument, DiagramLine, DiagramNode, GridCell, LabelPlace, LineEnd, LineMarker, LineSide,
    NodeType, PictureFit, Point, TextRun, TextStyle,
} from '../src/renderer/src/model/types';
import {
    addPage, closeExportDialog, closeHelp, closeImportDialog, commitDiagram, commitNodeText, createNewLine, deletePage,
    deleteSelection, fitTextSize, hasUndoneOriginAlignment, insertPaletteItem, setDefaultLineStyle, toggleGrid,
    duplicatePage, getDocument, getPages, getTargetCells, importPages, isDirty, loadDocument, markSaved, mergeSelectedCells,
    movePage, openHelp, openNodeLink, pastePage, redo, renamePage, selectCells, setMemoHeight, setPropertyPanelWidth,
    resetArrowShapes, setArrowPart, setArrowRotation, setBoxPaddingPreference, setSelectedCellPadding, setFontSize, setLineSpacing, setBottomPanelHeight, setFileExplorerWidth, setNodeFill, getViewportCenter,
    receivePreferences, setSelection, setTextAlign, setTool, setTextColor, setVerticalAlign, setViewport, stepFontSize,
    switchPage, switchPageBy, toggleBottomPanel, togglePropertyPanel, toggleShapePanel, toggleStyle, undo,
    useEditorStore, getStyleTargetLines, pasteLineStyle, selectAll, copySelection, cutSelection,
    pasteClipboard, copyLineStyle, mergeSelectedBoxes, setCanvasPointer, separateSelectedCells, openBoxSearch,
    closeBoxSearch, setBoxSearchQuery, startEditing, stepBoxSearch, setLanguagePreference, type Selection,
    removeCellPictures, setPictureFit, splitSelectedCells, updateLineProperties,
} from '../src/renderer/src/store/editorStore';
import {
    autoSaveDocument, exportDocument, importDrawioDocument, importFile, openDocument, openDroppedFiles, saveDocument,
    writeExport,
} from '../src/renderer/src/store/fileActions';
import { reloadFromDisk, startFileSync } from '../src/renderer/src/store/fileSync';
import {
    advanceSlide, getCellOffset, releaseGridLines, slideGridLines, useGridSlide,
} from '../src/renderer/src/store/gridSlide';
import { bringPagePictures, paste } from '../src/renderer/src/store/pictureActions';
import { embedPictures, refreshPictures } from '../src/renderer/src/store/pictureFiles';
import {
    BOTTOM_PANEL_HEIGHT, DEFAULT_LINE_STYLE, DEFAULT_PLAIN_LINE_STYLE, FILE_EXPLORER_WIDTH, loadPreferences,
    PROPERTY_PANEL_WIDTH,
} from '../src/renderer/src/store/preferences';
import { getParentFolder, isInsideFolder } from '../src/renderer/src/ui/FileExplorer';
import { FileDropOverlay } from '../src/renderer/src/ui/FileDropOverlay';
import { BoxSearch } from '../src/renderer/src/ui/BoxSearch';
import { MergeMemoDialog } from '../src/renderer/src/ui/MergeMemoDialog';
import { HelpDialog } from '../src/renderer/src/ui/HelpDialog';
import { buildPreviewDecorations } from '../src/renderer/src/ui/livePreview';
import { MemoField } from '../src/renderer/src/ui/MemoField';
import { OriginNotice } from '../src/renderer/src/ui/OriginNotice';
import { BottomPanel } from '../src/renderer/src/ui/BottomPanel';
import { NumberField } from '../src/renderer/src/ui/NumberField';
import { PreferencesDialog } from '../src/renderer/src/ui/PreferencesDialog';
import { PropertyPanel } from '../src/renderer/src/ui/PropertyPanel';
import { ShapePanel } from '../src/renderer/src/ui/ShapePanel';
import { TopBar } from '../src/renderer/src/ui/TopBar';
import { useShortcuts } from '../src/renderer/src/useShortcuts';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { EditorState } from '@codemirror/state';
import { EditorView, type DecorationSet, type WidgetType } from '@codemirror/view';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/renderer/src/styles.css';

// The tests look for the Korean labels of the editor, whatever the language of the system that runs them.
setLanguage('ko');

const tests = new Map<string, () => Promise<void>>();
const IMPORT = { mergeTouching: true, recoverTtc: false };
const TTC_IMPORT = { mergeTouching: true, recoverTtc: true };

function check(ok: unknown, message: string): asserts ok {
    if (!ok)
        throw new Error(message);
}

/** Korean texts of the changes that an import reports, for the tests that look for words in them. */
function getChangeTexts(changes: Map<DrawioChange, number>): string[] {
    return [...changes.keys()].map((change) => getMessages('ko').drawioChanges[change]);
}

/** A document of one page with a fixed id, so that its saved text stays the same. */
function toDocument(diagram: Diagram): DiagramDocument {
    return { ...EMPTY_MEMO, pages: [{ id: 'page', name: '페이지 1', diagram }] };
}

function parseDiagram(text: string): Diagram {
    return parseDocument(text).pages[0].diagram;
}

function serializeDiagram(diagram: Diagram): string {
    return serializeDocument(toDocument(diagram));
}

/**
 * Stubs the export dialogs. Each save dialog answers with the next format of `choices`, where `null` cancels, and
 * `asked` records the format and path that it suggested.
 */
function stubExports(choices: (ExportFormat | null)[], errors: string[] = []) {
    const asked: string[] = [];
    const requests: ExportRequest[] = [];
    const api: Partial<DesktopApi> = {
        chooseExportFile: async (suggestedPath, format) => {
            asked.push(`${format} ${suggestedPath}`);
            const chosen = choices.shift() ?? null;
            return chosen === null ? null : { format: chosen, path: `C:/out/export.${chosen}` };
        },
        exportFile: async (request) => { requests.push(request); },
        showError: async (message) => { errors.push(message); },
    };
    return { api, asked, requests };
}

async function read(text: string, index = 0) {
    return readPageModel(readDrawioPages(text)[index]);
}

async function roundTrip(diagram: Diagram) {
    const model = await read(exportDrawio([{ name: '한글 & <테스트>', diagram }]));
    const result = importDrawio(model, IMPORT);
    const expected = serializeDiagram(diagram);
    const actual = serializeDiagram(result.diagram);

    if (actual !== expected) {
        const lines = actual.split('\n');
        const reference = expected.split('\n');
        const index = lines.findIndex((line, i) => line !== reference[i]);
        const around = (text: string[]) => text.slice(index - 12, index + 30).join('\n');
        throw new Error(`Line ${index}: ${lines[index]} vs ${reference[index]}\n`
            + `${result.diagram.nodes.length} vs ${diagram.nodes.length} boxes, ${[...result.changes.keys()]}\n`
            + `${around(lines)}\n=====\n${around(reference)}`);
    }

    check(!result.changes.size, [...result.changes.keys()].join(', '));
    return model;
}

function box(id: string, x: number, y: number, type: NodeType | 'titled-box' = 'box'): DiagramNode {
    const node = type === 'titled-box' ? createTitledBox({ x, y }, null) : createNode(type, { x, y }, null);
    return { ...node, id, x, y, width: 120, height: type === 'titled-box' ? 100 : 40 };
}

function link(id: string, from: string, fromSide: LineSide | undefined, to: string, toSide: LineSide | undefined) {
    const end = (nodeId: string, side: LineSide | undefined) => ({ nodeId, x: 0, y: 0, ...(side ? { side } : {}) });
    return { ...createLine(end(from, fromSide), end(to, toSide), 'arrow'), id };
}

/** Checks that a route leaves and enters fixed sides head-on, stays orthogonal and keeps out of both boxes. */
function checkRoute(line: DiagramLine, diagram: Diagram, label: string): Point[] {
    const nodes = buildNodeMap(diagram);
    const route = routeLine(line, nodes);
    const same = (a: Point, b: Point) => Math.abs(a.x - b.x) < 0.001 && Math.abs(a.y - b.y) < 0.001;
    const sign = (value: number) => Math.abs(value) < 0.001 ? 0 : Math.sign(value);

    const ends = [[line.start, route[0], route[1]], [line.end, route.at(-1)!, route.at(-2)!]] as const;

    for (const [end, point, next] of ends) {
        const node = end.nodeId === null ? undefined : nodes.get(end.nodeId);

        if (!node || !end.side)
            continue;

        const direction = SIDE_DIRECTIONS[end.side];
        const rect = getCellRect(node, node.cells[resolveEndCell(node, end)]);
        const anchor = getSidePoint(rect, end.side, getEndPosition(node, end));
        check(same(point, anchor), `${label}: anchor`);
        check(sign(next.x - point.x) === direction.x && sign(next.y - point.y) === direction.y, `${label}: head-on`);
    }

    for (let index = 1; index < route.length; index++) {
        const [from, to] = [route[index - 1], route[index]];
        check(sign(from.x - to.x) === 0 || sign(from.y - to.y) === 0, `${label}: orthogonal`);

        for (const id of [line.start.nodeId, line.end.nodeId]) {
            const rect = id === null ? undefined : nodes.get(id);

            if (!rect)
                continue;

            const [left, right] = [Math.min(from.x, to.x), Math.max(from.x, to.x)];
            const [top, bottom] = [Math.min(from.y, to.y), Math.max(from.y, to.y)];
            const overlapX = Math.min(right, rect.x + rect.width) - Math.max(left, rect.x);
            const overlapY = Math.min(bottom, rect.y + rect.height) - Math.max(top, rect.y);
            const isOutside = overlapX < -0.001 || overlapY < -0.001 || Math.max(overlapX, overlapY) < 0.001;
            check(isOutside, `${label}: crosses ${id}`);
        }
    }

    return route;
}

tests.set('Fixed sides keep their anchors wherever the boxes move', async () => {
    const source = box('a', 0, 0);
    const z = checkRoute(link('l', 'a', 'bottom', 'b', 'top'), { nodes: [source, box('b', 200, 200)], lines: [] }, 'z');
    const expected = [{ x: 60, y: 40 }, { x: 60, y: 120 }, { x: 260, y: 120 }, { x: 260, y: 200 }];
    check(JSON.stringify(z) === JSON.stringify(expected), 'z route through the middle of the gap');

    for (const [fromSide, toSide] of LINE_SIDES.flatMap((first) => LINE_SIDES.map((second) => [first, second]))) {
        for (const x of [-400, -130, 0, 130, 400]) {
            for (const y of [-300, -150, 0, 50, 300]) {
                const target = box('b', x, y, 'titled-box');

                // Overlapping boxes have no route around each other.
                if (x < source.width && x + target.width > 0 && y < source.height && y + target.height > 0)
                    continue;

                const diagram = { nodes: [source, target], lines: [] };
                const label = `${fromSide}-${toSide} at ${x},${y}`;
                checkRoute(link('l', 'a', fromSide, 'b', toSide), diagram, label);
                checkRoute(link('l', 'a', fromSide, 'b', undefined), diagram, label + ' auto end');
            }
        }

        const free = { ...link('l', 'a', fromSide, 'a', undefined), end: { nodeId: null, x: -200, y: 300 } };
        const route = checkRoute(free, { nodes: [source], lines: [] }, fromSide + ' free end');
        check(route.at(-1)!.x === -200 && route.at(-1)!.y === 300, 'free end point');
    }
});

/** Shows the canvas of a diagram at 100%, and drags the mouse over it from point to point. */
async function openCanvas(diagram: Diagram) {
    const container = document.createElement('div');
    container.style.cssText = 'position: fixed; inset: 0; width: 800px; height: 600px';
    document.body.append(container);
    const root = createRoot(container);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
    loadDocument(toDocument(diagram), null);
    root.render(createElement(Canvas));
    await settle();
    setViewport({ x: 0, y: 0, zoom: 1 });
    await settle();
    const canvas = container.querySelector('.canvas') as HTMLElement;
    canvas.setPointerCapture = () => undefined;
    const origin = canvas.getBoundingClientRect();
    const at = ({ x, y }: Point) => ({ clientX: origin.left + x, clientY: origin.top + y, bubbles: true });
    /** Keys held during the drags. */
    const modifiers: PointerEventInit = {};
    const send = (type: string, point: Point) => {
        canvas.dispatchEvent(new PointerEvent(type, { ...at(point), pointerId: 1, button: 0, ...modifiers }));
    };

    return {
        container,
        settle,
        modifiers,
        /** Presses at the first point, moves over the others and lets go at the last one. */
        drag: async (...points: Point[]) => {
            send('pointermove', points[0]);
            await settle();
            send('pointerdown', points[0]);
            points.slice(1).forEach((point) => send('pointermove', point));
            await settle();
            const anchors = container.querySelectorAll('.overlay-anchor').length;
            const circle = container.querySelector('.overlay-anchor-active');
            const active = circle && `${circle.getAttribute('cx')},${circle.getAttribute('cy')}`;
            send('pointerup', points.at(-1)!);
            await settle();
            return { anchors, active };
        },
        doubleClick: async (point: Point) => {
            canvas.dispatchEvent(new MouseEvent('dblclick', at(point)));
            await settle();
        },
        close: () => {
            root.unmount();
            container.remove();
        },
    };
}

tests.set('Marks have no text, keep their size and take lines at the middle of their sides', async () => {
    const mark = (id: string, type: MarkType, x: number, y: number) => {
        return { ...createNode(type, { x, y }, null), id };
    };
    const nodes = [mark('s', 'start', 0, 10), box('a', 100, 0), mark('e', 'end', 300, 200)];
    const lines = [link('sa', 's', undefined, 'a', undefined), link('ae', 'a', 'right', 'e', 'top')];
    const diagram = { nodes, lines };
    const text = serializeDiagram(diagram);
    check(nodes[0].width === 20 && nodes[0].height === 20, 'size');
    const saved = JSON.parse(text).pages[0].nodes[0];
    check(JSON.stringify(saved) === '{"id":"s","type":"start","x":0,"y":10,"width":20,"height":20}', 'saved mark');
    check(serializeDiagram(parseDiagram(text)) === text, 'saved again');

    // A file may leave out the size of a mark. Text and cells written into one are not read.
    const file = JSON.parse(text);
    file.pages[0].nodes = [{ id: 's', type: 'end', x: 0, y: 0, text: 'x', cells: [{ row: 0, column: 0 }] }];
    const [read] = parseDiagram(JSON.stringify(file)).nodes;
    check(read.type === 'end' && read.width === 20 && read.height === 20 && getNodeName(read) === '', 'read mark');

    const getRoute = (y: number) => {
        const moved = { ...diagram, nodes: [mark('s', 'start', 0, y), nodes[1]] };
        return formatRoute(checkRoute(diagram.lines[0], moved, `mark at ${y}`));
    };
    check(getRoute(10) === '20,20 100,20', 'straight ' + getRoute(10));
    check(getRoute(0) === '20,10 100,10', 'straight through the middle of the mark ' + getRoute(0));
    check(getRoute(-10) === '20,0 60,0 60,20 100,20', 'not at the corner of the box ' + getRoute(-10));
    const free = { ...diagram.lines[0], end: { nodeId: null, x: 100, y: 15 } };
    check(formatRoute(routeLine(free, buildNodeMap(diagram))) === '20,20 100,20 100,15', 'free end');

    loadDocument(toDocument(diagram), null);
    const get = useEditorStore.getState;
    setSelection({ nodeIds: ['s'], lineIds: [] });
    const before = get().diagram.nodes[0];
    toggleStyle('bold');
    setNodeFill(['s'], '#dae8fc');
    startEditing('s');
    check(get().diagram.nodes[0].cells === before.cells && get().editingNodeId === null, 'nothing to style or edit');
    check(getTargetCells(get().diagram, get().selection).length === 0, 'no cells');
    check(getResizeHandles(before, get().selection, get().viewport).length === 0, 'no resize handles');

    // A mark goes into the box under it, and holds nothing itself.
    insertPaletteItem('end', { x: 160, y: 20 });
    const inner = get().diagram.nodes.at(-1)!;
    check(inner.type === 'end' && inner.parentId === 'a', 'in the box');
    insertPaletteItem('text', getCenter(get().diagram.nodes.find((node) => node.id === 'e')!));
    check(get().diagram.nodes.at(-1)!.parentId === null, 'no container');

    const branch = link('ac', 'a', 'right', 'c', 'left');
    const branches = { nodes: [...nodes, mark('c', 'choice', 300, 0)], lines: [branch] };
    const svg = readSvg(drawDiagram(branches)!.toSvg());
    check(svg.querySelectorAll('ellipse').length === 3, 'a dot, and a ring around a dot');
    const diamond = svg.querySelector('polygon')!;
    check(diamond.getAttribute('points') === '10,0.71 19.29,10 10,19.29 0.71,10', 'diamond');
    check(diamond.getAttribute('transform') === 'translate(300 0)', 'in its place');
    check(formatRoute(routeLine(branch, buildNodeMap(branches))) === '220,20 260,20 260,10 300,10', 'corner');
});

/** An ellipse, a diamond or a block arrow of 120 by 60 pixels with a text. */
function figure(id: string, type: 'ellipse' | 'diamond' | 'arrow', x: number, y: number, text = id): DiagramNode {
    const node = createNode(type, { x, y }, null);
    return { ...node, id, cells: node.cells.map((cell) => ({ ...cell, text })) };
}

tests.set('Figures hold a text, resize as boxes do and take lines at the middle of their sides', async () => {
    const attribute = figure('e', 'ellipse', 0, 0, 'City');
    const relationship = figure('d', 'diamond', 200, 0, 'Pay');
    relationship.cells = relationship.cells.map((cell) => ({ ...cell, fill: '#333333', color: '#ffffff', bold: true }));
    const diagram: Diagram = { nodes: [attribute, relationship, box('a', 200, 200)], lines: [
        link('ed', 'e', undefined, 'd', undefined), link('da', 'd', 'bottom', 'a', undefined),
    ] };
    const text = serializeDiagram(diagram);
    const [saved] = JSON.parse(text).pages[0].nodes;
    check(JSON.stringify(saved) === '{"id":"e","type":"ellipse","text":"City","x":0,"y":0,"width":120,"height":60,'
        + '"fontSize":12}', 'saved figure ' + JSON.stringify(saved));
    check(serializeDiagram(parseDiagram(text)) === text, 'saved again');
    await roundTrip(diagram);

    // A file may leave out the size of a figure. Cells and pictures written into one are not read.
    const file = JSON.parse(text);
    file.pages[0].nodes = [{
        id: 'e', type: 'diamond', x: 0, y: 0, text: 'x', image: 'a.png', columns: [60, 60],
        cells: [{ row: 0, column: 0 }, { row: 0, column: 1 }],
    }];
    file.pages[0].lines = [];
    const [read] = parseDiagram(JSON.stringify(file)).nodes;
    check(read.type === 'diamond' && read.width === 120 && read.height === 60, 'default size');
    check(getNodeName(read) === 'x' && read.cells.length === 1 && !read.cells[0].picture, 'one cell without a picture');

    const nodeMap = buildNodeMap(diagram);
    check(formatRoute(routeLine(diagram.lines[0], nodeMap)) === '120,30 200,30', 'between the corners');
    check(formatRoute(routeLine(diagram.lines[1], nodeMap)) === '260,60 260,200', 'from the bottom corner');
    // Off the middle of a side, an end has no place on the outline.
    const off = link('off', 'e', 'top', 'a', undefined);
    off.start.position = 20;
    check(getEndPosition(attribute, off.start) === undefined, 'no place beside the middle');
    const viewport = { x: 0, y: 0, zoom: 1 };
    check(getAnchorHits(attribute, { x: 63, y: 4 }, viewport)[0]?.anchor.side === 'top', 'near the middle');
    check(getAnchorHits(attribute, { x: 20, y: 0 }, viewport).length === 0, 'nothing at the corner of the rectangle');

    // Figures resize together with boxes, take styles and no cells, and hold no nodes.
    loadDocument(toDocument(diagram), null);
    const get = useEditorStore.getState;
    const find = (id: string) => get().diagram.nodes.find((node) => node.id === id)!;
    setSelection({ nodeIds: ['e', 'a'], lineIds: [] });
    check(getResizeHandles(attribute, get().selection, viewport).length === 8, 'handles with a box');
    const resized = resizeBox(diagram, 'e', 'e', { x: 150, y: 30 }, { symmetric: false, proportional: false },
        ['e', 'a']);
    check(resized.nodes[0].width === 150 && resized.nodes[2].width === 150, 'resized with a box');
    setSelection({ nodeIds: ['e'], lineIds: [] });
    toggleStyle('underline');
    toggleStyle('dashed');
    setNodeFill(['e'], '#8ce69d');
    const [cell] = find('e').cells;
    check(cell.underline && cell.dashed && cell.fill === '#8ce69d', 'styled');
    check(insertGridLine(get().diagram, 'e', 'column', 1) === get().diagram, 'no more cells');
    insertPaletteItem('ellipse', getCenter(find('d')));
    const inserted = get().diagram.nodes.at(-1)!;
    check(inserted.type === 'ellipse' && inserted.parentId === null, 'nothing goes into a diamond');
    insertPaletteItem('diamond', getCenter(find('a')));
    check(get().diagram.nodes.at(-1)!.parentId === 'a', 'a figure goes into a box');

    const svg = readSvg(drawDiagram({ nodes: [find('e'), relationship], lines: [] })!.toSvg());
    const ellipse = svg.querySelector('ellipse')!;
    check(ellipse.getAttribute('rx') === '59.5' && ellipse.getAttribute('ry') === '29.5', 'inside the node');
    check(ellipse.getAttribute('fill') === '#8ce69d' && ellipse.hasAttribute('stroke-dasharray'), 'fill and dashes');
    const diamond = svg.querySelector('polygon')!;
    check(diamond.getAttribute('points') === '60,0.56 118.88,30 60,59.44 1.12,30', diamond.getAttribute('points')!);
    check(diamond.getAttribute('fill') === '#333333', 'filled diamond');
    check([...svg.querySelectorAll('text')].map((item) => item.textContent).join() === 'City,Pay', 'texts');
});

tests.set('Straight lines join two shapes at any angle, from outline to outline', async () => {
    const straight = (line: DiagramLine): DiagramLine => ({ ...line, straight: true });
    const nodes = [
        box('a', 0, 0), box('b', 200, 200), figure('e', 'ellipse', 200, 0), figure('d', 'diamond', 0, 200),
    ];
    const diagram: Diagram = { nodes, lines: [] };
    const nodeMap = buildNodeMap(diagram);
    const route = (line: DiagramLine) => formatRoute(routeLine(straight(line), nodeMap)
        .map(({ x, y }) => ({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 })));

    // A box of 120 by 40 whose line leaves through the bottom at 45 degrees.
    const between = route(link('l', 'a', undefined, 'b', undefined));
    check(between === '80,40 240,200', 'boxes ' + between);
    const [from, to] = routeLine(straight(link('l', 'e', undefined, 'd', undefined)), nodeMap);
    const share = (point: Point, id: string) => {
        const { x, y, width, height } = nodeMap.get(id)!;
        return [(point.x - x) / width * 2 - 1, (point.y - y) / height * 2 - 1].map(Math.abs);
    };
    check(Math.abs(Math.hypot(...share(from, 'e')) - 1) < 0.001, 'on the ellipse');
    check(Math.abs(share(to, 'd')[0] + share(to, 'd')[1] - 1) < 0.001, 'on the diamond');
    check(route(link('l', 'a', 'right', 'e', 'bottom')) === '120,20 260,60', 'fixed ends stay on their sides');
    const free = { ...link('l', 'a', undefined, 'b', undefined), end: { nodeId: null, x: 60, y: 300 } };
    check(route(free) === '60,40 60,300', 'free end');
    const loop = link('l', 'a', 'right', 'a', 'top');
    check(formatRoute(routeLine(straight(loop), nodeMap)) === formatRoute(routeLine(loop, nodeMap)), 'a loop bends');

    // A cell between two others lies on the left and right sides only, so its line leaves through one of them.
    const rows = insertGridLine(insertGridLine({ nodes: [{ ...box('r', 0, 0), height: 120 }, box('b', 200, 300)],
        lines: [] }, 'r', 'row', 1), 'r', 'row', 2);
    const middle = link('l', 'r', undefined, 'b', undefined);
    middle.start.cell = { row: 1, column: 0 };
    const [leaving] = routeLine(straight(middle), buildNodeMap(rows));
    const cellRect = getCellRect(rows.nodes[0], rows.nodes[0].cells[1]);
    check(leaving.x === 120 && leaving.y === getCenter(cellRect).y, `from the row ${leaving.x},${leaving.y}`);

    // A straight line is saved as one and keeps no route of its own, in files and in draw.io.
    const manualRoute = [{ x: 60, y: 40 }, { x: 60, y: 100 }, { x: 260, y: 100 }, { x: 260, y: 200 }];
    const shaped = { ...link('ab', 'a', undefined, 'b', undefined), manualRoute };
    const lines = [link('ed', 'e', 'left', 'd', undefined), link('ad', 'a', undefined, 'd', undefined)].map(straight);
    const text = serializeDiagram({ nodes, lines: [straight(shaped), ...lines] });
    check(text.split('"straight": true').length === 4 && !text.includes('manualRoute'), 'saved');
    check(serializeDiagram(parseDiagram(text)) === text, 'saved again');
    await roundTrip(parseDiagram(text));

    // The panel makes a line straight, which gives up the route that the user shaped.
    loadDocument(toDocument({ nodes, lines: [shaped] }), null);
    const get = useEditorStore.getState;
    setSelection({ nodeIds: [], lineIds: ['ab'] });
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    root.render(createElement(PropertyPanel));
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
    await settle();

    try {
        check(getShapedLine(get().diagram.lines, get().selection)?.id === 'ab', 'segments to move');
        const toggle = [...container.querySelectorAll('label')]
            .find((label) => label.textContent === '직선으로 잇기')!.querySelector('input')!;
        toggle.click();
        await settle();
        const [line] = get().diagram.lines;
        check(line.straight && line.manualRoute === undefined && toggle.checked, 'made straight');
        check(getShapedLine(get().diagram.lines, get().selection) === null, 'no segments to move');
        undo();
        check(!get().diagram.lines[0].straight && get().diagram.lines[0].manualRoute !== undefined, 'undone');
    } finally {
        root.unmount();
        container.remove();
    }
});

tests.set('Relationship markers stay within their size and come from draw.io and back', async () => {
    for (const marker of RELATIONSHIP_MARKERS) {
        const { length, halfWidth } = MARKER_DIMENSIONS[marker as Exclude<LineMarker, 'none'>];
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        path.setAttribute('d', getMarkerPath(marker, 200)!);
        svg.append(path);
        document.body.append(svg);
        const { x, y, width, height } = path.getBBox();
        svg.remove();
        const isInside = Math.abs(x + length * 2) < 0.01 && Math.abs(x + width) < 0.01
            && Math.abs(y + halfWidth * 2) < 0.01 && Math.abs(height - halfWidth * 4) < 0.01;
        check(isInside, `${marker}: ${x},${y} ${width}x${height}`);
    }

    // The attributes, entities and relationships of a diagram in Chen's notation, as draw.io's own shapes draw them.
    const vertex = (id: string, x: number, y: number, style: string, value = id, parent = '1') => `<mxCell id="${id}"
        value="${value}" style="${style}" vertex="1" parent="${parent}"><mxGeometry x="${x}" y="${y}" width="120"
        height="60" as="geometry"/></mxCell>`;
    const edge = (id: string, source: string, target: string, style: string) => `<mxCell id="${id}" edge="1"
        source="${source}" target="${target}" parent="1" style="${style}"><mxGeometry relative="1" as="geometry"/>
        </mxCell>`;
    const model = await read(`<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>
        ${vertex('City', 200, 0, 'ellipse;whiteSpace=wrap;html=1;fillColor=#8CE69D;')}
        ${vertex('Phones', 0, 0, 'ellipse;shape=doubleEllipse;margin=3;whiteSpace=wrap;')}
        ${vertex('Customer', 190, 200, 'whiteSpace=wrap;html=1;')}
        ${vertex('Pay', 190, 400, 'shape=rhombus;perimeter=rhombusPerimeter;whiteSpace=wrap;')}
        ${vertex('Bill', 193, 600, 'whiteSpace=wrap;html=1;')}
        ${vertex('Group', 600, 0, 'ellipse;')}${vertex('Inside', 10, 10, '', 'Inside', 'Group')}
        ${edge('city', 'City', 'Customer', 'endArrow=none;')}
        ${edge('phones', 'Phones', 'Customer', 'endArrow=none;edgeStyle=none;')}
        ${edge('bent', 'Phones', 'Customer', 'endArrow=none;edgeStyle=orthogonalEdgeStyle;')}
        ${edge('pay', 'Customer', 'Pay', 'startArrow=ERoneToMany;endArrow=ERzeroToOne;startSize=12;endSize=12;')}
        ${edge('direct', 'Customer', 'Bill', 'endArrow=ERmandOne;')}
    </root></mxGraphModel>`);
    const { diagram, changes } = importDrawio(model, IMPORT);
    const types = diagram.nodes.map((node) => `${node.id} ${node.type}`).join();
    check(types === 'City ellipse,Phones ellipse,Customer box,Pay diamond,Bill box,Group box,Inside box', types);
    check(diagram.nodes[0].cells[0].fill === '#8ce69d', 'fill');
    const lines = new Map(diagram.lines.map((line) => [line.id, line]));
    const isStraight = (id: string) => lines.get(id)!.straight;
    check(isStraight('city') && isStraight('phones') && !isStraight('bent'), 'lines that fan out stay straight');
    // Drawn 3 pixels out of line, two boxes keep the vertical line that the editor finds.
    check(!isStraight('direct') && !isStraight('pay'), 'nearly vertical lines');
    const pay = lines.get('pay')!;
    check(pay.startMarker === 'one-or-many' && pay.endMarker === 'zero-or-one', `${pay.startMarker} ${pay.endMarker}`);
    check(pay.markerSize === 100 && lines.get('direct')!.endMarker === 'exactly-one', 'size ' + pay.markerSize);
    check([...changes.keys()].sort().join() === 'borders,unsupportedShapes', [...changes.keys()].join());
    await roundTrip(diagram);

    // An empty diamond is not a choice mark.
    await roundTrip({ nodes: [figure('d', 'diamond', 0, 0, '')], lines: [] });
});

tests.set('A line loops from a box to another anchor of it, goes along with the box and keeps its shape', async () => {
    const nodes = [box('a', 100, 100)];
    const diagram: Diagram = { nodes, lines: [] };

    for (const from of LINE_SIDES) {
        for (const to of [...LINE_SIDES, undefined])
            checkRoute(link('l', 'a', from, 'a', from === to ? undefined : to), diagram, `loop ${from}-${to}`);
    }

    const automatic = link('l', 'a', undefined, 'a', undefined);
    const corner = formatRoute(checkRoute(automatic, diagram, 'automatic loop'));
    check(corner === '160,100 160,80 240,80 240,120 220,120', 'around the corner ' + corner);
    // With only one anchor to attach to, the loop comes back beside it.
    const side = formatRoute(routeLine(link('l', 'a', 'top', 'a', 'top'), buildNodeMap(diagram)));
    check(side === '160,100 160,80 180,80 180,100', 'on one side ' + side);

    // Rows of a stack have an anchor each on the left, and a loop between them stays there.
    const stack = insertGridLine(diagram, 'a', 'row', 1);
    const rows = link('l', 'a', 'left', 'a', 'left');
    rows.start = { ...rows.start, cell: { row: 0, column: 0 } } as LineEnd;
    rows.end = { ...rows.end, cell: { row: 1, column: 0 } } as LineEnd;
    const between = formatRoute(checkRoute(rows, stack, 'rows'));
    check(between === '100,110 80,110 80,130 100,130', 'between the rows ' + between);

    // A segment moves, and the shaped loop goes along with the box and survives saves.
    const nodeMap = buildNodeMap(diagram);
    const manualRoute = moveSegment(routeLine(automatic, nodeMap), 1, 40, automatic, nodeMap);
    const shaped = { ...automatic, manualRoute };
    check(formatRoute(routeLine(shaped, nodeMap)) === '160,100 160,40 240,40 240,120 220,120', 'higher loop');
    const moved = moveItems({ nodes, lines: [shaped] }, ['a'], [], 10, 20);
    check(formatRoute(routeLine(moved.lines[0], buildNodeMap(moved))) === '170,120 170,60 250,60 250,140 230,140',
        'moved with the box');
    const text = serializeDiagram({ nodes, lines: [shaped] });
    check(serializeDiagram(parseDiagram(text)) === text && text.includes('"manualRoute": true'), 'saved');
    const straight = { ...automatic, manualRoute: [{ x: 160, y: 100 }, { x: 160, y: 140 }] };
    check(getManualRoute(straight, nodeMap) === null, 'never through the box');

    // Merging boxes drops the lines between them and keeps their loops.
    const pair = { nodes: [box('a', 0, 0), box('b', 0, 40)], lines: [
        automatic, { ...link('ab', 'a', 'left', 'b', 'left') }, link('bb', 'b', 'right', 'b', 'bottom'),
    ] };
    const merged = mergeBoxes(pair, 'a', 'b');
    check(merged.lines.map((line) => line.id).join() === 'l,bb', 'loops kept');
    check(merged.lines[1].start.nodeId === 'a' && merged.lines[1].start.cell?.row === 1, 'loop of the other box');
});

tests.set('Dragging a line end to another anchor of its own box makes a loop', async () => {
    const get = useEditorStore.getState;
    const canvas = await openCanvas({ nodes: [box('a', 200, 200)], lines: [] });

    try {
        // From the right anchor, out and around to the top anchor.
        await canvas.drag({ x: 320, y: 220 }, { x: 360, y: 180 }, { x: 262, y: 202 });
        const [loop] = get().diagram.lines;
        check(get().diagram.lines.length === 1 && loop.start.nodeId === 'a' && loop.end.nodeId === 'a', 'loop');
        check(loop.start.side === 'right' && loop.end.side === 'top', `${loop.start.side} ${loop.end.side}`);
        check(get().selection.lineIds.join() === loop.id, 'selected');

        // Let go on its own anchor, a new line goes away. Over the box, its anchors show where the line can end.
        setSelection({ nodeIds: [], lineIds: [] });
        await canvas.settle();
        await canvas.drag({ x: 320, y: 220 }, { x: 322, y: 221 });
        check(get().diagram.lines.length === 1, 'no line back to the same anchor');
        const { anchors } = await canvas.drag({ x: 200, y: 220 }, { x: 150, y: 220 }, { x: 240, y: 222 });
        check(anchors === 4 && get().diagram.lines[1].end.nodeId === null, `${anchors} anchors, no accidental loop`);
    } finally {
        canvas.close();
    }
});

tests.set('Line ends stay at a grid step of a side', async () => {
    const at = (line: DiagramLine, start: number | undefined, end: number | undefined): DiagramLine => ({
        ...line, start: { ...line.start, position: start }, end: { ...line.end, position: end },
    });
    const wide = { ...box('k', 50, 200), width: 240 };
    const nodes = [box('c', 0, 0), box('e', 200, 0), wide];
    const diagram = { nodes, lines: [] };
    const route = (line: DiagramLine, nextNodes = nodes) => {
        return formatRoute(checkRoute(line, { nodes: nextNodes, lines: [] }, line.id));
    };

    // Two boxes above a wide one reach it straight down, and the line keeps its place when that box moves.
    const create = at(link('ck', 'c', 'bottom', 'k', 'top'), undefined, 10);
    check(route(create) === '60,40 60,200', 'straight down ' + route(create));
    const extend = route(at(link('ek', 'e', 'bottom', 'k', 'top'), undefined, 210));
    check(extend === '260,40 260,200', 'beside it ' + extend);
    const moved = route(create, [nodes[0], { ...wide, x: 100 }]);
    check(moved === '60,40 60,120 110,120 110,200', 'goes along with the box ' + moved);

    // Corners take no lines, and a side too short for a grid step takes them at its middle.
    const getEndX = (position: number, width: number) => {
        const nodeMap = buildNodeMap({ nodes: [nodes[0], { ...wide, width }], lines: [] });
        return routeLine(at(create, undefined, position), nodeMap).at(-1)!.x;
    };
    check(getEndX(0, 240) === 60 && getEndX(500, 240) === 280, 'away from the corners');
    check(getEndX(200, 100) === 140 && getEndX(10, 16) === 58, 'on a side that became shorter');

    // Both ends of a loop can stay on one side. At the same place, the loop turns to where there is more room.
    const loops = (start: number, end: number) => {
        return formatRoute(routeLine(at(link('l', 'c', 'top', 'c', 'top'), start, end), buildNodeMap(diagram)));
    };
    check(loops(30, 90) === '30,0 30,-20 90,-20 90,0', 'loop on one side ' + loops(30, 90));
    check(loops(30, 30) === '30,0 30,-20 50,-20 50,0', 'to the right ' + loops(30, 30));
    check(loops(100, 100) === '100,0 100,-20 80,-20 80,0', 'to the left ' + loops(100, 100));

    // The nearest step of the canvas grid counts, although this box lies off it. The middle wins when it is nearer.
    const rect = { x: 5, y: 0, width: 90, height: 40 };
    const steps = [0, 22, 38, 46, 49, 53, 99].map((x) => snapToSide(rect, 'top', { x, y: 0 }, 2)).join();
    check(steps === '15,15,35,,,,75', 'steps ' + steps);

    // Files save the places. Values that a side has no place for are read as the nearest one, or as the middle.
    const lines = [
        at(link('ck', 'c', 'bottom', 'k', 'top'), undefined, 500),
        at(link('ce', 'c', 'right', 'e', 'left'), 30, 10),
    ];
    const text = serializeDiagram({ nodes, lines });
    const saved = JSON.parse(text).pages[0].lines;
    check(saved[0].toPosition === 230 && !('fromPosition' in saved[0]), 'saved at its place');
    check(saved[1].fromPosition === 30 && saved[1].toPosition === 10, 'saved at both ends');
    check(serializeDiagram(parseDiagram(text)) === text, 'saved again');
    const file = JSON.parse(text);
    file.pages[0].lines[0].toPosition = 'middle';
    delete file.pages[0].lines[1].fromSide;
    const [first, second] = parseDiagram(JSON.stringify(file)).lines;
    check(first.end.position === undefined && second.start.position === undefined, 'no place without a side');
    check(second.end.position === 10, 'read place');
});

tests.set('Line ends keep their places on a side as boxes and cells change size', async () => {
    const fixed = (id: string, side: LineSide, position: number, cell: CellRef = { row: 0, column: 0 }) => {
        const line = attach(link(id, 'a', side, 'z', undefined), cell, { row: 0, column: 0 });
        return { ...line, start: { ...line.start, position } };
    };
    const far = box('z', 600, 600);
    const base: Diagram = { nodes: [box('a', 100, 100), far], lines: [fixed('l', 'top', 30), fixed('r', 'top', 90)] };
    // Canvas points of the starts, each with its cell.
    const places = (diagram: Diagram) => diagram.lines.map((line) => {
        const point = routeLine(line, buildNodeMap(diagram))[0];
        return `${line.start.cell!.row}${line.start.cell!.column}@${point.x},${point.y}`;
    }).join(' ');
    const mode = { symmetric: false, proportional: false };
    const expect = (label: string, diagram: Diagram, expected: string) => {
        check(places(diagram) === expected, `${label} ${places(diagram)}`);
    };

    expect('attached', base, '00@130,100 00@190,100');
    expect('left side moved out', resizeBox(base, 'a', 'w', { x: 60, y: 0 }, mode), '00@130,100 00@190,100');
    expect('left side moved in', resizeBox(base, 'a', 'w', { x: 150, y: 0 }, mode), '00@160,100 00@190,100');
    expect('right side moved in', resizeBox(base, 'a', 'e', { x: 160, y: 0 }, mode), '00@130,100 00@150,100');
    const scaled = resizeBox(base, 'a', 'w', { x: 60, y: 0 }, { ...mode, proportional: true });
    expect('scaled', scaled, '00@90,100 00@150,100');

    const halves = insertGridLine(base, 'a', 'column', 1);
    expect('divided', halves, '00@130,100 01@190,100');
    expect('line moved', moveGridLine(halves, 'a', 'column', 0, 180), '00@130,100 01@190,100');
    expect('line moved over it', moveGridLine(halves, 'a', 'column', 0, 140), '00@130,100 01@190,100');
    const cells = { row: 0, column: 0, rowEnd: 1, columnEnd: 2 };
    expect('merged again', mergeGridCells(halves, 'a', cells), '00@130,100 00@190,100');

    // The ends of the lower row go down with it, and those of a removed row go to the row next to it.
    const tall = { ...box('a', 100, 100), height: 80 };
    const sideLines = [fixed('l', 'left', 10), fixed('r', 'left', 50)];
    const rows = insertGridLine({ nodes: [tall, far], lines: sideLines }, 'a', 'row', 1);
    expect('rows', rows, '00@100,110 10@100,150');
    expect('row removed', removeGridLines(rows, 'a', 'row', 1, 2), '00@100,110 00@100,130');
    const parts = separateGridLines(rows, 'a', 'row', 1, 2)!.diagram;
    check(parts.lines[1].start.nodeId !== 'a', 'the lower row became a box');
    expect('separated', parts, '00@100,110 00@100,150');

    const pair = { nodes: [box('a', 100, 100), box('b', 220, 100), far], lines: [
        fixed('l', 'top', 30), { ...fixed('r', 'top', 40), id: 'b' },
    ] };
    pair.lines[1].start.nodeId = 'b';
    expect('two boxes', pair, '00@130,100 00@260,100');
    expect('boxes merged', mergeBoxes(pair, 'a', 'b'), '00@130,100 01@260,100');

    // A child that pushes the left side of its container leaves the lines where they are.
    const child = { ...box('c', 60, 110), parentId: 'a' };
    const container = { ...box('a', 100, 100), width: 200, height: 100 };
    const grown = growContainers({ ...base, nodes: [container, child, far] }, ['a']);
    check(grown.nodes[0].x === 50, 'container grew');
    expect('container grew', grown, '00@130,100 00@190,100');
});

tests.set('Dragging a line end along a side attaches it at a grid step', async () => {
    const get = useEditorStore.getState;
    const lines = [link('ab', 'a', 'bottom', 'b', 'top')];
    const canvas = await openCanvas({ nodes: [box('a', 100, 100), box('b', 300, 300)], lines });
    const end = () => {
        const { nodeId, side, position } = get().diagram.lines[0].end;
        return `${nodeId} ${side} ${position}`;
    };
    const tip = () => routeLine(get().diagram.lines[0], buildNodeMap(get().diagram)).at(-1)!;

    try {
        setSelection({ nodeIds: [], lineIds: ['ab'] });
        await canvas.settle();
        // The circle shows the place while the pointer is still down.
        const { anchors, active } = await canvas.drag({ x: 360, y: 300 }, { x: 350, y: 290 }, { x: 333, y: 296 });
        check(end() === 'b top 30' && tip().x === 330 && tip().y === 300, 'on the side ' + end());
        check(anchors === 4 && active === '330,300', `${anchors} anchors, circle at ${active}`);
        await canvas.drag({ x: 330, y: 300 }, { x: 340, y: 310 }, { x: 363, y: 303 });
        check(end() === 'b top undefined', 'at the middle ' + end());
        await canvas.drag({ x: 360, y: 300 }, { x: 370, y: 310 }, { x: 302, y: 311 });
        check(end() === 'b left 10', 'round the corner ' + end());
        const count = get().past.length;
        await canvas.drag({ x: 300, y: 310 }, { x: 301, y: 312 });
        check(end() === 'b left 10' && get().past.length === count, 'a click changes nothing');
        await canvas.drag({ x: 300, y: 310 }, { x: 330, y: 315 }, { x: 350, y: 320 });
        check(end() === 'b undefined undefined', 'inside, the side stays automatic ' + end());
        await canvas.drag(tip(), { x: 340, y: 280 }, { x: 330, y: 290 });
        check(end() === 'null undefined undefined' && tip().y === 290, 'free beside the box ' + end());

        // A small box on screen keeps room for an automatic end between its sides.
        setViewport({ x: 0, y: 0, zoom: 0.5 });
        await canvas.settle();
        await canvas.drag({ x: 165, y: 145 }, { x: 180, y: 140 }, { x: 157, y: 148 });
        check(end() === 'b top 10', 'on a small box ' + end());
        await canvas.drag({ x: 155, y: 150 }, { x: 160, y: 140 }, { x: 165, y: 160 });
        check(end() === 'b undefined undefined', 'inside a small box ' + end());

        // The arrow tool starts at a place on a side too. A click with it adds nothing.
        setViewport({ x: 0, y: 0, zoom: 1 });
        setTool('arrow');
        await canvas.settle();
        await canvas.drag({ x: 128, y: 104 });
        check(get().diagram.lines.length === 1, 'click');
        await canvas.drag({ x: 128, y: 104 }, { x: 128, y: 60 }, { x: 191, y: 98 });
        const loop = get().diagram.lines[1];
        check(loop.start.side === 'top' && loop.start.position === 30, `start ${loop.start.position}`);
        check(loop.end.nodeId === 'a' && loop.end.side === 'top' && loop.end.position === 90, 'loop on one side');

        // Close to the start, the side takes no other end.
        setTool('arrow');
        await canvas.settle();
        await canvas.drag({ x: 128, y: 104 }, { x: 128, y: 60 }, { x: 143, y: 100 });
        check(get().diagram.lines[2].end.nodeId === null, 'no narrow loop by accident');
    } finally {
        setTool('select');
        canvas.close();
    }
});

/** Puts labels on a line, each as a text or as a text and its offset. */
function withLabels(line: DiagramLine, labels: Partial<Record<LabelPlace, string | [string, number, number]>>) {
    const entries = Object.entries(labels).map(([place, label]) => [place, typeof label === 'string'
        ? { text: label }
        : { text: label[0], offset: { x: label[1], y: label[2] } }]);
    return { ...line, labels: Object.fromEntries(entries) } as DiagramLine;
}

tests.set('Labels stand beside their line, clear of its markers, and go along with it', async () => {
    const nodes = [box('a', 0, 0), box('b', 300, 0), box('c', 0, 200)];
    const nodeMap = buildNodeMap({ nodes, lines: [] });
    const layOut = (line: DiagramLine) => layOutLabels(line, routeLine(line, nodeMap));
    const right = withLabels(link('ab', 'a', 'right', 'b', 'left'), { start: '1', middle: 'submit', end: '0..*' });
    const [start, middle, end] = layOut(right);
    check([start, middle, end].map((label) => label.place).join() === 'start,middle,end', 'places');
    const isNear = (value: number, expected: number) => Math.abs(value - expected) < 0.01;
    const center = getCenter(middle.rect);
    check(isNear(center.x, 210) && isNear(getBottom(middle.rect), 16) && middle.align === 'center', 'over the middle');
    check(isNear(start.rect.x, 124) && isNear(getBottom(start.rect), 16), 'beside the start');
    // The arrow at the end reaches 10 pixels to the side.
    check(isNear(getRight(end.rect), 296) && isNear(getBottom(end.rect), 8), 'over the arrow');
    check(isNear(getBottom(layOut({ ...right, markerSize: 50 })[2].rect), 13), 'over a smaller arrow');

    // A text that reaches the arrow stands clear of it, as it does beside the end.
    const long = layOut(withLabels(right, { middle: 'submit the form and wait a while' }))[0];
    check(long.rect.width > 140 && isNear(getBottom(long.rect), 8), 'a long label over the arrow');

    const down = withLabels(link('ac', 'a', 'bottom', 'c', 'top'), { middle: 'on key\n/ submit', end: 'x' });
    const [side, tip] = layOut(down);
    check(isNear(side.rect.x, 64) && side.align === 'left' && isNear(getCenter(side.rect).y, 120), 'on the right');
    check(side.lines.map((line) => line.text).join() === 'on key,/ submit', 'two lines');
    check(side.lines[1].y > side.lines[0].y + 15 && isNear(side.lines[0].x, 64), 'one under the other');
    check(isNear(tip.rect.x, 72) && isNear(getBottom(tip.rect), 196), 'above the box, right of the arrow');

    // A loop keeps its label away from the box, on whichever side it runs.
    for (const side of LINE_SIDES) {
        const loop = withLabels(link('aa', 'a', side, 'a', undefined), { middle: 'again' });
        const { rect } = layOut(loop)[0];
        const overlapsBox = rect.x < 120 && rect.x + rect.width > 0 && rect.y < 40 && rect.y + rect.height > 0;
        check(!overlapsBox && !crossesRect(routeLine(loop, nodeMap), rect), `loop from the ${side}`);
    }

    const dragged = layOut(withLabels(right, { middle: ['submit', 30, -12], start: ' ' }));
    check(dragged.length === 1 && isNear(dragged[0].rect.x, middle.rect.x + 30), 'offset, and no blank label');
    check(isNear(dragged[0].rect.y, middle.rect.y - 12), 'offset up');

    // The labels go along when the box moves, and their text is part of the picture and of the copied reference.
    const moved = moveItems({ nodes, lines: [right] }, ['b'], [], 100, 0);
    const movedLabel = layOutLabels(moved.lines[0], routeLine(moved.lines[0], buildNodeMap(moved)))[1];
    check(isNear(getCenter(movedLabel.rect).x, 260), 'moved with the line');

    const diagram = { nodes, lines: [{ ...right, color: '#dc2626' }, withLabels(down, { middle: ['far', 0, 400] })] };
    const image = drawDiagram(diagram)!;
    const texts = [...readSvg(image.toSvg()).querySelectorAll('text')];
    const text = texts.find((element) => element.textContent === 'submit')!;
    check(text.getAttribute('fill') === '#dc2626' && text.getAttribute('text-anchor') === 'middle', 'drawn');
    check(Number(text.getAttribute('x')) === 210 && image.height > 500, `picture ${image.height} high`);

    const reference = describeSelection({
        filePath: null, page: { id: 'p', name: '1' }, diagram, nodeIds: [], lineIds: ['ab', 'ac'],
    });
    check(reference.includes('(시작 글자: 1, 가운데 글자: submit, 끝 글자: 0..*)'), reference);
});

tests.set('Labels, loops and marks survive TTD saves and draw.io round trips', async () => {
    const mark = (id: string, type: MarkType, x: number, y: number) => {
        return { ...createNode(type, { x, y }, null), id, summary: `${id} memo` };
    };
    const nodes = [
        mark('s', 'start', 40, -100), box('a', 0, 0), box('b', 300, 200, 'titled-box'), mark('e', 'end', 100, 400),
        mark('c', 'choice', 500, 400),
    ];
    const lines = [
        withLabels(link('sa', 's', undefined, 'a', undefined), { middle: 'begin' }),
        withLabels(link('ab', 'a', 'right', 'b', 'top'), {
            start: '1', middle: ['submit\n[valid] & <ok>', 24, -9], end: ['0..*', -3, 40],
        }),
        withLabels(link('aa', 'a', 'left', 'a', 'top'), { middle: 'again', end: 'x' }),
        withLabels({ ...link('be', 'b', undefined, 'e', undefined), color: '#2563eb' }, { end: 'done' }),
        // Moved onto the line by hand, which an import must not take for a place that draw.io chose.
        withLabels(link('ba', 'b', 'left', 'a', 'bottom'), { middle: ['on it', 0, 12] }),
        link('plain', 'a', 'bottom', 'b', 'left'),
        withLabels(link('ce', 'c', 'left', 'e', undefined), { middle: '[else]' }),
    ];
    const diagram: Diagram = { nodes, lines };
    const text = serializeDiagram(diagram);
    const [begin, submit, , , , plain] = JSON.parse(text).pages[0].lines;
    check(begin.label === 'begin' && begin.labelOffset === undefined && !('startLabel' in begin), 'saved label');
    check(submit.startLabel === '1' && submit.labelOffset.join() === '24,-9', 'saved offset');
    check(submit.endLabel === '0..*' && submit.endLabelOffset.join() === '-3,40', 'saved end label');
    check(!Object.keys(plain).some((key) => /label/i.test(key)), 'nothing about missing labels');
    check(serializeDiagram(parseDiagram(text)) === text, 'saved again');

    const model = await roundTrip(diagram);
    const cells = [...model.querySelectorAll('mxCell')];
    const find = (id: string) => cells.find((cell) => cell.getAttribute('id') === id)!;
    check(find('ab').getAttribute('value') === 'submit\n[valid] & <ok>', 'label of the edge');
    check(cells.filter((cell) => cell.getAttribute('style')?.startsWith('edgeLabel;')).length === 4, 'labels at ends');
    check(find('aa').getAttribute('source') === find('aa').getAttribute('target'), 'loop');
    check(model.querySelector('[id="s"] mxCell')!.getAttribute('style')!.includes('shape=startState;'), 'start state');
});

tests.set('Labels, loops and state symbols drawn in draw.io', async () => {
    const vertex = (id: string, x: number, y: number, style = '', value = '') => `<mxCell id="${id}" value="${value}"
        style="${style}" vertex="1" parent="1"><mxGeometry x="${x}" y="${y}" width="120" height="40" as="geometry"/>
        </mxCell>`;
    const label = (id: string, edge: string, position: number, value: string, style = 'edgeLabel;html=1;') => {
        return `<mxCell id="${id}" value="${value}" style="${style}" vertex="1" connectable="0" parent="${edge}">
            <mxGeometry x="${position}" relative="1" as="geometry"/></mxCell>`;
    };
    const edge = (id: string, from: string, to: string, value = '', geometry = '') => `<mxCell id="${id}" edge="1"
        value="${value}" source="${from}" target="${to}" parent="1" style="html=1;"><mxGeometry relative="1"
        ${geometry} as="geometry"/></mxCell>`;
    const model = await read(`<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>
        ${vertex('s', 0, -100, 'ellipse;html=1;shape=startState;fillColor=#111111;')}
        ${vertex('n', 0, -200, 'ellipse;html=1;shape=endState;fillColor=#111111;', 'named')}
        ${vertex('c', 0, -300, 'rhombus;whiteSpace=wrap;html=1;')}${vertex('q', 0, -400, 'rhombus;html=1;', 'Paid?')}
        ${vertex('a', 0, 0)}${vertex('b', 320, 0)}
        ${edge('over', 'a', 'b', '&lt;b&gt;go&lt;/b&gt;')}${label('one', 'over', -0.9, '1')}
        ${label('two', 'over', 0.7, 'more')}${label('three', 'over', 0.9, 'text')}
        ${edge('apart', 'a', 'b', 'below', 'y="-40"')}${label('icon', 'apart', 0, '', 'ellipse;')}
        ${edge('loop', 'a', 'a', 'again')}
    </root></mxGraphModel>`);
    const { diagram, changes } = importDrawio(model, IMPORT);
    const [over, apart, loop] = diagram.lines;
    const show = (line: DiagramLine) => JSON.stringify(line.labels);
    // draw.io writes over the line, and the editor beside it. Labels at the same end are joined.
    const joined = '{"middle":{"text":"go"},"start":{"text":"1"},"end":{"text":"more\\ntext"}}';
    check(show(over) === joined, 'labels ' + show(over));
    const { x, y } = getCenter(layOutLabels(apart, routeLine(apart, buildNodeMap(diagram)))[0].rect);
    check(Math.hypot(x - 220, y - 60) < 0.1, `a label off the line keeps its place ${x} ${y}`);
    check(loop.start.nodeId === 'a' && loop.end.nodeId === 'a' && loop.labels?.middle?.text === 'again', 'loop');
    const types = diagram.nodes.map((node) => node.type).join();
    check(types === 'start,box,choice,diamond,box,box', 'a symbol with text is a diamond or a box ' + types);
    const reported = [...changes.keys()].sort().join();
    check(reported === 'lineLabelStyles,lineShapes,unsupportedShapes', reported);
});

tests.set('Labels are typed on the line, dragged beside it and edited in the panel', async () => {
    const get = useEditorStore.getState;
    const canvas = await openCanvas({ nodes: [box('a', 100, 100), box('b', 400, 100)], lines: [
        link('ab', 'a', 'right', 'b', 'left'),
    ] });
    const panel = document.createElement('div');
    document.body.append(panel);
    const root = createRoot(panel);
    root.render(createElement(PropertyPanel));
    const labels = () => JSON.stringify(get().diagram.lines[0].labels);
    const editor = () => canvas.container.querySelector<HTMLTextAreaElement>('.label-editor');
    const type = async (field: HTMLTextAreaElement, text: string) => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, text);
        field.dispatchEvent(new Event('input', { bubbles: true }));
        await canvas.settle();
    };
    const press = async (key: string) => {
        editor()!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
        await canvas.settle();
    };
    const shown = () => [...canvas.container.querySelectorAll('.line-label')].map((text) => text.textContent).join();

    try {
        await canvas.doubleClick({ x: 280, y: 121 });
        check(document.activeElement === editor() && get().selection.lineIds.join() === 'ab', 'editor');
        await type(editor()!, 'submit');
        const box = editor()!.getBoundingClientRect();
        check(Math.abs((box.left + box.right) / 2 - 310) < 1 && box.bottom < 120, 'over the middle of the line');
        await press('Escape');
        check(editor() === null && labels() === '{"middle":{"text":"submit"}}' && shown() === 'submit', labels());
        check(get().past.length === 1, 'one step');

        // Dragging the label moves it alone. Back near its own place, it stays there again.
        await canvas.drag({ x: 310, y: 108 }, { x: 330, y: 90 }, { x: 350, y: 160 });
        check(labels() === '{"middle":{"text":"submit","offset":{"x":40,"y":52}}}', 'dragged ' + labels());
        const { start, end } = get().diagram.lines[0];
        check(start.nodeId === 'a' && end.nodeId === 'b' && get().past.length === 2, 'the line stays');
        await canvas.drag({ x: 350, y: 160 }, { x: 330, y: 120 }, { x: 312, y: 109 });
        check(labels() === '{"middle":{"text":"submit"}}', 'back in its place ' + labels());

        // A click on the label selects its line, and a double click edits it.
        setSelection({ nodeIds: [], lineIds: [] });
        await canvas.drag({ x: 310, y: 108 });
        check(get().selection.lineIds.join() === 'ab' && get().past.length === 3, 'click');
        await canvas.doubleClick({ x: 310, y: 108 });
        check(shown() === '' && editor()!.value === 'submit', 'the editor shows the text instead');
        await type(editor()!, ' ');
        // A hidden window reports no change of focus, so the test does.
        editor()!.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
        await canvas.settle();
        check(labels() === undefined && get().past.length === 4, 'an empty text removes the label');

        // The panel writes labels at the ends as well.
        const fields = () => [...panel.querySelectorAll<HTMLTextAreaElement>('.line-label-row textarea')];
        check(fields().length === 3 && fields()[2].getAttribute('aria-label') === '끝 글자', 'fields');
        fields()[2].dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
        await type(fields()[2], '0..');
        await type(fields()[2], '0..*');
        check(shown() === '0..*' && get().past.length === 4, 'shown while typing');
        fields()[2].dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
        check(labels() === '{"end":{"text":"0..*"}}' && get().past.length === 5, 'one step for the field ' + labels());

        const reset = () => [...panel.querySelectorAll<HTMLButtonElement>('.button')]
            .find((button) => button.textContent === '글자 위치 되돌리기')!;
        check(reset().disabled, 'nothing to reset');
        commitDiagram({ ...get().diagram, lines: [withLabels(get().diagram.lines[0], { end: ['0..*', 5, 30] })] });
        await canvas.settle();
        reset().click();
        check(labels() === '{"end":{"text":"0..*"}}', 'reset ' + labels());
        undo();
        check(labels().includes('offset'), 'undo');
    } finally {
        root.unmount();
        panel.remove();
        canvas.close();
    }
});

tests.set('Memos of lines survive TTD saves and draw.io round trips', async () => {
    const nodes = [box('a', 0, 0), box('b', 300, 200)];
    const memo = { summary: '승인한 뒤에만 & <한 번>', detail: '# 조건\n- [ ] 재고 "확인"' };
    const lines = [
        { ...withLabels(link('both', 'a', 'right', 'b', 'top'), { middle: 'go', end: '1' }), ...memo },
        { ...link('short', 'a', 'bottom', 'b', 'left'), summary: '개요만' },
        { ...link('long', 'a', 'left', 'a', 'top'), detail: '상세만' },
        link('plain', 'b', 'right', 'a', 'top'),
    ];
    const text = serializeDiagram({ nodes, lines });
    const saved = JSON.parse(text).pages[0].lines;
    check(saved[0].summary === memo.summary && saved[0].detail === memo.detail, 'saved');
    check(!('detail' in saved[1]) && !('summary' in saved[2]) && !('summary' in saved[3]), 'nothing about empty parts');
    check(serializeDiagram(parseDiagram(text)) === text, 'saved again');
    const model = await roundTrip({ nodes, lines });
    check(model.querySelector('[id="both"]')!.getAttribute('label') === 'go', 'the object holds the label');
    check(model.querySelector('mxCell[id="plain"]') !== null, 'no object without a memo');

    // A file without the fields, and a tooltip or link that draw.io gave to an edge.
    const { summary: _, detail: __, ...older } = saved[0];
    const before = JSON.stringify({ ...JSON.parse(text), pages: [{ ...JSON.parse(text).pages[0], lines: [older] }] });
    const [read0] = parseDiagram(before).lines;
    check(read0.summary === '' && read0.detail === '', 'read as empty');
    const drawn = importDrawio(await read(`<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>
        <UserObject id="e" label="next" tooltip="when paid" link="https://example.com"><mxCell edge="1" parent="1">
        <mxGeometry relative="1" as="geometry"><mxPoint x="0" y="0" as="sourcePoint"/>
        <mxPoint x="200" y="0" as="targetPoint"/></mxGeometry></mxCell></UserObject></root></mxGraphModel>`), IMPORT);
    const [line] = drawn.diagram.lines;
    check(line.summary === 'when paid' && line.labels?.middle?.text === 'next', 'tooltip ' + line.summary);
    check([...drawn.changes.keys()].join() === 'lineLinks', [...drawn.changes.keys()].join());
});

tests.set('The memo of a line is edited in the panels and shows while pointing at the line', async () => {
    useEditorStore.setState({ isBottomPanelOpen: false });
    const get = useEditorStore.getState;
    // A box and a line may share an id only in a file written by hand, and their memos stay apart.
    const canvas = await openCanvas({ nodes: [box('ab', 100, 100), box('b', 400, 100)], lines: [
        link('ab', 'ab', 'right', 'b', 'left'), link('ba', 'b', 'bottom', 'ab', 'bottom'),
    ] });
    const panel = document.createElement('div');
    document.body.append(panel);
    const root = createRoot(panel);
    root.render(createElement(PropertyPanel));
    const getView = (part: 'summary' | 'detail') => EditorView.findFromDOM(
        panel.querySelector(part === 'summary' ? '.memo-summary .cm-editor' : '.memo-detail .cm-editor, '
            + '.memo-frame .cm-editor')!,
    )!;
    const type = async (part: 'summary' | 'detail', text: string) => {
        const view = getView(part);
        view.contentDOM.dispatchEvent(new FocusEvent('focus'));
        view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, userEvent: 'input' });
        view.contentDOM.dispatchEvent(new FocusEvent('blur'));
        await canvas.settle();
    };
    const title = () => canvas.container.querySelector('.canvas-lines title')?.textContent;
    /** Whether a point of the canvas reaches a line that shows its memo. */
    const reachesMemo = (x: number, y: number) => {
        const { left, top } = canvas.container.querySelector('.canvas')!.getBoundingClientRect();
        return Boolean(document.elementFromPoint(left + x, top + y)?.closest('g.has-memo'));
    };

    try {
        setSelection({ nodeIds: [], lineIds: ['ab'] });
        await canvas.settle();
        const placeholder = panel.querySelector('.memo-frame .cm-placeholder')?.textContent;
        check(placeholder?.startsWith('이 선을') === true, 'placeholder ' + placeholder);
        check(title() === undefined, 'nothing to show for an empty memo');
        await type('detail', '반납 기한 안에서만');
        check(get().diagram.lines[0].detail === '반납 기한 안에서만' && get().past.length === 1, 'one step');
        check(get().diagram.nodes[0].detail === '', 'not the box with the same id');
        check(title() === '반납 기한 안에서만', 'the detail without a summary');
        await type('summary', '연장');
        check(title() === '연장', 'the summary first');

        // Pointing at the line reaches the strip along it, and no icon stands beside it.
        check(reachesMemo(300, 123) && !reachesMemo(300, 135) && !reachesMemo(310, 108), 'where the title shows');
        check(canvas.container.querySelector('.canvas-lines svg') === null, 'no icon');

        // A line without a memo, several lines, and undo.
        setSelection({ nodeIds: [], lineIds: ['ba'] });
        await canvas.settle();
        check(getView('summary').state.doc.toString() === '', 'the other line has its own memo');
        setSelection({ nodeIds: [], lineIds: ['ab', 'ba'] });
        await canvas.settle();
        check(panel.querySelector('.memo-editor') === null, 'no memo for two lines');
        setSelection({ nodeIds: [], lineIds: ['ab'] });
        await canvas.settle();
        undo();
        undo();
        await canvas.settle();
        check(getView('detail').state.doc.toString() === '' && title() === undefined, 'undone');
        redo();
        await canvas.settle();

        // The bottom panel takes the memo over, under the names of the boxes at both ends.
        root.render([createElement(PropertyPanel, { key: 'p' }), createElement(BottomPanel, { key: 'b' })]);
        useEditorStore.setState({ isBottomPanelOpen: true });
        await canvas.settle();
        check(panel.querySelector('.memo-section-target')?.textContent === '상자 ab → 상자 b', 'name of the line');
        check(panel.querySelectorAll('.memo-editor').length === 2, 'the memo moves to the bottom panel');
        check(getView('detail').state.doc.toString() === '반납 기한 안에서만', 'memo in the bottom panel');
    } finally {
        useEditorStore.setState({ isBottomPanelOpen: false });
        root.unmount();
        panel.remove();
        canvas.close();
    }
});

tests.set('Fixed sides survive TTD saves and draw.io round trips', async () => {
    const nodes = [box('a', 0, 0), box('b', 300, 200, 'titled-box'), box('c', -300, 300)];
    const lines = [link('ab', 'a', 'right', 'b', 'left'), link('ac', 'a', undefined, 'c', 'top')];
    const diagram = { nodes, lines };
    const text = serializeDiagram(diagram);
    check(text.includes('"fromSide": "right"') && text.includes('"toSide": "left"'), 'saved sides');
    check(text.includes('"toSide": "top"') && (text.match(/fromSide/g) ?? []).length === 1, 'automatic end omitted');
    const parsed = parseDiagram(text);
    check(parsed.lines[0].start.side === 'right' && parsed.lines[1].start.side === undefined, 'read sides');
    const model = await roundTrip(diagram);
    const styles = Array.from(model.querySelectorAll('mxCell[edge="1"]'), (cell) => cell.getAttribute('style') ?? '');
    check(!styles[0].includes('Perimeter=0') && styles[1].includes('exitPerimeter=0;'), 'draw.io connection points');
});

tests.set('Places on a side survive draw.io', async () => {
    const at = (line: DiagramLine, start: number, end: number): DiagramLine => ({
        ...line, start: { ...line.start, position: start }, end: { ...line.end, position: end },
    });
    const nodes = [{ ...box('a', 0, 0), width: 130 }, box('b', 300, 200), stack('s', 600, 0, 2)];
    nodes[2] = { ...nodes[2], height: 100, rowLines: [40] };
    const shaped = at(link('shaped', 'a', 'right', 'b', 'left'), 10, 30);
    const manualRoute = moveSegment(routeLine(shaped, buildNodeMap({ nodes, lines: [] })), 1, 250, shaped,
        buildNodeMap({ nodes, lines: [] }));
    await roundTrip({ nodes, lines: [
        at(link('ab', 'a', 'bottom', 'b', 'top'), 40, 70),
        at(link('aa', 'a', 'top', 'a', 'top'), 30, 90),
        { ...shaped, manualRoute },
        at(attach(link('bs', 'b', 'top', 's', 'left'), { row: 0, column: 0 }, { row: 1, column: 0 }), 100, 50),
    ] });
});

tests.set('draw.io connection points on a side become fixed sides', async () => {
    const edge = (id: string, style: string) => `<mxCell id="${id}" edge="1" source="a" target="b" parent="1"`
        + ` style="${style}"><mxGeometry relative="1"/></mxCell>`;
    const model = await read(`<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>
        <mxCell id="a" vertex="1" parent="1"><mxGeometry width="120" height="40" as="geometry"/></mxCell>
        <mxCell id="b" vertex="1" parent="1">
            <mxGeometry x="300" y="200" width="120" height="40" as="geometry"/>
        </mxCell>
        ${edge('center', 'exitX=0.5;exitY=1;exitDx=0;exitDy=0;entryX=0;entryY=0.5;')}
        ${edge('quarter', 'exitX=0.25;exitY=0;')}
        ${edge('corner', 'exitX=0;exitY=0;')}
        ${edge('floating', 'exitX=0.5;exitY=1;exitPerimeter=0;')}
        ${edge('edge', 'exitX=0.95;exitY=0;')}
    </root></mxGraphModel>`);
    const { diagram, changes } = importDrawio(model, IMPORT);
    const sides = diagram.lines.map((line) => `${line.start.side ?? '-'}/${line.end.side ?? '-'}`);
    check(sides.join(' ') === 'bottom/left top/- -/- -/- top/-', 'sides ' + sides.join(' '));
    check(diagram.lines.map((line) => line.start.position).join() === ',30,,,110', 'places on the sides');
    check(changes.get('movedConnections') === 1, 'only the point next to a corner moved');
    check(changes.get('offSideConnections') === 1, 'corner point');
});

/** A box of stacked rows, 20 high, like a TTC card with several name rows. */
function stack(id: string, x: number, y: number, rows: number): DiagramNode {
    return {
        ...box(id, x, y),
        height: rows * 20,
        rowLines: Array.from({ length: rows - 1 }, (_, index) => (index + 1) * 20),
        cells: Array.from({ length: rows }, (_, row) => createCell(row, 0, `r${row}`)),
    };
}

/** A box with a grid of equal cells. */
function grid(id: string, x: number, y: number, rows: number, columns: number): DiagramNode {
    return {
        ...box(id, x, y),
        width: columns * 40,
        height: rows * 20,
        columnLines: Array.from({ length: columns - 1 }, (_, index) => (index + 1) * 40),
        rowLines: Array.from({ length: rows - 1 }, (_, index) => (index + 1) * 20),
        cells: Array.from({ length: rows }, (_, row) => Array.from({ length: columns }, (_, column) => {
            return createCell(row, column);
        })).flat(),
    };
}

function attach(line: DiagramLine, start?: CellRef, end?: CellRef): DiagramLine {
    return {
        ...line,
        start: start === undefined ? line.start : { ...line.start, cell: start },
        end: end === undefined ? line.end : { ...line.end, cell: end },
    };
}

function formatEndCells(diagram: Diagram): string {
    const format = (end: LineEnd) => end.cell === undefined ? '-' : `${end.cell.row}${end.cell.column}`;
    return diagram.lines.map((line) => `${format(line.start)}>${format(line.end)}`).join(' ');
}

tests.set('Only cells on the outline take line ends, with a connection point on each side they lie on', async () => {
    const format = (node: DiagramNode) => getCellAnchors(node)
        .map(({ cell, side, point }) => `${cell.row}${cell.column}${side[0]}@${point.x},${point.y}`).join(' ');
    check(format(box('b', 0, 0)) === '00t@60,0 00r@120,20 00b@60,40 00l@0,20', 'one cell, four sides');
    check(format(stack('a', 0, 0, 3)) === '00t@60,0 00r@120,10 00l@0,10 10r@120,30 10l@0,30'
        + ' 20r@120,50 20b@60,60 20l@0,50', 'stacked rows ' + format(stack('a', 0, 0, 3)));

    const cells = grid('g', 0, 0, 3, 3);
    const anchors = getCellAnchors(cells);
    check(anchors.length === 12 && !anchors.some(({ cell }) => cell.row === 1 && cell.column === 1), 'inner cell');

    // A point on the inner cell goes to the nearest outer cell, the first in reading order on a tie.
    check(findAttachCell(cells, { x: 60, y: 30 }) === 1, 'nearest outer cell');
    check(findAttachCell(cells, { x: 60, y: 30 }, 'bottom') === 7, 'nearest cell on a fixed side');
    check(resolveEndCell(cells, { x: 0, y: 0, cell: { row: 1, column: 1 } }) === 0, 'recorded inner cell');
    check(resolveEndCell(cells, { x: 0, y: 0, cell: { row: 2, column: 1 } }) === 7, 'recorded outer cell');
    check(resolveEndCell(cells, { x: 50, y: 0, cell: { row: 2, column: 1 }, side: 'top' }) === 1, 'not on the side');
});

tests.set('Lines leave from the part of the outline that their cell covers', async () => {
    const a = stack('a', 0, 0, 3);
    const wide = (id: string, x: number, y: number) => ({ ...grid(id, x, y, 1, 2), width: 120, columnLines: [60] });
    const diagram: Diagram = {
        nodes: [a, box('b', 300, 0), stack('c', 300, 100, 3), wide('w', 0, 200), wide('d', 300, 200)],
        lines: [],
    };
    const nodes = buildNodeMap(diagram);
    const route = (line: DiagramLine) => formatRoute(routeLine(line, nodes));

    const fixed = checkRoute(attach(link('l', 'a', 'right', 'b', undefined), { row: 2, column: 0 }), diagram, 'fixed');
    check(formatRoute(fixed.slice(0, 1)) === '120,50', 'fixed end at the middle of its cell ' + formatRoute(fixed));

    // Cells whose rows do not overlap join through their middles; overlapping rows join straight across.
    const zigzag = attach(link('l', 'a', undefined, 'b', undefined), { row: 2, column: 0 }, { row: 0, column: 0 });
    check(route(zigzag) === '120,50 210,50 210,20 300,20', 'through the middles ' + route(zigzag));
    const across = attach(link('l', 'a', undefined, 'c', undefined), { row: 2, column: 0 }, { row: 0, column: 0 });
    check(route(across) === '120,50 210,50 210,110 300,110', 'rows apart ' + route(across));
    const straight = attach(link('l', 'c', undefined, 'd', undefined), { row: 2, column: 0 }, { row: 0, column: 1 });
    check(route(straight) === '390,160 390,200', 'straight down ' + route(straight));

    // A cell that does not lie on the facing side leaves from a side it lies on and goes around the box.
    const side = attach(link('l', 'w', undefined, 'b', undefined), { row: 0, column: 0 });
    const around = checkRoute(side, diagram, 'side');
    check(around[0].x === 30 && (around[0].y === 200 || around[0].y === 240), 'around ' + formatRoute(around));
    const free = attach({ ...link('l', 'w', undefined, 'w', undefined), end: { nodeId: null, x: 400, y: 220 } },
        { row: 0, column: 0 });
    const loose = checkRoute(free, diagram, 'free');
    check(loose[0].x === 30 && formatRoute(loose.slice(-1)) === '400,220', 'free end ' + formatRoute(loose));
});

tests.set('Line ends save their cells, and older files attach them to the cell at their point', async () => {
    const two = { ...grid('b', 300, 200, 1, 2), width: 120, columnLines: [60] };
    const diagram: Diagram = {
        nodes: [stack('a', 0, 0, 3), two],
        lines: [attach(link('l', 'a', 'right', 'b', undefined), { row: 2, column: 0 }, { row: 0, column: 1 })],
    };
    const text = serializeDiagram(diagram);
    check(text.includes('"version": 13') && text.includes('"fromCell": [2, 0]'), 'saved start cell');
    check(text.includes('"toCell": [0, 1]'), 'saved end cell');
    check(formatEndCells(parseDiagram(text)) === '20>01', 'read cells');

    const old = JSON.parse(text);
    old.version = 4;
    const sides = { id: 'side', from: 'a', fromSide: 'right', to: 'b', toSide: 'top' };
    old.pages[0].lines = [
        { ...sides, points: [[120, 10], [360, 10], [360, 200]] },
        { id: 'auto', from: 'a', to: 'b', points: [[60, 60], [60, 250], [390, 250], [390, 240]] },
    ].map((line) => ({ ...line, startMarker: 'none', endMarker: 'arrow' }));
    const opened = parseDiagram(JSON.stringify(old));
    check(formatEndCells(opened) === '00>00 20>01', 'cells at the saved points ' + formatEndCells(opened));
});

tests.set('Line ends follow their cells as rows and columns change', async () => {
    const base: Diagram = {
        nodes: [stack('a', 0, 0, 3), box('b', 300, 0), grid('g', 0, 200, 3, 3)],
        lines: [
            attach(link('right', 'a', 'right', 'b', 'right'), { row: 2, column: 0 }, { row: 0, column: 0 }),
            attach(link('top', 'a', 'top', 'b', undefined), { row: 0, column: 0 }, { row: 0, column: 0 }),
            attach(link('inner', 'g', undefined, 'b', undefined), { row: 0, column: 1 }, { row: 0, column: 0 }),
            attach(link('left', 'g', 'left', 'b', undefined), { row: 2, column: 0 }, { row: 0, column: 0 }),
        ],
    };

    // Merging the rows of a one-column box removes the line between them, so the grid splits back in a wider box.
    const range = { row: 1, column: 0, rowEnd: 3, columnEnd: 1 };
    const merged = mergeGridCells(base, 'g', range);
    const cases: [string, Diagram, string][] = [
        ['row added above', insertGridLine(base, 'a', 'row', 0), '30>00 00>00 01>00 20>00'],
        ['last row removed', removeGridLines(base, 'a', 'row', 2, 3), '10>00 00>00 01>00 20>00'],
        ['column added on the right', insertGridLine(base, 'b', 'column', 1), '20>01 00>01 01>01 20>01'],
        ['stacked rows merged', mergeGridCells(base, 'a', range), '10>00 00>00 01>00 20>00'],
        ['rows merged', merged, '20>00 00>00 01>00 10>00'],
        ['rows split', splitGridCells(merged, 'g', range), '20>00 00>00 01>00 20>00'],
        ['row added above an outer cell', insertGridLine(base, 'g', 'row', 0), '20>00 00>00 01>00 30>00'],
    ];

    for (const [label, diagram, expected] of cases)
        check(formatEndCells(diagram) === expected, `${label}: ${formatEndCells(diagram)}`);
});

tests.set('draw.io line ends attach to the cell at their connection point, and round trips keep the cell', async () => {
    await roundTrip({
        nodes: [stack('a', 0, 0, 3), box('b', 300, 0)],
        lines: [
            attach(link('fixed', 'a', 'right', 'b', undefined), { row: 2, column: 0 }, { row: 0, column: 0 }),
            attach(link('auto', 'a', undefined, 'b', undefined), { row: 1, column: 0 }, { row: 0, column: 0 }),
        ],
    });

    // Lines drawn to touching boxes keep the cells that the boxes become.
    const vertex = (id: string, y: number) => `<mxCell id="${id}" value="${id}" vertex="1" parent="1"`
        + ` style="rounded=0;"><mxGeometry y="${y}" width="120" height="20" as="geometry"/></mxCell>`;
    const model = await read(`<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>
        ${vertex('t1', 0)}${vertex('t2', 20)}${vertex('t3', 40)}
        <mxCell id="b" vertex="1" parent="1"><mxGeometry x="300" width="120" height="40" as="geometry"/></mxCell>
        <mxCell id="last" edge="1" source="t3" target="b" parent="1"><mxGeometry relative="1"/></mxCell>
        <mxCell id="middle" edge="1" source="t2" target="b" parent="1" style="exitX=1;exitY=0.5;">
            <mxGeometry relative="1"/>
        </mxCell>
    </root></mxGraphModel>`);
    const { diagram } = importDrawio(model, IMPORT);
    const card = diagram.nodes.find((node) => node.cells.length === 3);
    check(card !== undefined && diagram.lines.every((line) => line.start.nodeId === card.id), 'merged card');
    check(formatEndCells(diagram) === '20>00 10>00', 'cells of the merged boxes ' + formatEndCells(diagram));
    check(diagram.lines[1].start.side === 'right', 'fixed side');
});

function formatRoute(points: Point[]): string {
    return points.map((point) => `${point.x},${point.y}`).join(' ');
}

function shape(line: DiagramLine, nodes: DiagramNode[], index: number, value: number): DiagramLine {
    const nodeMap = buildNodeMap({ nodes, lines: [] });
    return { ...line, manualRoute: moveSegment(routeLine(line, nodeMap), index, value, line, nodeMap) };
}

tests.set('Moved segments keep their place while the boxes move', async () => {
    const nodes = [box('a', 0, 0), box('b', 200, 200)];
    const nodeMap = buildNodeMap({ nodes, lines: [] });
    const route = (line: DiagramLine, at: DiagramNode[] = nodes) => formatRoute(routeLine(line, buildNodeMap({
        nodes: at, lines: [],
    })));
    const fixed = link('ab', 'a', 'bottom', 'b', 'top');
    const base = routeLine(fixed, nodeMap);
    check(formatRoute(base) === '60,40 60,120 260,120 260,200', 'automatic ' + formatRoute(base));

    const shaped = shape(fixed, nodes, 1, 150);
    check(route(shaped) === '60,40 60,150 260,150 260,200', 'moved middle ' + route(shaped));
    const keptAway = formatRoute(moveSegment(base, 1, 30, fixed, nodeMap));
    check(keptAway === '60,40 60,50 260,50 260,200', 'kept one grid step from the box ' + keptAway);

    const moved = [nodes[0], { ...nodes[1], x: 300 }];
    check(route(shaped, moved) === '60,40 60,150 360,150 360,200', 'end followed the box ' + route(shaped, moved));
    checkRoute(shaped, { nodes: moved, lines: [shaped] }, 'followed box');

    const passed = [nodes[0], { ...nodes[1], y: 140 }];
    check(route(shaped, passed) === route(fixed, passed), 'automatic while the box passes the segment');
    check(!serializeDiagram({ nodes: passed, lines: [shaped] }).includes('manualRoute'), 'unused route saved');

    const stub = formatRoute(moveSegment(base, 0, 100, fixed, nodeMap));
    check(stub === '60,40 60,60 100,60 100,120 260,120 260,200', 'stub at a fixed side ' + stub);

    const auto = link('auto', 'a', undefined, 'b', undefined);
    const autoBase = routeLine(auto, nodeMap);
    check(formatRoute(autoBase) === formatRoute(base), 'automatic sides ' + formatRoute(autoBase));
    const slid = shape(auto, nodes, 0, 100);
    check(route(slid) === '100,40 100,120 260,120 260,200', 'slid along the side ' + route(slid));
    const shifted = [{ ...nodes[0], x: -50 }, nodes[1]];
    check(route(slid, shifted) === '70,40 70,120 260,120 260,200', 'stayed on the side ' + route(slid, shifted));
    const beyond = formatRoute(moveSegment(autoBase, 0, 150, auto, nodeMap));
    check(beyond === '60,40 60,60 150,60 150,120 260,120 260,200', 'stub beyond the side ' + beyond);

    const free = { ...createLine({ nodeId: null, x: 0, y: 0 }, { nodeId: null, x: 0, y: 100 }, 'none'), id: 'free' };
    const freeRoute = moveSegment(routeLine(free, nodeMap), 0, 50, free, nodeMap);
    check(formatRoute(freeRoute) === '50,0 50,100', 'free line ' + formatRoute(freeRoute));
    const freeShaped = {
        ...free, manualRoute: freeRoute, start: { ...free.start, x: 50 }, end: { ...free.end, x: 50 },
    };
    check(route(freeShaped) === '50,0 50,100', 'free line route');

    const both = moveItems({ nodes, lines: [shaped] }, ['a', 'b'], [], 10, 20).lines[0];
    check(formatRoute(both.manualRoute!) === '70,60 70,170 270,170 270,220', 'moved with both boxes');
    const one = moveItems({ nodes, lines: [shaped] }, ['b'], [], 10, 20).lines[0];
    check(one.manualRoute === shaped.manualRoute, 'kept when one box moves');
    const pasted = insertFragment(createEmptyDiagram(), { nodes, lines: [shaped] }, { x: 5, y: 5 }).diagram.lines[0];
    check(formatRoute(pasted.manualRoute!) === '65,45 65,155 265,155 265,205', 'pasted');
});

tests.set('Moved segments survive TTD saves and draw.io round trips', async () => {
    const nodes = [box('a', 0, 0), box('b', 200, 200), box('c', 400, 0)];
    const lines = [
        shape(link('ab', 'a', 'bottom', 'b', 'top'), nodes, 0, 100),
        shape(link('cb', 'c', undefined, 'b', undefined), nodes, 1, 150),
        link('ac', 'a', 'right', 'c', 'left'),
    ];
    const diagram = { nodes, lines };
    const text = serializeDiagram(diagram);
    check((text.match(/"manualRoute": true/g) ?? []).length === 2, 'saved routes');
    const parsed = parseDiagram(text);
    check(parsed.lines.map((line) => line.manualRoute !== undefined).join() === 'true,true,false', 'read routes');
    check(serializeDiagram(parsed) === text, 'saved again');
    await roundTrip(diagram);
});

tests.set('draw.io waypoints on right angles stay as a shaped route', async () => {
    const edge = (id: string, points: string) => `<mxCell id="${id}" edge="1" source="a" target="b" parent="1"`
        + ` style="edgeStyle=orthogonalEdgeStyle;"><mxGeometry relative="1" as="geometry"><Array as="points">`
        + `${points}</Array></mxGeometry></mxCell>`;
    const model = await read(`<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>
        <mxCell id="a" vertex="1" parent="1"><mxGeometry width="120" height="40" as="geometry"/></mxCell>
        <mxCell id="b" vertex="1" parent="1">
            <mxGeometry x="300" y="200" width="120" height="40" as="geometry"/>
        </mxCell>
        ${edge('kept', '<mxPoint x="60" y="100"/><mxPoint x="360" y="100"/>')}
        ${edge('diagonal', '<mxPoint x="200" y="100"/>')}
    </root></mxGraphModel>`);
    const { diagram, changes } = importDrawio(model, IMPORT);
    const [kept, diagonal] = diagram.lines;
    check(formatRoute(kept.manualRoute ?? []) === '60,40 60,100 360,100 360,200', 'kept route');
    check(diagonal.manualRoute === undefined, 'diagonal route');
    check(changes.get('manualRoutes') === 1, 'reported diagonal');
});

tests.set('Page-free TTD samples, fitted size, origin and complete model round trip', async () => {
    const samples = [
        [classSample, 760, 560], [stateSample, 740, 470], [erdSample, 1225, 450], [ttcSample, 1260, 1000],
    ] as const;

    for (const [source, width, height] of samples) {
        const diagram = parseDiagram(source);
        check(serializeDocument(parseDocument(source)) === source, 'sample written as the editor saves it');
        const model = await roundTrip(diagram);
        check(model.getAttribute('pageWidth') === String(width), 'width');
        check(model.getAttribute('pageHeight') === String(height), 'height');
        check(!diagram.paper && !serializeDiagram(diagram).includes('"paper"'), 'paper added to TTD');
    }

    const model = await roundTrip(createEmptyDiagram());
    check(model.getAttribute('pageWidth') === '827' && model.getAttribute('pageHeight') === '1169', 'A4');
});

tests.set('Page selection, Rack and TTC defaults, optional TTC restoration, labels and warnings', async () => {
    const pages = readDrawioPages(resources);
    check(pages.map((page) => page.name).join(',') === 'Rack,TTC', 'page names');
    const rack = importDrawio(await readPageModel(pages[0]), IMPORT).diagram;
    check(rack.nodes.length === 3 && rack.lines.length === 2, 'Rack content');
    check(rack.paper?.width === 500 && rack.paper.height === 300, 'Rack size');
    await roundTrip(rack);
    const model = await readPageModel(pages[1]);
    const { diagram, changes } = importDrawio(model, IMPORT);
    check(diagram.paper?.width === 1500 && diagram.paper.height === 2300, 'TTC size');
    const flat = importDrawio(model, { mergeTouching: false, recoverTtc: false }).diagram;
    check(flat.nodes.length === 136 && flat.nodes.every((node) => node.parentId === null), 'flat cells');
    check(diagram.nodes.length === 96 && changes.get('mergedBoxes') === 40, 'merged');
    const names = (node: DiagramNode) => node.cells.map((cell) => cell.text).filter(Boolean).join(' / ');
    check(diagram.nodes.filter((node) => names(node) === 'ICold Weapon / Bow').length === 2, 'attached cards');
    const allCells = diagram.nodes.flatMap((node) => node.cells);
    check(allCells.some((cell) => cell.text === 'Melee\nRanged\nMagic'), 'line breaks');
    check(allCells.some((cell) => cell.text === 'String' && !cell.bold), 'HTML override');
    check(allCells.some((cell) => cell.text === 'GameManager' && cell.underline), 'underline');
    const loops = diagram.lines.filter(({ start, end }) => start.nodeId !== null && start.nodeId === end.nodeId);
    check(diagram.lines.length === 26 && loops.length === 1, `${diagram.lines.length} lines, ${loops.length} loops`);
    await roundTrip(diagram);
    const restored = importDrawio(model, TTC_IMPORT).diagram;
    const attached = restored.nodes.find((node) => names(node) === 'IWeapon / Weapon');
    check(attached?.rowLines.join() === '20,40' && attached.cells.length === 3, 'stacked name rows');
    const player = restored.nodes.find((node) => getNodeName(node) === 'Player' && node.y === 120);
    check(player?.rowLines.join() === '20' && player.columnLines.join() === '170', 'two-part body');
    check(player.cells.length === 3 && player.cells[0].columnSpan === 2, 'title over two body cells');
    const members = restored.nodes.filter((node) => node.parentId === player.id);
    check(members.length === 4 && members.every((node) => node.parentCell?.row === 1), 'four children in the body');
    check(restored.nodes.some((node) => getNodeName(node) === 'Bow' && node.rowLines.length === 1
        && node.columnLines.length === 0), 'single body');
    await roundTrip(restored);
});

tests.set('Negative coordinates, free ends, all markers, Unicode, multiline memos, links and styles', async () => {
    const title = { ...createCell(0, 0, '<T> & "이름"\n다음', '#123456'), columnSpan: 2, bold: true, underline: true };
    const node: DiagramNode = {
        ...createTitledBox({ x: -140.5, y: -91 }, null),
        id: '0', summary: '개요\n**글자** & <a>', detail: '| 상세 |\n- [x] "끝"', link: '../a.md',
        columnLines: [65], cells: [title, createCell(1, 0, '', 'none', true), createCell(1, 1, '', 'none')],
    };
    const url = { ...createNode('text', { x: -130, y: -50 }, node.id), id: '1', link: 'https://example.org/?a=1&b=2' };
    const lines = LINE_MARKERS.map((marker, i) => ({
        ...createLine({ nodeId: null, x: -600.5, y: i * 50 }, { nodeId: null, x: -3, y: i * 50 }, marker),
        startMarker: marker, dashed: true, markerSize: 75,
    }));
    const model = await roundTrip({ nodes: [node, url], lines });
    check(model.querySelector('mxPoint[as="sourcePoint"]') !== null, 'free point');
});

tests.set('Paper survives edits, TTD save, undo, redo and content outside page bounds', async () => {
    const diagram = parseDiagram(ttcSample);
    diagram.paper = { width: 100, height: 200, scale: 0.5, visible: false };
    const moved = moveItems(diagram, ['request'], [], -800, 2000);
    const inserted = insertFragment(moved, { nodes: [moved.nodes[0]], lines: [] }, { x: 5, y: 5 });
    const removed = removeItems(inserted.diagram, inserted.nodeIds, []);
    check(removed.paper === diagram.paper, 'metadata lost during edit');
    loadDocument(toDocument(diagram), 'sample.ttd');
    commitDiagram(removed);
    undo();
    check(useEditorStore.getState().diagram === diagram, 'undo');
    redo();
    const saved = parseDiagram(serializeDiagram(useEditorStore.getState().diagram));
    check(saved.paper?.scale === 0.5 && !saved.paper.visible, 'scale and visibility');
    const model = await roundTrip(saved);
    check(model.getAttribute('pageWidth') === '100', 'size changed');
    check(model.querySelector('[id="request"] mxGeometry')?.getAttribute('x') === '-740', 'position changed');
});

tests.set('Compressed page and draw.io edits to geometry, text, hierarchy and connections', async () => {
    const model = await read(exportDrawio([{ name: 'test', diagram: parseDiagram(ttcSample) }]));
    const node = model.querySelector('[id="request"]')!;
    node.setAttribute('label', '수정');
    const geometry = node.querySelector('mxGeometry')!;
    geometry.setAttribute('x', String(Number(geometry.getAttribute('x')) + 35));
    model.querySelector('[id="request-member"] mxCell')!.setAttribute('parent', '1');
    model.querySelector('mxCell[source="checkout-action"]')!.setAttribute('target', 'loan');
    const text = encodeURIComponent(new XMLSerializer().serializeToString(model));
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const encoded = btoa(String.fromCharCode(...new Uint8Array(await new Response(stream).arrayBuffer())));
    const xml = '<mxfile><diagram>!!</diagram><diagram>' + encoded + '</diagram></mxfile>';
    const changed = importDrawio(await read(xml, 1), IMPORT).diagram;
    check(changed.nodes.some((item) => getNodeName(item) === '수정' && item.x === 95), 'label and position');
    check(changed.nodes.find((item) => item.id === 'request-member')?.parentId === null, 'parent');
    check(changed.lines.some((line) => line.start.nodeId === 'checkout-action' && line.end.nodeId === 'loan'), 'edge');
});

tests.set('Out-of-order groups, layers, HTML, internal links and nested free ends', async () => {
    const model = await read(`<mxGraphModel><root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <mxCell id="2" parent="0" visible="0"/>
        <mxCell id="hidden" parent="2" vertex="1"/>
        <object id="child" label="&amp;lt;ok&amp;gt;&lt;br&gt;한글" tooltip="설명" ttdLink="#hidden">
            <mxCell parent="group" vertex="1" style="text;html=1;fontStyle=5;">
                <mxGeometry x="0.5" y="0.5" relative="1" width="60" height="20">
                    <mxPoint as="offset" x="-10" y="5"/>
                </mxGeometry>
            </mxCell>
        </object>
        <mxCell id="edge" edge="1" source="child" parent="group" style="endArrow=diamond;endFill=0;">
            <mxGeometry relative="1"><mxPoint as="targetPoint" x="-10" y="5"/></mxGeometry>
        </mxCell>
        <mxCell id="group" parent="1" vertex="1" style="group;">
            <mxGeometry x="-20" y="50" width="200" height="100"/>
        </mxCell>
    </root></mxGraphModel>`);
    const { diagram, changes } = importDrawio(model, IMPORT);
    const child = diagram.nodes[1];
    check(diagram.nodes.length === 2 && child.parentId === 'group', 'hierarchy');
    const [childLabel] = child.cells;
    check(child.x === 70 && child.y === 105 && childLabel.bold && childLabel.underline, 'relative position and flags');
    check(childLabel.text === '<ok>\n한글' && child.summary === '설명', 'label and tooltip');
    check(child.link === '#hidden' && changes.has('missingLinkTarget'), 'broken link');
    const line = diagram.lines[0];
    check(line.start.nodeId === child.id && line.endMarker === 'hollow-diamond', 'half-attached edge');
    check(line.end.nodeId === null && line.end.x === -30 && line.end.y === 55, 'nested free end');
    check(!changes.has('mergedLayers'), 'hidden layer merged');
});

tests.set('Low draw.io headers move content below the title row, and visible layers are merged', async () => {
    const model = await read(`<mxGraphModel><root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <mxCell id="2" parent="0"/>
        <mxCell id="class" value="Class" style="swimlane;startSize=26;" vertex="1" parent="1">
            <mxGeometry width="160" height="120" as="geometry"/>
        </mxCell>
        <mxCell id="field" value="+ field" style="text;" vertex="1" parent="class">
            <mxGeometry y="26" width="160" height="26" as="geometry"/>
        </mxCell>
        <mxCell id="inner" value="Inner" style="swimlane;" vertex="1" parent="class">
            <mxGeometry x="10" y="52" width="100" height="60" as="geometry"/>
        </mxCell>
        <mxCell id="row" value="row" style="text;" vertex="1" parent="inner">
            <mxGeometry y="23" width="100" height="20" as="geometry"/>
        </mxCell>
        <mxCell id="edge" edge="1" source="field" parent="class" style="endArrow=none;">
            <mxGeometry relative="1" as="geometry"><mxPoint as="targetPoint" x="150" y="100"/></mxGeometry>
        </mxCell>
        <mxCell id="tall" value="Tall" style="swimlane;startSize=40;" vertex="1" parent="2">
            <mxGeometry x="300" width="100" height="100" as="geometry"/>
        </mxCell>
        <mxCell id="body" value="body" style="text;" vertex="1" parent="tall">
            <mxGeometry y="40" width="100" height="20" as="geometry"/>
        </mxCell>
    </root></mxGraphModel>`);
    const { diagram, changes } = importDrawio(model, IMPORT);
    const node = (id: string) => diagram.nodes.find((item) => item.id === id)!;
    check(node('class').y === 0 && node('class').height === 124, 'header shift grows the box');
    check(node('field').y === 30, 'first row below the title');
    check(node('inner').y === 56 && node('inner').height === 67, 'default 23px header');
    check(node('row').y === 86, 'nested shifts add up');
    check(diagram.lines[0].end.x === 150 && diagram.lines[0].end.y === 104, 'free end moves with content');
    check(node('tall').height === 100 && node('body').y === 40, 'high header keeps content');
    check(changes.has('mergedLayers'), 'visible layers');
    check(changes.get('lowHeaders') === 2, 'low header report');
});

tests.set('TTC restoration nests boxes drawn inside another body', async () => {
    const cell = (id: string, x: number, y: number, width: number, height: number, label = '') =>
        `<mxCell id="${id}" value="${label}" vertex="1" parent="1">`
        + `<mxGeometry x="${x}" y="${y}" width="${width}" height="${height}" as="geometry"/></mxCell>`;
    const model = await read('<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>'
        + cell('outer', 0, 0, 300, 20, 'Outer') + cell('outer-body', 0, 20, 300, 200)
        + cell('inner', 20, 40, 200, 20, 'Inner') + cell('inner-body', 20, 60, 200, 100)
        + cell('leaf', 40, 80, 100, 40, 'Leaf') + cell('side', 240, 40, 40, 40, 'Side')
        + '<mxCell id="link" edge="1" source="inner-body" target="side" parent="1"><mxGeometry relative="1"/></mxCell>'
        + '</root></mxGraphModel>');
    const { diagram, changes } = importDrawio(model, TTC_IMPORT);
    const node = (id: string) => diagram.nodes.find((item) => item.id === id);
    check(diagram.nodes.length === 4 && !node('outer-body') && !node('inner-body'), 'bodies merged');
    check(node('outer')?.rowLines.join() === '20' && node('outer')?.height === 220, 'outer box');
    const inner = node('inner');
    check(inner?.rowLines.join() === '20' && inner.parentId === 'outer', 'inner box nested');
    check(inner.parentCell?.row === 1 && node('leaf')?.parentCell?.row === 1, 'children in the body cells');
    check(inner.y === 40 && inner.height === 120, 'inner box in place');
    check(node('leaf')?.parentId === 'inner' && node('leaf')?.y === 80, 'leaf in place');
    check(node('side')?.parentId === 'outer' && node('side')?.y === 40, 'sibling of the inner box');
    check(diagram.lines[0].start.nodeId === 'inner', 'line remapped to the merged box');
    check(changes.get('mergedBoxes') === 2, 'merge report');
    check(changes.get('ttcCardBodies') === 2, 'restore report');
    await roundTrip(diagram);
});

tests.set('Page settings explicitly edited in draw.io survive a TTD save', async () => {
    const model = await read(exportDrawio([{ name: 'changed paper', diagram: parseDiagram(classSample) }]));
    model.setAttribute('pageWidth', '1250');
    model.setAttribute('pageHeight', '625');
    model.setAttribute('pageScale', '2');
    model.setAttribute('page', '0');
    const saved = parseDiagram(serializeDiagram(importDrawio(model, IMPORT).diagram));
    check(saved.paper?.width === 1250 && saved.paper.height === 625, 'edited paper');
    check(saved.paper.scale === 2 && !saved.paper.visible, 'edited scale');
    await roundTrip(saved);
});

tests.set('Invalid XML, compressed data, cyclic parents, duplicate IDs and unsupported shapes', async () => {
    const wrap = (s: string) => '<mxGraphModel><root><mxCell id="0"/>' + s + '</root></mxGraphModel>';

    for (const text of [
        '<mxfile>', '<mxfile><diagram>bad!</diagram></mxfile>', wrap('<mxCell id="0"/>'),
        wrap('<mxCell id="a" parent="b" vertex="1"/><mxCell id="b" parent="a" vertex="1"/>'),
        '<!DOCTYPE xml><mxGraphModel/>',
    ]) {
        let failed = false;

        try {
            importDrawio(await read(text), IMPORT);
        } catch {
            failed = true;
        }

        check(failed, 'invalid input accepted');
    }

    const xml = wrap('<mxCell id="1" parent="0"/><mxCell id="2" vertex="1" parent="1" style="shape=cloud;"/>');
    const result = importDrawio(await read(xml), IMPORT);
    check(result.changes.size && result.diagram.nodes[0].type === 'box', 'cloud conversion');
    check(!result.diagram.paper, 'unspecified paper');
});

tests.set('Import cancellation, dirty state, standalone export, no autosave and first TTD save', async () => {
    let closed = false;
    let saved = '';
    let discard = false;
    const exports = stubExports(['drawio']);
    window.desktopApi = {
        ...exports.api,
        askUnsavedChanges: async () => discard ? 'discard' : 'cancel',
        closeFile: () => { closed = true; },
        chooseSaveFile: async (suggestedPath) => suggestedPath,
        saveFile: async ({ path }) => {
            saved = path;
            return { status: 'saved', path };
        },
    } as Partial<Window['desktopApi']> as Window['desktopApi'];

    const before = createEmptyDiagram();
    loadDocument(toDocument(before), null);
    commitDiagram(parseDiagram(classSample));
    const get = useEditorStore.getState;
    const current = get();
    const next = parseDiagram(ttcSample);
    check(!await importDrawioDocument(toDocument(next), 'drawing.drawio') && get() === current && !closed, 'cancel');
    discard = true;
    check(await importDrawioDocument(toDocument(next), 'drawing.drawio') && closed, 'import');
    check(!get().filePath && isDirty(get()) && !get().past.length, 'new unsaved file');
    check(!await autoSaveDocument() && !saved, 'auto save');
    const imported = get();
    await exportDocument();
    const exported = String(exports.requests[0]?.pages[0].content);
    check(exported.includes('<mxfile') && get() === imported, 'standalone export');
    check(await saveDocument() && String(saved) === 'drawing.ttd' && !isDirty(get()), 'first save');
});

/** Cells as `row,column,rowSpan,columnSpan:text` in reading order. */
function formatCells(node: DiagramNode): string {
    return node.cells.map((cell) => {
        return `${cell.row},${cell.column},${cell.rowSpan},${cell.columnSpan}:${cell.text}`;
    }).join(' ');
}

tests.set('Version 2 titled boxes open as a title row above body cells', async () => {
    const file = JSON.stringify({
        format: 'twin-turbo-diagrams',
        version: 2,
        nodes: [
            {
                id: 'unit', type: 'titled-box', text: 'Unit', x: 0, y: 0, width: 200, height: 120, bold: true,
                dividerX: 100, fill: '#dae8fc', titleFill: '#fff2cc',
                children: [
                    { id: 'left', type: 'box', text: 'Left', x: 10, y: 40, width: 60, height: 40 },
                    { id: 'right', type: 'box', text: 'Right', x: 120, y: 40, width: 60, height: 40 },
                ],
            },
            { id: 'bare', type: 'titled-box', text: 'Bare', x: 300, y: 0, width: 120, height: 30 },
        ],
        lines: [],
    });
    const diagram = parseDiagram(file);
    const node = (id: string) => diagram.nodes.find((item) => item.id === id)!;
    const unit = node('unit');
    check(unit.type === 'box' && unit.rowLines.join() === '30' && unit.columnLines.join() === '100', 'grid lines');
    check(formatCells(unit) === '0,0,1,2:Unit 1,0,1,1: 1,1,1,1:', 'title over two body cells');
    check(unit.cells[0].bold && unit.cells[0].fill === '#fff2cc' && unit.cells[2].fill === '#dae8fc', 'cell styles');
    check(node('left').parentCell?.column === 0 && node('right').parentCell?.column === 1, 'children by side');
    check(node('bare').cells.length === 1 && node('bare').cells[0].text === 'Bare', 'title without a body');

    const text = serializeDiagram(diagram);
    check(text.includes('"version": 13') && !text.includes('titled-box'), 'saved as the current version');
    check(text.includes('"columns": [100, 100]') && text.includes('"rows": [30, 90]'), 'sizes');
    check(text.includes('"cell": [1, 1]') && text.includes('"text": "Bare"'), 'cells of children and plain text');
    check(serializeDiagram(parseDiagram(text)) === text, 'current version round trip');
});

tests.set('Cells keep their children as columns are added, moved and removed', async () => {
    let diagram: Diagram = {
        nodes: [
            { ...createTitledBox({ x: 0, y: 0 }, null), id: 't' },
            { ...createNode('box', { x: 10, y: 40 }, 't'), id: 'c', width: 60 },
        ],
        lines: [],
    };
    const node = (id: string) => diagram.nodes.find((item) => item.id === id)!;

    diagram = insertGridLine(diagram, 't', 'column', 1);
    check(node('t').width === 200 && node('t').columnLines.join() === '100', 'divided into two columns');
    check(formatCells(node('t')) === '0,0,1,2:제목 1,0,1,1: 1,1,1,1:', 'title spans the new column');
    const cell = node('c').parentCell;
    check(cell?.row === 1 && cell.column === 0 && node('c').x === 10, 'child stays');

    // A child that moves inside its cell pushes the line between the cells.
    const before = diagram;
    diagram = growContainers(moveItems(diagram, ['c'], [], 50, 0), ['t'], before);
    check(node('t').columnLines.join() === '130' && node('t').width === 200, 'pushed line');

    // Dragged into the child, the line pushes the child's column out, and the box grows to the left.
    const pushed = moveGridLine(diagram, 't', 'column', 0, 100);
    const pushedNode = (id: string) => pushed.nodes.find((item) => item.id === id)!;
    const { x, width, columnLines } = pushedNode('t');
    check(x === -30 && width === 230 && columnLines.join() === '130', `pushed column ${x} ${width} ${columnLines}`);
    check(pushedNode('c').x === 30 && pushedNode('c').y === 40, 'child moved with its column');
    diagram = moveGridLine(diagram, 't', 'column', 0, 160);
    check(node('t').columnLines.join() === '160', 'line moves away from the child');

    // Removing the child's column removes the child, and the title that spans both columns keeps the other one.
    diagram = removeGridLines(diagram, 't', 'column', 0, 1);
    check(formatCells(node('t')) === '0,0,1,1:제목 1,0,1,1:', 'one column left');
    check(diagram.nodes.length === 1 && node('t').width === 40, 'child removed with its column');

    // Adding a row to a plain box adds a cell instead of stretching the first one.
    const single = { ...createNode('box', { x: 0, y: 0 }, null), id: 'p', cells: [createCell(0, 0, 'A')] };
    let plain: Diagram = { nodes: [single], lines: [] };
    plain = insertGridLine(insertGridLine(plain, 'p', 'column', 1), 'p', 'row', 1);
    const grid = plain.nodes[0];
    check(grid.width === 120 && grid.height === 40, 'outline kept');
    check(grid.columnLines.join() === '60' && grid.rowLines.join() === '20', 'halves');
    check(formatCells(grid) === '0,0,1,1:A 0,1,1,1: 1,0,1,1: 1,1,1,1:', 'two by two');
});

tests.set('Added columns and rows divide the box, which grows only to keep whole and equal cells', async () => {
    const box = (id: string, width: number, height: number) => ({
        ...createNode('box', { x: 0, y: 0 }, null), id, width, height,
    });
    const add = (node: DiagramNode, axis: GridAxis, times: number): DiagramNode => {
        let diagram: Diagram = { nodes: [node], lines: [] };

        for (let time = 0; time < times; time++)
            diagram = insertGridLine(diagram, node.id, axis, axis === 'column'
                ? getColumnCount(diagram.nodes[0]) : getRowCount(diagram.nodes[0]));

        return diagram.nodes[0];
    };

    const thirds = add(box('a', 200, 40), 'column', 2);
    check(thirds.width === 201 && thirds.columnLines.join() === '67,134', 'equal thirds, one pixel wider');
    const uneven = add({ ...box('b', 150, 40), columnLines: [100], cells: [createCell(0, 0), createCell(0, 1)] },
        'column', 1);
    check(uneven.width === 150 && uneven.columnLines.join() === '67,100', 'other columns keep their proportions');
    const low = add(box('c', 120, 40), 'row', 2);
    check(low.height === 60 && low.rowLines.join() === '20,40', 'rows keep the smallest cell size');

    // Name rows keep their heights, and the body shares the rest.
    const titled = { ...createTitledBox({ x: 0, y: 0 }, null), id: 't' };
    check(add(titled, 'row', 1).rowLines.join() === '30,75', 'body halves');
    check(add(titled, 'row', 2).rowLines.join() === '30,60,90', 'body thirds');
    const quarters = add(titled, 'row', 3);
    check(quarters.height === 122 && quarters.rowLines.join() === '30,53,76,99', 'body quarters, two pixels taller');
    const stacked = {
        ...box('s', 200, 200),
        rowLines: [30, 60],
        cells: [createCell(0, 0, 'IRenewable'), createCell(1, 0, 'Loan'), createCell(2, 0)],
    };
    check(add(stacked, 'row', 1).rowLines.join() === '30,60,130', 'stacked name rows');

    // A child goes into the new cell under it, then moves with its cell and settles when the cell becomes narrower.
    let diagram: Diagram = {
        nodes: [box('g', 200, 80), { ...createNode('box', { x: 120, y: 20 }, 'g'), id: 'k', width: 60 }],
        lines: [],
    };
    diagram = insertGridLine(diagram, 'g', 'column', 1);
    check(diagram.nodes[1].parentCell?.column === 1 && diagram.nodes[1].x === 120, 'child in the cell under it');
    diagram = insertGridLine(diagram, 'g', 'column', 2);
    const [grid, child] = diagram.nodes;
    check(child.parentCell?.column === 1 && child.x === 77, `child settled into its cell at ${child.x}`);
    check(grid.width === 201 && grid.columnLines.join() === '67,147', `line pushed to ${grid.columnLines}`);
});

tests.set('Handles resize a box at one edge, at both edges with Alt, or in proportion with Shift', async () => {
    let base: Diagram = { nodes: [{ ...createTitledBox({ x: 0, y: 0 }, null), id: 'g' }], lines: [] };
    base = moveGridLine(insertGridLine(base, 'g', 'column', 1), 'g', 'column', 0, 60);
    const child = { ...createNode('box', { x: 110, y: 50 }, 'g'), id: 'k', width: 60 };
    base = growContainers({ ...base, nodes: [...base.nodes, child] }, ['g']);
    const resize = (handle: string, x: number, y: number, symmetric = false, proportional = false): string => {
        const [grid, moved] = resizeBox(base, 'g', handle, { x, y }, { symmetric, proportional }).nodes;
        return `${grid.x},${grid.y} ${grid.width}x${grid.height} [${grid.columnLines}] [${grid.rowLines}] `
            + `${moved.x},${moved.y}`;
    };

    // Without Shift the line between the cells stays where it is, and so does the child.
    check(resize('e', 260, 0) === '0,0 260x120 [60] [30] 110,50', 'one edge moves');
    check(resize('w', -40, 0, true) === '-40,0 280x120 [100] [30] 110,50', 'both edges move with Alt');
    check(resize('w', 150, 0) === '40,0 160x120 [20] [30] 110,50', 'edge column stops at the smallest size');

    // Shift scales the columns and the body rows, and the child moves with its cell.
    check(resize('e', 300, 0, false, true) === '0,0 300x120 [90] [30] 140,50', 'columns scale');
    check(resize('s', 0, 210, false, true) === '0,0 200x210 [60] [30] 110,50', 'title row keeps its height');
    check(resize('se', 300, 180, true, true) === '-100,-60 400x240 [120] [30] 70,-10', 'both modifiers');

    const plain = (columnLines: number[], width: number): Diagram => ({
        nodes: [{
            ...createNode('box', { x: 0, y: 0 }, null), id: 'p', width, columnLines,
            cells: [0, ...columnLines].map((_, column) => createCell(0, column)),
        }],
        lines: [],
    });
    const drag = (diagram: Diagram, x: number, mode: ResizeMode): string => {
        const node = resizeBox(diagram, 'p', 'e', { x, y: 0 }, mode).nodes[0];
        return `${node.x} ${node.width} [${node.columnLines}]`;
    };
    const scaling = { symmetric: false, proportional: true };
    check(drag(plain([67, 134], 201), 100, scaling) === '0 100 [33,67]', 'thirds shrink in proportion');
    check(drag(plain([20, 50], 150), 0, scaling) === '0 60 [20,40]', 'every column at the smallest size');

    // Columns at the smallest size stay there while the wider ones go on shrinking in proportion.
    const table = plain([250, 280, 310, 340], 400);
    check(drag(table, 200, scaling) === '0 200 [113,133,153,173]', 'narrow columns held at the smallest size');
    check(drag(table, 0, scaling) === '0 100 [20,40,60,80]', 'all columns at the smallest size');
    check(drag(table, 600, scaling) === '0 600 [375,420,465,510]', 'growing scales every column');
    check(drag(plain([], 120), 0, { symmetric: true, proportional: false }) === '50 20 []', 'centered smallest box');
});

tests.set('Dragging a handle of one of several selected boxes resizes them all by the same amount', async () => {
    const diagram: Diagram = {
        nodes: [
            { ...box('a', 0, 0), width: 140, height: 20 }, { ...box('b', 5, 30), width: 60, height: 20 },
            box('c', 300, 0),
        ],
        lines: [],
    };
    const plain = { symmetric: false, proportional: false };
    const format = (result: Diagram) => result.nodes
        .map((node) => `${node.id} ${node.x},${node.y} ${node.width}x${node.height}`).join(' / ');
    const drag = (handle: string, x: number, y: number, mode: ResizeMode = plain) => {
        return format(resizeBox(diagram, 'a', handle, { x, y }, mode, ['a', 'b']));
    };
    check(drag('e', 180, 0) === 'a 0,0 180x20 / b 5,30 100x20 / c 300,0 120x40', 'right edges ' + drag('e', 180, 0));
    check(drag('nw', -20, -10) === 'a -20,-10 160x30 / b -15,20 80x30 / c 300,0 120x40', drag('nw', -20, -10));
    const both = { symmetric: true, proportional: false };
    check(drag('e', 150, 0, both) === 'a -10,0 160x20 / b -5,30 80x20 / c 300,0 120x40', drag('e', 150, 0, both));
    // Each box stops at its own smallest size.
    check(drag('e', 80, 0) === 'a 0,0 80x20 / b 5,30 20x20 / c 300,0 120x40', 'smallest ' + drag('e', 80, 0));

    // A box selected with its container changes once, and moves with its cell when the cells scale.
    const outer: DiagramNode = {
        ...box('o', 0, 0), width: 200, height: 100, columnLines: [100], cells: [createCell(0, 0), createCell(0, 1)],
    };
    const inner = { ...box('i', 110, 10), parentId: 'o', parentCell: { row: 0, column: 1 }, width: 60 };
    const nested: Diagram = { nodes: [outer, inner], lines: [] };
    const wider = format(resizeBox(nested, 'o', 'e', { x: 240, y: 0 }, plain, ['o', 'i']));
    check(wider === 'o 0,0 240x100 / i 110,10 100x40', 'container and child ' + wider);
    const scaled = format(resizeBox(nested, 'i', 'e', { x: 210, y: 0 }, { ...plain, proportional: true }, ['o', 'i']));
    check(scaled === 'o 0,0 240x100 / i 130,10 100x40', 'child moves with its cell ' + scaled);

    // Every selected box shows handles, except those that would leave a small box no room to grab.
    const handles = (node: DiagramNode, selection: Selection, zoom: number) => {
        return getResizeHandles(node, selection, { x: 0, y: 0, zoom }).map(([handle]) => handle).join();
    };
    const [a] = diagram.nodes;
    const pair = { nodeIds: ['a', 'b'], lineIds: [] };
    check(handles(a, pair, 2) === 'nw,n,ne,e,se,s,sw,w', 'all handles ' + handles(a, pair, 2));
    check(handles(a, pair, 1) === 'nw,ne,e,se,sw,w', 'middle left free ' + handles(a, pair, 1));
    check(handles(a, pair, 0.5) === '', 'too small to share ' + handles(a, pair, 0.5));
    check(handles(a, { nodeIds: ['a'], lineIds: [] }, 0.5).split(',').length === 8, 'alone, every handle');
    check(handles(a, { nodeIds: ['a'], lineIds: ['l'] }, 2) === '', 'one box and a line');
    check(handles({ ...a, type: 'text' }, pair, 2) === '', 'texts selected with others have none');

    // A text shows them when it is selected alone, as far as they leave it room to grab.
    const alone = { nodeIds: ['a'], lineIds: [] };
    check(handles({ ...a, type: 'text' }, alone, 2).split(',').length === 8, 'text alone, every handle');
    check(handles({ ...a, type: 'text' }, alone, 1) === 'nw,ne,e,se,sw,w', 'low text');
    check(handles({ ...a, type: 'text' }, alone, 0.5) === '', 'text too small');
    check(handles({ ...a, type: 'text' }, { ...alone, lineIds: ['l'] }, 2) === '', 'one text and a line');
});

tests.set('A resized text wraps in its width, and its height holds the lines', async () => {
    const plain = { symmetric: false, proportional: false };
    const cells = [createCell(0, 0, 'Resize this text')].map((cell): GridCell => ({ ...cell, align: 'left' }));
    const natural = measureTextNode(cells[0]);
    const created = { ...createNode('text', { x: 100, y: 100 }, null), id: 't', cells, ...natural };
    const right = 100 + natural.width;
    const toDiagram = (node: DiagramNode): Diagram => ({ nodes: [node], lines: [] });
    const drag = (node: DiagramNode, handle: string, x: number, y: number, mode: ResizeMode = plain) => {
        return resizeBox(toDiagram(node), 't', handle, { x, y }, mode).nodes[0];
    };
    const format = ({ x, y, width, height }: DiagramNode) => `${x},${y} ${width}x${height}`;
    check(natural.height === 28 && natural.width > 100 && natural.width < 140, 'natural size ' + format(created));

    // One edge moves, and the height follows the lines as they wrap and join again.
    const wide = drag(created, 'e', 300, 0);
    check(format(wide) === '100,100 200x28' && wide.fixedSize, 'wider ' + format(wide));
    const narrow = drag(wide, 'e', 180, 0);
    check(format(narrow) === '100,100 80x48', 'two lines ' + format(narrow));
    check(format(drag(narrow, 'e', 300, 0)) === '100,100 200x28', 'one line again');
    check(format(drag(wide, 'w', 220, 0)) === '220,100 80x48', 'left edge');
    check(drag(created, 'e', right, 0).fixedSize === undefined, 'a drag that changes nothing');

    // The height stops at the lines, and the edge across from the dragged one stays.
    check(format(drag(wide, 's', 0, 160)) === '100,100 200x60', 'higher');
    check(format(drag(wide, 's', 0, 100)) === '100,100 200x28', 'bottom edge stops');
    check(format(drag(wide, 'n', 0, 190)) === '100,100 200x28', 'top edge stops');
    check(format(drag(wide, 'ne', 180, 120)) === '100,80 80x48', 'corner ' + format(drag(wide, 'ne', 180, 120)));
    const centered = drag(wide, 'e', 280, 0, { symmetric: true, proportional: false });
    check(format(centered) === '120,100 160x28', 'both edges ' + format(centered));

    // Room that the user left below the lines stays, and so does a text of draw.io that is lower than its line.
    const high = drag(wide, 's', 0, 200);
    check(format(drag(high, 'e', 180, 0)) === '100,100 80x100', 'room for two lines');
    check(format(drag({ ...wide, height: 20 }, 'e', 250, 0)) === '100,100 150x20', 'low text');
    check(format(drag({ ...wide, height: 20 }, 'e', 180, 0)) === '100,100 80x48', 'low text with more lines');

    // The canvas wraps the text into as many lines as the height counts.
    const image = drawDiagram(toDiagram(narrow))!;
    const lines = [...readSvg(image.toSvg()).querySelectorAll('text')].map((text) => text.textContent!.trim());
    check(lines.length === 2 && lines.join(' ') === 'Resize this text', 'drawn lines ' + lines.join('|'));

    // Changes of the text and its styles keep the width, and a container grows with the text.
    const container = { ...box('p', 0, 0), width: 400, height: 160 };
    const child = { ...narrow, parentId: 'p' };
    loadDocument(toDocument({ nodes: [container, child], lines: [] }), null);
    const get = (id: string) => useEditorStore.getState().diagram.nodes.find((node) => node.id === id)!;
    setSelection({ nodeIds: ['t'], lineIds: [] });
    commitNodeText('t', { row: 0, column: 0 }, [piece('Resize this text that now has many more words')]);
    check(get('t').width === 80 && get('t').height > 88, 'longer text ' + format(get('t')));
    check(get('p').height === get('t').y + get('t').height + CONTAINER_MARGIN, 'container ' + format(get('p')));
    commitNodeText('t', { row: 0, column: 0 }, [piece('Short')]);
    check(format(get('t')) === '100,100 80x28', 'shorter text ' + format(get('t')));
    setFontSize(28);
    check(get('t').width === 80 && get('t').height === 48, 'larger font ' + format(get('t')));
    setFontSize(14);
    check(format(get('t')) === '100,100 80x28', 'font size back');

    // The text takes its own size again, and follows its text from then on.
    fitTextSize('t');
    const own = measureTextNode(get('t').cells[0]);
    check(get('t').width === own.width && !get('t').fixedSize, 'fitted ' + format(get('t')));
    commitNodeText('t', { row: 0, column: 0 }, [piece('Resize this text')]);
    check(get('t').width === natural.width && get('t').height === 28, 'follows its text');
    undo();
    undo();
    check(get('t').width === 80 && get('t').fixedSize, 'undo');

    // Files keep the set size, even where it breaks a word.
    const broken = { ...drag(created, 'e', 130, 0), summary: 'memo' };
    const diagram: Diagram = { nodes: [broken, { ...created, id: 'u', y: 400 }], lines: [] };
    const saved = serializeDiagram(diagram);
    check(saved.split('"fixedSize": true').length === 2, 'only the resized text records it');
    const [read, other] = parseDiagram(saved).nodes;
    check(read.fixedSize && format(read) === format(broken) && other.fixedSize === undefined, 'TTD');
    await roundTrip(diagram);
});

tests.set('Dragging a handle of a text resizes it, and its editor wraps in the same width', async () => {
    const container = document.createElement('div');
    container.style.cssText = 'position: fixed; top: 0; left: 0; width: 900px; height: 700px';
    document.body.append(container);
    const root = createRoot(container);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
    const created = createNode('text', { x: 100, y: 100 }, null);
    const cells = [{ ...created.cells[0], text: 'Resize this text' }];
    const natural = measureTextNode(cells[0]);
    loadDocument(toDocument({ nodes: [{ ...created, id: 't', cells, ...natural }], lines: [] }), null);
    setViewport({ x: 0, y: 0, zoom: 1 });
    setSelection({ nodeIds: ['t'], lineIds: [] });
    root.render(createElement('div', null, createElement(Canvas), createElement(PropertyPanel)));
    await settle();
    const get = () => useEditorStore.getState().diagram.nodes[0];
    const send = (type: string, x: number, y: number) => {
        container.querySelector('.canvas')!.dispatchEvent(new PointerEvent(type, {
            bubbles: true, cancelable: true, button: 0, buttons: 1, pointerId: 1, clientX: x, clientY: y,
        }));
    };
    const getFitButton = () => [...container.querySelectorAll<HTMLButtonElement>('.property-panel .button')]
        .find((button) => button.textContent === '글자에 맞추기')!;

    try {
        check(container.querySelectorAll('rect.overlay-handle').length === 8, 'handles');
        check(getFitButton().disabled, 'nothing to fit');
        const right = 100 + natural.width;
        send('pointerdown', right, 114);
        send('pointermove', right - 20, 114);
        send('pointermove', 181, 114);
        send('pointerup', 181, 114);
        await settle();
        check(get().width === 80 && get().height === 48 && get().fixedSize, `${get().width}x${get().height}`);
        check(get().x === 100 && get().y === 100, 'place');

        startEditing('t');
        await settle();
        const { width } = container.querySelector('.text-editor')!.getBoundingClientRect();
        const { height } = container.querySelector('.text-editor-content')!.getBoundingClientRect();
        check(width === 80 && height === 40, `editor ${width} wide, lines ${height} high`);
        check(container.querySelector('rect.overlay-handle') === null, 'no handles around the editor');
        useEditorStore.setState({ editingNodeId: null, editingCell: null });
        await settle();

        // One drag is one step to undo, and the button gives the text its own size back.
        getFitButton().click();
        await settle();
        check(get().width === natural.width && get().height === 28 && getFitButton().disabled, 'fitted');
        undo();
        check(get().width === 80, 'undo the fit');
        undo();
        check(get().width === natural.width && get().fixedSize === undefined, 'undo the drag');
    } finally {
        root.unmount();
        container.remove();
        useEditorStore.setState({ editingNodeId: null, editingCell: null });
    }
});

tests.set('Merged cells join their text and split back into single cells', async () => {
    const single = { ...createNode('box', { x: 0, y: 0 }, null), id: 'g', cells: [createCell(0, 0, 'A')] };
    let diagram: Diagram = { nodes: [single], lines: [] };
    diagram = insertGridLine(insertGridLine(diagram, 'g', 'column', 1), 'g', 'row', 1);
    diagram = updateCells(diagram, ['g'], { text: 'B' }, { row: 0, column: 1, rowEnd: 1, columnEnd: 2 });
    diagram = mergeGridCells(diagram, 'g', { row: 0, column: 0, rowEnd: 1, columnEnd: 2 });
    check(formatCells(diagram.nodes[0]) === '0,0,1,2:A\nB 1,0,1,1: 1,1,1,1:', 'merged top row');
    diagram = splitGridCells(diagram, 'g', { row: 0, column: 0, rowEnd: 1, columnEnd: 2 });
    check(formatCells(diagram.nodes[0]) === '0,0,1,1:A\nB 0,1,1,1: 1,0,1,1: 1,1,1,1:', 'split top row');

    // Merging every cell leaves a box with one cell.
    const merged = mergeGridCells(diagram, 'g', { row: 0, column: 0, rowEnd: 2, columnEnd: 2 }).nodes[0];
    check(merged.cells.length === 1 && !merged.columnLines.length && !merged.rowLines.length, 'no grid left');
});

tests.set('Selected cells take styles, fills, deletion and merging', async () => {
    const single = { ...createNode('box', { x: 0, y: 0 }, null), id: 'g', cells: [createCell(0, 0, 'A')] };
    let diagram: Diagram = { nodes: [single], lines: [] };
    diagram = insertGridLine(insertGridLine(diagram, 'g', 'column', 1), 'g', 'row', 1);
    diagram = updateCells(diagram, ['g'], { text: 'x' }, { row: 1, column: 0, rowEnd: 2, columnEnd: 2 });
    loadDocument(toDocument(diagram), null);
    selectCells('g', { row: 1, column: 0 }, { row: 1, column: 1 });
    toggleStyle('bold');
    const range = { row: 1, column: 0, rowEnd: 2, columnEnd: 2 };
    setNodeFill(['g'], '#dae8fc', range);
    const styled = useEditorStore.getState().diagram.nodes[0];
    check(styled.cells.map((cell) => Number(cell.bold)).join('') === '0011', 'bold bottom row');
    check(styled.cells.map((cell) => cell.fill === '#dae8fc' ? 1 : 0).join('') === '0011', 'filled bottom row');
    // Cells short of a whole row or column lose only their text.
    selectCells('g', { row: 1, column: 0 });
    deleteSelection();
    selectCells('g', { row: 1, column: 1 });
    deleteSelection();
    const cleared = useEditorStore.getState().diagram.nodes;
    check(cleared.length === 1 && cleared[0].cells.every((cell) => cell.row === 0 || cell.text === ''), 'cleared');
    selectCells('g', { row: 1, column: 0 }, { row: 1, column: 1 });
    mergeSelectedCells();
    const state = useEditorStore.getState();
    check(formatCells(state.diagram.nodes[0]) === '0,0,1,1:A 0,1,1,1: 1,0,1,2:', 'merged bottom row');
    check(state.selection.cells?.anchor.row === 1 && state.selection.cells.anchor.column === 0, 'merged selected');
    undo();
    check(useEditorStore.getState().diagram.nodes[0].cells.length === 4, 'undo merge');
});

tests.set('Grids survive TTD saves and draw.io round trips', async () => {
    let diagram: Diagram = {
        nodes: [
            { ...createNode('box', { x: 0, y: 0 }, null), id: 'g', summary: '표', detail: '칸', width: 360, height: 120 },
            { ...createTitledBox({ x: 400, y: 0 }, null), id: 's' },
        ],
        lines: [],
    };
    diagram = insertGridLine(insertGridLine(diagram, 'g', 'column', 1), 'g', 'column', 2);
    diagram = insertGridLine(insertGridLine(diagram, 'g', 'row', 1), 'g', 'row', 2);
    diagram = mergeGridCells(diagram, 'g', { row: 1, column: 0, rowEnd: 3, columnEnd: 2 });
    diagram = updateCells(diagram, ['g'], { text: '이름', bold: true, fill: '#fff2cc' },
        { row: 0, column: 0, rowEnd: 1, columnEnd: 3 });
    diagram = insertGridLine(insertGridLine(diagram, 's', 'column', 1), 's', 'column', 2);
    const child = { ...createNode('box', { x: 250, y: 50 }, 'g'), id: 'c', width: 100 };
    diagram = growContainers({ ...diagram, nodes: [...diagram.nodes, child] }, ['g']);
    diagram = { ...diagram, lines: [link('l', 'c', 'right', 's', 'left')] };

    const text = serializeDiagram(diagram);
    check(text.includes('"columns": [120, 120, 120]') && text.includes('"rowSpan": 2'), 'grid sizes and spans');
    check(text.includes('"columns": [67, 67, 67]'), 'titled box divided into equal columns');
    check(text.includes('"cell": [1, 2]') && text.includes('"text": "이름"'), 'child cell and cell text');
    check(serializeDiagram(parseDiagram(text)) === text, 'TTD round trip');

    const model = await roundTrip(diagram);
    check(model.querySelectorAll('[ttdCell]').length === 6, 'one rectangle per grid cell');
    check(model.querySelectorAll('[ttdDivider]').length === 2, 'swimlane dividers');
    check(model.querySelector('[id="s"] mxCell')?.getAttribute('style')?.startsWith('swimlane;') === true, 'swimlane');
});

/** A draw.io page with the given cells under one layer. */
function page(cells: string): string {
    return `<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>${cells}</root></mxGraphModel>`;
}

/** A draw.io shape. `attributes` adds attributes such as `value` and `parent`, which is the layer by default. */
function vertex(id: string, style: string, x: number, y: number, width: number, height: number, attributes = '') {
    const parent = attributes.includes('parent="') ? '' : ' parent="1"';
    return `<mxCell id="${id}" ${attributes}${parent} style="${style}" vertex="1">`
        + `<mxGeometry x="${x}" y="${y}" width="${width}" height="${height}" as="geometry"/></mxCell>`;
}

tests.set('draw.io marker sizes keep their drawn length both ways', async () => {
    const edge = (id: string, style: string) => `<mxCell id="${id}" edge="1" parent="1" style="${style}">`
        + `<mxGeometry relative="1" as="geometry"><mxPoint x="0" y="${id.length * 40}" as="sourcePoint"/>`
        + `<mxPoint x="200" y="${id.length * 40}" as="targetPoint"/></mxGeometry></mxCell>`;
    const xml = page(edge('a', 'endArrow=open;endSize=12;') + edge('bb', 'endArrow=open;')
        + edge('ccc', 'startArrow=diamond;startSize=9;endArrow=none;'));
    const { diagram } = importDrawio(await read(xml), IMPORT);
    const sizes = diagram.lines.map((line) => line.markerSize).join();
    check(sizes === '65,35,50', `size 12 is 65%, the default 6 is 35%, and 9 is 50%: ${sizes}`);

    const line = {
        ...createLine({ nodeId: null, x: 0, y: 0 }, { nodeId: null, x: 200, y: 0 }, 'arrow'),
        markerSize: 50,
    };
    const model = await read(exportDrawio([{ name: 'Page', diagram: { nodes: [], lines: [line] } }]));
    const style = model.querySelector('mxCell[edge="1"]')?.getAttribute('style') ?? '';
    check(style.includes('endSize=9;') && style.includes('startSize=9;'), `50% exports as draw.io size 9: ${style}`);
});

tests.set('New arrows take the default arrow style, and plain lines the default plain line style', async () => {
    const get = useEditorStore.getState;
    const free = (x: number) => ({ nodeId: null, x, y: 0 });

    try {
        setDefaultLineStyle(DEFAULT_LINE_STYLE);
        setDefaultLineStyle(DEFAULT_PLAIN_LINE_STYLE);
        const arrow = createNewLine(free(0), free(100), 'arrow');
        check(arrow.endMarker === 'arrow' && arrow.markerSize === 100 && !arrow.dashed, 'starts as a plain arrow');

        const style = {
            startMarker: 'hollow-diamond', endMarker: 'triangle', markerSize: 50, dashed: true, double: true,
            color: '#dc2626',
            straight: true,
        } as const;
        setDefaultLineStyle({ ...style, extra: 1 } as typeof style);
        check(JSON.stringify(get().lineStyle) === JSON.stringify(style), 'only the style is kept');
        check(JSON.stringify(loadPreferences().lineStyle) === JSON.stringify(style), 'kept for the next start');
        const styled = createNewLine(free(0), free(100), 'arrow');
        check(styled.startMarker === 'hollow-diamond' && styled.endMarker === 'triangle', 'arrow markers');
        check(styled.markerSize === 50 && styled.dashed && styled.color === '#dc2626', 'arrow size, dash and color');
        check(styled.straight && styled.double, 'straight and double arrow');
        const plain = createNewLine(free(0), free(100), 'line');
        check(plain.startMarker === 'none' && plain.endMarker === 'none', 'plain line has no markers');
        check(plain.markerSize === 100 && !plain.dashed && plain.color === '#111111', 'arrow style leaves plain lines');
        check(!plain.straight, 'plain line still bends');

        const plainStyle = {
            startMarker: 'none', endMarker: 'none', markerSize: 150, dashed: true, double: false,
            color: '#2563eb', straight: false,
        } as const;
        setDefaultLineStyle(plainStyle);
        check(JSON.stringify(get().lineStyle) === JSON.stringify(style), 'a line without markers is no arrow style');
        check(JSON.stringify(get().plainLineStyle) === JSON.stringify(plainStyle), 'it is the plain line style');
        check(JSON.stringify(loadPreferences().plainLineStyle) === JSON.stringify(plainStyle), 'plain style kept');
        const dashed = createNewLine(free(0), free(100), 'line');
        check(dashed.startMarker === 'none' && dashed.endMarker === 'none', 'plain line still has no markers');
        check(dashed.markerSize === 150 && dashed.dashed && dashed.color === '#2563eb', 'plain size, dash and color');
        check(createNewLine(free(0), free(100), 'arrow').endMarker === 'triangle', 'arrows keep their style');

        loadDocument(createDocument(), null);
        useEditorStore.setState({ canvasSize: { width: 800, height: 600 } });
        insertPaletteItem('line', { x: 100, y: 100 });
        const inserted = get().diagram.lines[0];
        check(inserted?.dashed === true && inserted.color === '#2563eb', 'shape panel line takes the plain style');

        // Preferences saved before plain lines had a style of their own give them the marker size of the arrow style.
        const saved = JSON.parse(localStorage.getItem('twin-turbo-diagrams.preferences')!) as Record<string, unknown>;
        delete saved.plainLineStyle;
        localStorage.setItem('twin-turbo-diagrams.preferences', JSON.stringify(saved));
        const upgraded = loadPreferences().plainLineStyle;
        check(upgraded.markerSize === 50 && !upgraded.dashed && upgraded.endMarker === 'none', 'old preferences');

        const grid = get().isGridVisible;
        toggleGrid();
        check(get().isGridVisible === !grid && loadPreferences().isGridVisible === !grid, 'grid hidden and kept');
        toggleGrid();
        check(get().isGridVisible === grid, 'grid shown again');
    } finally {
        setDefaultLineStyle(DEFAULT_LINE_STYLE);
        setDefaultLineStyle(DEFAULT_PLAIN_LINE_STYLE);
    }
});

tests.set('Line styles copy and paste, and boxes selected with lines leave the plain lines alone', async () => {
    const get = useEditorStore.getState;
    const line = (id: string, x: number, endMarker: LineMarker, style: Partial<DiagramLine> = {}): DiagramLine => {
        return { ...createLine({ nodeId: null, x, y: 200 }, { nodeId: null, x, y: 300 }, endMarker), id, ...style };
    };
    const styleOf = (id: string) => {
        const { startMarker, endMarker, markerSize, dashed } = get().diagram.lines.find((item) => item.id === id)!;
        return `${startMarker}>${endMarker} ${markerSize}${dashed ? ' dashed' : ''}`;
    };
    const stylesOf = (...ids: string[]) => ids.map(styleOf).join(', ');
    loadDocument(toDocument({
        nodes: [box('a', 0, 0)],
        lines: [
            line('styled', 0, 'triangle', { startMarker: 'hollow-diamond', markerSize: 75, dashed: true }),
            line('plain-arrow', 100, 'arrow'),
            line('boundary', 200, 'none'),
            line('other', 300, 'circle', { markerSize: 150 }),
        ],
    }), null);
    useEditorStore.setState({ copiedLineStyle: null });
    const container = document.createElement('div');
    container.style.cssText = 'display: flex; width: 1200px; height: 800px';
    document.body.append(container);
    const root = createRoot(container);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
    const PanelWithKeys = () => {
        useShortcuts();
        return createElement(PropertyPanel);
    };
    root.render(createElement(PanelWithKeys));
    await settle();

    const press = (code: string) => {
        const init = { code, key: code.slice(3), ctrlKey: true, shiftKey: true, bubbles: true };
        document.body.dispatchEvent(new KeyboardEvent('keydown', init));
    };
    const button = (text: string) => [...container.querySelectorAll<HTMLButtonElement>('button')]
        .find((candidate) => candidate.textContent === text)!;
    const sizeFields = () => [...container.querySelectorAll<HTMLInputElement>('.number-combo input')];
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    const write = (input: HTMLInputElement, text: string) => {
        input.focus();
        setValue.call(input, text);
        input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const type = async (input: HTMLInputElement, text: string, key = 'Enter') => {
        write(input, text);
        input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
        await settle();
    };

    try {
        // A line gives its style, and another line takes it in one undo step.
        setSelection({ nodeIds: [], lineIds: ['styled'] });
        await settle();
        check(button('스타일 붙여넣기').disabled && !button('스타일 복사').disabled, 'nothing to paste yet');
        button('스타일 복사').click();
        await settle();
        const copied = '복사한 스타일: 시작 빈 마름모 · 끝 채운 삼각형 · 75% · 점선';
        check(container.textContent!.includes(copied), 'copied style shown');
        setSelection({ nodeIds: [], lineIds: ['plain-arrow'] });
        await settle();
        const steps = get().past.length;
        button('스타일 붙여넣기').click();
        check(styleOf('plain-arrow') === 'hollow-diamond>triangle 75 dashed', 'pasted ' + styleOf('plain-arrow'));
        pasteLineStyle();
        check(get().past.length === steps + 1, 'one step, and none for a style the line has');
        undo();
        check(styleOf('plain-arrow') === 'none>arrow 100', 'undone');

        // Ctrl+Shift+C and Ctrl+Shift+V copy and paste the style. Lines of different styles give none.
        setSelection({ nodeIds: [], lineIds: ['other'] });
        press('KeyC');
        setSelection({ nodeIds: [], lineIds: ['plain-arrow'] });
        press('KeyV');
        check(styleOf('plain-arrow') === 'none>circle 150', 'pasted by keys ' + styleOf('plain-arrow'));
        check(get().diagram.lines.length === 4 && get().diagram.nodes.length === 1, 'no shapes pasted');
        setSelection({ nodeIds: [], lineIds: ['styled', 'other'] });
        await settle();
        check(button('스타일 복사').disabled, 'different styles give no style');
        undo();

        // The size takes a typed whole percent, the nearest end of its range, or keeps its value for other text.
        setSelection({ nodeIds: [], lineIds: ['plain-arrow'] });
        await settle();
        const [field] = sizeFields();
        // A function, so that one check of the text does not narrow its type for the next.
        const fieldText = () => field.value;
        check(sizeFields().length === 1 && fieldText() === '100', 'one size field ' + fieldText());
        await type(field, '88');
        check(styleOf('plain-arrow') === 'none>arrow 88' && document.activeElement !== field, 'typed ' + fieldText());
        const typed: string[] = [];

        for (const text of ['9999', '4', '12.6%', '큰 값'])
            typed.push(await type(field, text).then(fieldText));

        check(typed.join() === '500,10,13,13', 'clamped and rounded ' + typed.join());
        await type(field, '60', 'Escape');
        check(styleOf('plain-arrow') === 'none>arrow 13' && fieldText() === '13', 'Escape keeps the size');

        // A size typed before another selection goes to the line that it was typed for.
        write(field, '40');
        setSelection({ nodeIds: [], lineIds: ['other'] });
        await settle();
        // The hidden test window gets no focus events, so the field hears the blur that clicking the canvas makes.
        field.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
        await settle();
        check(stylesOf('plain-arrow', 'other') === 'none>arrow 40, none>circle 150', 'typed line ' + fieldText());
        check(fieldText() === '150', 'shows the selected line ' + fieldText());
        setSelection({ nodeIds: [], lineIds: ['plain-arrow'] });
        await settle();
        write(sizeFields()[0], '45');
        setSelection({ nodeIds: [], lineIds: [] });
        await settle();
        check(styleOf('plain-arrow') === 'none>arrow 45', 'applied when the field goes away');

        // The list holds the listed sizes and the size of the line.
        setSelection({ nodeIds: [], lineIds: ['plain-arrow'] });
        await settle();
        (container.querySelector('[aria-label="양 끝 모양 크기 목록"]') as HTMLButtonElement).click();
        await settle();
        const options = [...container.querySelectorAll<HTMLButtonElement>('[role="option"]')];
        const listed = options.map((option) => option.textContent).join();
        check(listed === '45%,50%,75%,100%,125%,150%,200%,300%', 'listed ' + listed);
        options.find((option) => option.textContent === '200%')!.click();
        await settle();
        check(styleOf('plain-arrow') === 'none>arrow 200', 'picked from the list');
        check(container.querySelector('[role="listbox"]') === null, 'list closed');

        // The relationship markers are folded, apart from the chosen one.
        const picker = (index: number) => container.querySelectorAll('.marker-picker')[index];
        const markerCount = (index: number) => picker(index).querySelectorAll('.marker-option').length;
        const toggle = (index: number) => picker(index).querySelector<HTMLButtonElement>('.section-toggle')!;
        const basicCount = LINE_MARKERS.length - RELATIONSHIP_MARKERS.length;
        check(markerCount(0) === basicCount && markerCount(1) === basicCount, 'folded ' + markerCount(1));
        toggle(1).click();
        await settle();
        check(markerCount(0) === basicCount && markerCount(1) === LINE_MARKERS.length, 'open ' + markerCount(1));
        picker(1).querySelector<HTMLButtonElement>('[aria-label="여럿 (까마귀발)"]')!.click();
        toggle(1).click();
        await settle();
        check(styleOf('plain-arrow') === 'none>many 200' && markerCount(1) === basicCount + 1, 'the chosen one shows');

        // The two ends swap their markers, and swap them back.
        const swap = () => button('시작/끝 모양 바꾸기');
        swap().click();
        await settle();
        check(styleOf('plain-arrow') === 'many>none 200', 'swapped ' + styleOf('plain-arrow'));
        swap().click();
        updateLineProperties(['plain-arrow'], { endMarker: 'arrow' });
        await settle();
        check(styleOf('plain-arrow') === 'none>arrow 200', 'swapped back ' + styleOf('plain-arrow'));

        // With a box, the arrow settings and the pasted style change only the arrows.
        selectAll();
        await settle();
        const identity = container.querySelector('.arrow-identity')?.textContent;
        check(identity === '화살표 3개', 'arrow section ' + identity);
        const targets = getStyleTargetLines(get().diagram, get().selection).map((item) => item.id).join();
        check(targets === 'styled,plain-arrow,other', 'arrows only ' + targets);
        const [arrowSize] = sizeFields();
        check(arrowSize.value === '' && arrowSize.placeholder === '여러 값', 'sizes differ');
        await type(arrowSize, '60');
        const endPicker = container.querySelectorAll('.marker-picker')[1];
        (endPicker.querySelector('[aria-label="채운 원"]') as HTMLButtonElement).click();
        await settle();
        const [dashed] = container.querySelectorAll<HTMLInputElement>('.checkbox-row input');
        dashed.click();
        await settle();
        const arrows = stylesOf('styled', 'plain-arrow', 'other');
        check(arrows === 'hollow-diamond>circle 60 dashed, none>circle 60 dashed, none>circle 60 dashed', arrows);
        check(styleOf('boundary') === 'none>none 100', 'plain line kept ' + styleOf('boundary'));
        press('KeyV');
        check(stylesOf('styled', 'plain-arrow', 'other') === Array(3).fill('none>circle 150').join(', '), 'pasted');
        check(styleOf('boundary') === 'none>none 100', 'plain line kept by paste');

        // Selected alone, a plain line takes the pasted style.
        setSelection({ nodeIds: [], lineIds: ['boundary'] });
        press('KeyV');
        check(styleOf('boundary') === 'none>circle 150', 'plain line pasted alone');
    } finally {
        root.unmount();
        container.remove();
        useEditorStore.setState({ copiedLineStyle: null });
    }
});

tests.set('Lines keep their colors through saves, draw.io, images and style copies', async () => {
    const red = { ...link('red', 'a', undefined, 'b', undefined), endMarker: 'triangle' as const, color: '#dc2626' };
    const plain = link('plain', 'b', undefined, 'a', undefined);
    const diagram: Diagram = { nodes: [box('a', 0, 0), box('b', 0, 200)], lines: [red, plain] };
    const text = serializeDiagram(diagram);
    check(text.includes('"color": "#dc2626"') && text.split('"color"').length === 2, 'only a changed color is saved');
    const read = parseDiagram(text);
    check(read.lines[0].color === '#dc2626' && read.lines[1].color === '#111111', 'colors read back');
    const odd = parseDiagram(text.replace('"#dc2626"', '"red"'));
    check(odd.lines[0].color === '#111111', 'a color that is not #rrggbb takes the default');

    const model = await roundTrip(diagram);
    const edge = (id: string) => model.querySelector(`[id="${id}"]`)!;
    const style = edge('red').getAttribute('style')!;
    check(style.includes('strokeColor=#dc2626;'), style);
    // draw.io's own colors: a named color, and its default stroke.
    edge('red').setAttribute('style', style.replace('#dc2626', 'red'));
    edge('plain').setAttribute('style', edge('plain').getAttribute('style')!.replace('#111111', 'default'));
    const imported = importDrawio(model, IMPORT).diagram;
    check(imported.lines.find((line) => line.id === 'red')?.color === '#ff0000', 'named draw.io color');
    check(imported.lines.find((line) => line.id === 'plain')?.color === '#111111', 'draw.io default color');

    const svg = drawDiagram(diagram)!.toSvg();
    check(svg.includes('stroke="#dc2626"') && svg.includes('fill="#dc2626"'), 'image draws the line and its marker');

    loadDocument(toDocument(diagram), null);
    setSelection({ nodeIds: [], lineIds: ['red'] });
    copyLineStyle();
    setSelection({ nodeIds: [], lineIds: ['plain'] });
    pasteLineStyle();
    check(useEditorStore.getState().diagram.lines[1].color === '#dc2626', 'style paste carries the color');
});

tests.set('Pasting puts the top left of the copies at the pointer, inside the box there', async () => {
    const get = useEditorStore.getState;
    const desktopApi = window.desktopApi;
    window.desktopApi = { writeClipboardText: () => {} } as Partial<DesktopApi> as Window['desktopApi'];

    try {
        const container = { ...box('c', 0, 0), width: 400, height: 300 };
        loadDocument(toDocument({ nodes: [container, box('a', 1000, 1000)], lines: [] }), null);
        useEditorStore.setState({ canvasSize: { width: 800, height: 600 } });
        setViewport({ x: 200, y: 150, zoom: 1 });
        setSelection({ nodeIds: ['a'], lineIds: [] });
        copySelection();
        const pasted = () => get().diagram.nodes.find((node) => node.id === get().selection.nodeIds[0])!;
        // The pointer is in canvas element coordinates, 200 and 150 right of and below the diagram's origin.
        const pasteAt = (x: number, y: number) => {
            setCanvasPointer({ x: x + 200, y: y + 150 });
            pasteClipboard();
            return pasted();
        };

        let node = pasteAt(101, 48);
        check(node.x === 100 && node.y === 50 && node.parentId === 'c', `in the box ${node.x} ${node.y}`);
        node = pasteAt(101, 48);
        // The copy overlaps the one before, and still goes into the box under the pointer.
        check(node.x === 120 && node.y === 70 && node.parentId === 'c', `stepped aside into ${node.parentId}`);
        node = pasteAt(2, 3);
        check(node.x === 10 && node.y === 10 && node.parentId === 'c', `within the margin ${node.x} ${node.y}`);
        node = pasteAt(350, 250);
        const grown = get().diagram.nodes.find((item) => item.id === 'c')!;
        check(node.x === 350 && grown.width === 480 && grown.height === 300, `the box grows ${grown.width}`);
        node = pasteAt(600, 500);
        check(node.x === 600 && node.y === 500 && node.parentId === null, `on the page ${node.x} ${node.y}`);

        // Off the canvas, the copies go to the middle of the view.
        setCanvasPointer(null);
        setViewport({ x: -600, y: -450, zoom: 1 });
        pasteClipboard();
        node = pasted();
        check(node.x === 940 && node.y === 730 && node.parentId === null, `in the middle ${node.x} ${node.y}`);
    } finally {
        setCanvasPointer(null);
        window.desktopApi = desktopApi;
    }
});

tests.set('The box search goes through the matching boxes of every page', async () => {
    const get = useEditorStore.getState;
    const named = (id: string, x: number, y: number, text: string): DiagramNode => {
        return { ...box(id, x, y), cells: [createCell(0, 0, text)] };
    };
    const pages = [
        { id: 'p1', name: '1', diagram: {
            nodes: [
                named('low', 0, 200, 'Pointer'), named('high', 0, 0, 'POINTER\nUnity<P>'), named('o', 0, 100, 'Ray'),
            ],
            lines: [],
        } },
        { id: 'p2', name: '2', diagram: {
            nodes: [named('far', 500, 500, 'a pointer unity'), named('3387d92449', 0, 0, 'Hits')], lines: [],
        } },
    ];
    const find = (query: string) => searchBoxes(pages, query).map((result) => result.nodeId).join();
    check(find('pointer') === 'high,low,far', 'top to bottom, page by page ' + find('pointer'));
    check(find(' pointer  unity ') === 'high,far', 'case, line breaks and spaces ' + find('pointer unity'));
    check(find('3387D') === '3387d92449' && find('d924') === '', 'start of an id');
    check(find('  ') === '', 'empty query');

    loadDocument({ ...EMPTY_MEMO, pages }, null);
    useEditorStore.setState({ canvasSize: { width: 800, height: 600 } });
    const shown = () => {
        const { pageId, selection, boxSearch } = get();
        return `${pageId} ${selection.nodeIds.join()} ${boxSearch.index}`;
    };
    openBoxSearch();
    setBoxSearchQuery('pointer');
    check(shown() === 'p1 high 0', 'first result ' + shown());
    const { viewport, diagram } = get();
    const center = getCenter(diagram.nodes.find((node) => node.id === 'high')!);
    const at = { x: center.x * viewport.zoom + viewport.x, y: center.y * viewport.zoom + viewport.y };
    check(at.x === 400 && at.y === 300, `in the middle of the view ${at.x} ${at.y}`);
    stepBoxSearch(1);
    check(shown() === 'p1 low 1', 'next ' + shown());
    stepBoxSearch(1);
    check(shown() === 'p2 far 2', 'next page ' + shown());
    stepBoxSearch(1);
    check(shown() === 'p1 high 0', 'around the end ' + shown());
    stepBoxSearch(-1);
    check(shown() === 'p2 far 2', 'around the start ' + shown());
    setBoxSearchQuery('pointer u');
    check(shown() === 'p2 far 1', 'from the page shown ' + shown());

    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
    const press = (key: string, shiftKey = false) => {
        input().dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true }));
    };
    const input = () => container.querySelector('.box-search-input') as HTMLInputElement;
    const count = () => container.querySelector('.box-search-count')?.textContent;

    try {
        openBoxSearch();
        root.render(createElement(BoxSearch));
        await settle();
        const isSelected = input().selectionStart === 0 && input().selectionEnd === 9;
        check(document.activeElement === input() && input().value === 'pointer u' && isSelected, 'keeps the query');
        check(count() === '2/2', 'count ' + count());
        press('Enter');
        await settle();
        check(shown() === 'p1 high 0' && count() === '1/2', 'Enter goes on ' + shown());
        press('Enter', true);
        await settle();
        check(shown() === 'p2 far 1' && count() === '2/2', 'Shift+Enter goes back ' + shown());

        const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
        setValue.call(input(), '없는 상자');
        input().dispatchEvent(new Event('input', { bubbles: true }));
        await settle();
        const buttons = [...container.querySelectorAll('button')];
        check(count() === '결과 없음' && buttons[0].disabled && buttons[1].disabled, 'nothing found ' + count());
        check(shown() === 'p2 far -1', 'stays where it was ' + shown());
        press('Escape');
        check(!get().boxSearch.isOpen && get().selection.nodeIds.join() === 'far', 'Esc closes it');
    } finally {
        root.unmount();
        container.remove();
        closeBoxSearch();
    }
});

tests.set('Delete removes whole selected rows or columns and clears the text of other cells', async () => {
    const get = useEditorStore.getState;
    const table = grid('g', 0, 0, 3, 2);
    table.cells = table.cells.map((cell) => ({ ...cell, text: `${cell.row}${cell.column}` }));
    loadDocument(toDocument({ nodes: [table], lines: [] }), null);
    const node = () => get().diagram.nodes[0];

    selectCells('g', { row: 1, column: 0 }, { row: 1, column: 1 });
    deleteSelection();
    check(formatCells(node()) === '0,0,1,1:00 0,1,1,1:01 1,0,1,1:20 1,1,1,1:21', 'row removed ' + formatCells(node()));
    check(node().height === 40 && get().selection.cells === undefined, 'box shrank and stays selected');

    selectCells('g', { row: 0, column: 1 }, { row: 1, column: 1 });
    deleteSelection();
    check(formatCells(node()) === '0,0,1,1:00 1,0,1,1:20', 'column removed ' + formatCells(node()));

    // A block that fills the box would leave no cells, so it only loses its text.
    selectCells('g', { row: 0, column: 0 }, { row: 1, column: 0 });
    deleteSelection();
    check(formatCells(node()) === '0,0,1,1: 1,0,1,1:', 'text cleared ' + formatCells(node()));

    // The boxes in a removed row go with it, with what they hold and the lines attached to them.
    const titled = { ...createTitledBox({ x: 0, y: 300 }, null), id: 't' };
    const inner = { ...createNode('box', { x: 10, y: 340 }, 't'), id: 'k', parentCell: { row: 1, column: 0 } };
    const nested = { ...createNode('text', { x: 20, y: 350 }, 'k'), id: 'n' };
    const lines = [
        link('to-inner', 'o', undefined, 'k', undefined),
        link('to-nested', 'n', undefined, 'o', undefined),
        attach(link('to-box', 'o', undefined, 't', undefined), { row: 0, column: 0 }, { row: 1, column: 0 }),
    ];
    loadDocument(toDocument({ nodes: [titled, inner, nested, box('o', 400, 300)], lines }), null);
    selectCells('t', { row: 1, column: 0 });
    deleteSelection();
    const { nodes, lines: kept } = get().diagram;
    check(nodes.map((item) => item.id).join() === 't,o', 'boxes removed ' + nodes.map((item) => item.id));
    check(kept.length === 1 && kept[0].id === 'to-box', 'lines removed ' + kept.map((line) => line.id));
    check(kept[0].end.nodeId === 't' && kept[0].end.cell?.row === 0, 'a line on the box moves to the row left');
    undo();
    check(get().diagram.nodes.length === 4 && get().diagram.lines.length === 3, 'undo brings them back');
});

tests.set('Dividers push the rows or columns beyond them once the cells between are at their smallest', async () => {
    const titled = { ...createTitledBox({ x: 0, y: 100 }, null), id: 't' };
    const child = { ...createNode('box', { x: 10, y: 140 }, 't'), id: 'k', parentCell: { row: 1, column: 0 } };
    let diagram: Diagram = { nodes: [titled, child], lines: [] };
    const node = (id: string) => diagram.nodes.find((item) => item.id === id)!;
    check(titled.rowLines.join() === '30' && titled.height === 120, 'title row ' + titled.rowLines);

    // The title row shrinks to its smallest size, then goes up whole, and the box grows upward.
    diagram = moveGridLine(diagram, 't', 'row', 0, 60);
    check(node('t').y === 40 && node('t').height === 180 && node('t').rowLines.join() === '20', 'pushed up');
    check(node('k').y === 140, 'the body child stays');

    // Down and to the left, past cells at their smallest size.
    diagram = { nodes: [grid('g', 0, 0, 3, 3)], lines: [] };
    diagram = moveGridLine(diagram, 'g', 'row', 1, 70);
    check(node('g').y === 0 && node('g').height === 90 && node('g').rowLines.join() === '20,70', 'pushed down');
    diagram = moveGridLine(diagram, 'g', 'column', 0, -30);
    const { x, width, columnLines } = node('g');
    check(x === -50 && width === 170 && columnLines.join() === '20,130', `pushed left ${x} ${width} ${columnLines}`);

    // A box inside another pushes its container's edge out as well.
    const outer = { ...box('o', 0, 0), width: 200, height: 200 };
    const inner = { ...grid('i', 20, 20, 2, 1), parentId: 'o' };
    diagram = moveGridLine({ nodes: [outer, inner], lines: [] }, 'i', 'row', 0, 0);
    check(node('i').y === -20 && node('o').y === -30, `container grew ${node('i').y} ${node('o').y}`);
});

tests.set('Two boxes that share a whole side merge into one box, keeping one memo', async () => {
    const get = useEditorStore.getState;
    const top = { ...box('a', 0, 0), summary: '위 메모', link: '' };
    top.cells = [{ ...top.cells[0], text: 'A' }];
    const bottom: DiagramNode = {
        ...box('b', 0, 40), height: 80, columnLines: [40], summary: '아래 메모', link: 'https://example.org',
        cells: [createCell(0, 0, 'B1'), createCell(0, 1, 'B2')],
    };
    const child = { ...createNode('box', { x: 50, y: 50 }, 'b'), id: 'k', width: 40, height: 20 };
    child.parentCell = { row: 0, column: 1 };
    const pointer = { ...box('p', 300, 0), link: '#b' };
    const lines = [
        { ...link('in', 'p', 'left', 'b', undefined), end: { nodeId: 'b', x: 0, y: 0, cell: { row: 0, column: 1 } } },
        link('between', 'a', undefined, 'b', undefined),
    ];
    const diagram: Diagram = { nodes: [top, bottom, child, pointer], lines };

    const merge = getBoxMerge(diagram, 'b', 'a');
    check(merge?.axis === 'row' && merge.first.id === 'a' && merge.second.id === 'b', 'one above the other');
    const merged = mergeBoxes(diagram, 'a', 'b');
    const node = (id: string) => merged.nodes.find((item) => item.id === id);
    const box_ = node('a')!;
    check(node('b') === undefined && box_.height === 120 && box_.rowLines.join() === '40', 'stacked rows');
    check(formatCells(box_) === '0,0,1,2:A 1,0,1,1:B1 1,1,1,1:B2', 'cells ' + formatCells(box_));
    check(box_.summary === '위 메모' && box_.link === 'https://example.org', 'kept memo, and the other link');
    check(node('k')?.parentId === 'a' && node('k')?.parentCell?.row === 1, 'child moved to the merged box');
    check(node('p')?.link === '#a', 'links follow');
    check(merged.lines.length === 1 && merged.lines[0].end.nodeId === 'a', 'line follows, line between removed');
    check(merged.lines[0].end.cell?.row === 1 && merged.lines[0].end.cell.column === 1, 'line keeps its cell');

    // Side by side, the rows of both boxes divide the shared side.
    const left = { ...box('l', 0, 0), width: 60, height: 40 };
    const right: DiagramNode = {
        ...box('r', 60, 0), width: 60, height: 40, rowLines: [20],
        cells: [createCell(0, 0, 'R1'), createCell(1, 0, 'R2')],
    };
    left.cells = [{ ...left.cells[0], text: 'L' }];
    const sideways = mergeBoxes({ nodes: [left, right], lines: [] }, 'r', 'l').nodes[0];
    check(sideways.id === 'r' && sideways.width === 120 && sideways.columnLines.join() === '60', 'side by side');
    check(formatCells(sideways) === '0,0,2,1:L 0,1,1,1:R1 1,1,1,1:R2', 'columns ' + formatCells(sideways));

    const apart = { nodes: [box('l', 0, 0), box('r', 0, 50)], lines: [] };
    const narrow = { nodes: [box('l', 0, 0), { ...box('r', 0, 40), width: 100 }], lines: [] };
    check(getBoxMerge(apart, 'l', 'r') === null && getBoxMerge(narrow, 'l', 'r') === null, 'gaps and sizes');

    // Boxes selected one after another keep the memo of the first.
    loadDocument(toDocument(diagram), null);
    setSelection({ nodeIds: ['b'], lineIds: [] });
    setSelection({ nodeIds: ['b', 'a'], lineIds: [] });
    mergeSelectedBoxes();
    check(get().diagram.nodes[0].id === 'b' && get().diagram.nodes[0].summary === '아래 메모', 'first selected');
    check(get().boxMergeChoice === null && get().selection.nodeIds.join() === 'b', 'merged at once');

    // Boxes selected together, both with memos, wait for the choice.
    loadDocument(toDocument(diagram), null);
    setSelection({ nodeIds: ['b', 'a'], lineIds: [] });
    mergeSelectedBoxes();
    const choice = get().boxMergeChoice;
    check(choice?.firstId === 'a' && choice.secondId === 'b' && get().diagram.nodes.length === 4, 'asks');

    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    root.render(createElement(MergeMemoDialog, choice));
    await new Promise((resolve) => setTimeout(resolve, 30));

    try {
        const options = [...container.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
        const names = [...container.querySelectorAll('.merge-memo-name')].map((name) => name.textContent).join();
        check(options.length === 2 && options[0].checked && names === 'A,B1', 'two choices ' + names);
        options[1].click();
        const button = [...container.querySelectorAll('button')].find((item) => item.textContent === '합치기')!;
        button.click();
        check(get().diagram.nodes[0].summary === '아래 메모' && get().boxMergeChoice === null, 'kept the chosen memo');
    } finally {
        root.unmount();
        container.remove();
    }

    // With a memo on one box only, that memo stays without a question.
    loadDocument(toDocument({ ...diagram, nodes: [top, { ...bottom, summary: '' }, child, pointer] }), null);
    setSelection({ nodeIds: ['b', 'a'], lineIds: [] });
    mergeSelectedBoxes();
    check(get().boxMergeChoice === null && get().diagram.nodes[0].id === 'a', 'the box with a memo');
});

tests.set('Whole rows or columns separate into a box of their own, which merges back', async () => {
    const get = useEditorStore.getState;
    const span = (cell: GridCell, columnSpan: number) => ({ ...cell, columnSpan });
    // A name row, a row of two cells, and a row with a child, each row across the box.
    const titled: DiagramNode = {
        ...box('t', 0, 0), height: 120, columnLines: [60], rowLines: [20, 40],
        summary: '메모', link: 'https://example.org',
        cells: [
            span(createCell(0, 0, 'T'), 2), createCell(1, 0, 'A'), createCell(1, 1, 'B'),
            span(createCell(2, 0, 'C'), 2),
        ],
    };
    const child = { ...createNode('box', { x: 10, y: 60 }, 't'), id: 'k', width: 40, height: 20 };
    child.parentCell = { row: 2, column: 0 };
    const inner = { ...createNode('text', { x: 15, y: 62 }, 'k'), id: 'g' };
    const pointer = { ...box('p', 300, 0), link: '#t' };
    const lines = [
        attach(link('bottom', 'p', undefined, 't', 'bottom'), undefined, { row: 2, column: 0 }),
        attach(link('top', 'p', undefined, 't', 'top'), undefined, { row: 0, column: 0 }),
        { ...link('point', 'p', undefined, 't', 'left'), end: { nodeId: 't', x: 0, y: 30, side: 'left' as const } },
    ];
    const diagram: Diagram = { nodes: [titled, child, inner, pointer], lines };

    check(!canSeparateGridLines(titled, 'column', 1, 2), 'a merged cell across the cut');
    check(!canSeparateGridLines(titled, 'row', 0, 3), 'every row');
    const bottom = separateGridLines(diagram, 't', 'row', 2, 3)!;
    const node = (result: Diagram, id: string) => result.nodes.find((item) => item.id === id)!;
    const [kept, taken] = [node(bottom.diagram, 't'), node(bottom.diagram, bottom.nodeId)];
    check(bottom.diagram.nodes.map((item) => item.id).join() === `t,${taken.id},k,g,p`, 'right after the box');
    check(kept.height === 40 && kept.rowLines.join() === '20' && kept.columnLines.join() === '60', 'box keeps the top');
    check(formatCells(kept) === '0,0,1,2:T 1,0,1,1:A 1,1,1,1:B', 'kept cells ' + formatCells(kept));
    check(kept.summary === '메모' && kept.link === 'https://example.org', 'memo and link stay');
    check(taken.y === 40 && taken.height === 80 && taken.columnLines.length === 0, 'unused lines removed');
    check(formatCells(taken) === '0,0,1,1:C' && taken.summary === '' && taken.link === '', 'new box');
    check(node(bottom.diagram, 'k').parentId === taken.id && node(bottom.diagram, 'k').parentCell?.row === 0, 'child');
    check(node(bottom.diagram, 'g').parentId === 'k' && node(bottom.diagram, 'p').link === '#t', 'grandchild, link');
    const ends = bottom.diagram.lines.map((line) => `${line.end.nodeId === 't' ? 't' : 'new'}${line.end.cell?.row}`);
    check(ends.join() === 'new0,t0,t1', 'line ends follow their cells ' + ends);

    const merged = mergeBoxes(bottom.diagram, 't', taken.id);
    check(formatCells(node(merged, 't')) === formatCells(titled) && merged.nodes.length === 4, 'merges back');

    // Middle rows leave the rows after them as a box too; top rows leave the rest to the box.
    const middle = separateGridLines(diagram, 't', 'row', 1, 2)!;
    const heights = middle.diagram.nodes.slice(0, 3).map((item) => `${item.y}+${item.height}`);
    check(heights.join() === '0+20,20+20,40+80' && middle.diagram.nodes[1].id === middle.nodeId, 'three ' + heights);
    const top = separateGridLines(diagram, 't', 'row', 0, 1)!;
    check(node(top.diagram, 't').y === 20 && node(top.diagram, top.nodeId).height === 20, 'box keeps the bottom');

    const sideways: DiagramNode = {
        ...box('s', 0, 0), columnLines: [60], cells: [createCell(0, 0, 'L'), createCell(0, 1, 'R')],
    };
    const columns = separateGridLines({ nodes: [sideways], lines: [] }, 's', 'column', 1, 2)!;
    const right = node(columns.diagram, columns.nodeId);
    check(columns.diagram.nodes[0].width === 60 && right.x === 60 && formatCells(right) === '0,0,1,1:R', 'columns');

    // In the editor, whole rows separate into the selected new box, and part of a row does not.
    loadDocument(toDocument(diagram), null);
    selectCells('t', { row: 1, column: 0 });
    separateSelectedCells();
    check(get().diagram.nodes.length === 4, 'part of a row stays');
    // From A to the merged cell below it, the block takes both rows.
    selectCells('t', { row: 1, column: 0 }, { row: 2, column: 0 });
    separateSelectedCells();
    const [selected] = get().selection.nodeIds;
    check(get().diagram.nodes.length === 5 && node(get().diagram, selected).height === 100, 'two rows separated');
    undo();
    check(get().diagram.nodes.length === 4 && node(get().diagram, 't').height === 120, 'undo joins them');
});

tests.set('Whole rows and columns move within their box, with their children and line ends', async () => {
    const name = (node: DiagramNode): DiagramNode => {
        return { ...node, cells: node.cells.map((cell) => ({ ...cell, text: `${cell.row}${cell.column}` })) };
    };
    const texts = (node: DiagramNode) => node.cells.map((cell) => cell.text).join();
    const block = (row: number, column: number, rowEnd: number, columnEnd: number) => ({
        row, column, rowEnd, columnEnd,
    });

    // Rows of 30, 20 and 50 pixels, with a child in the first and lines on the first and the last.
    const table = { ...name(grid('g', 0, 0, 3, 2)), height: 100, rowLines: [30, 50] };
    const child = { ...box('k', 10, 10), width: 20, height: 10, parentId: 'g', parentCell: { row: 0, column: 0 } };
    const lines = [
        attach(link('first', 'g', 'right', 'o', undefined), { row: 0, column: 1 }),
        attach(link('last', 'g', 'left', 'o', undefined), { row: 2, column: 0 }),
        attach(link('top', 'g', 'top', 'o', undefined), { row: 0, column: 0 }),
    ];
    const diagram: Diagram = { nodes: [table, child, box('o', 400, 0)], lines };
    const rows = getMovableLines(table, block(0, 0, 1, 2), 'row')!;
    check(rows.axis === 'row' && rows.targets.join() === '1,2', 'places of a row ' + rows.targets);
    const moved = reorderGridLines(diagram, 'g', rows, 2);
    const [node, inside] = moved.nodes;
    check(texts(node) === '10,11,20,21,00,01', 'row order ' + texts(node));
    check(node.rowLines.join() === '20,70' && node.height === 100, 'rows keep their heights ' + node.rowLines);
    check(inside.y === 80 && inside.x === 10 && inside.parentCell?.row === 2, `child follows ${inside.y}`);
    check(formatEndCells(moved).split(' ').map((ends) => ends.slice(0, 2)).join() === '21,10,00', 'line ends '
        + formatEndCells(moved));
    check(reorderGridLines(diagram, 'g', rows, 0) === diagram, 'the same place changes nothing');
    const back = reorderGridLines(moved, 'g', getMovableLines(node, block(2, 0, 3, 2), 'row')!, 0);
    check(texts(back.nodes[0]) === texts(table) && back.nodes[1].y === 10, 'moves back');

    const columns = getMovableLines(table, block(0, 1, 3, 2), 'column')!;
    check(columns.axis === 'column' && columns.targets.join() === '0', 'places of a column');
    check(texts(reorderGridLines(diagram, 'g', columns, 0).nodes[0]) === '01,00,11,10,21,20', 'column order');
    const whole = block(0, 0, 3, 2);
    check(getMovableLines(table, whole, 'row') === null && getMovableLines(table, whole, 'column') === null, 'the box');

    // One cell is enough to move its whole row or column.
    const cell = block(0, 1, 1, 2);
    const cellRow = reorderGridLines(diagram, 'g', getMovableLines(table, cell, 'row')!, 1).nodes[0];
    check(texts(cellRow) === '10,11,00,01,20,21', 'row of a cell ' + texts(cellRow));
    const cellColumn = reorderGridLines(diagram, 'g', getMovableLines(table, cell, 'column')!, 0).nodes[0];
    check(texts(cellColumn) === '01,00,11,10,21,20', 'column of a cell ' + texts(cellColumn));

    // A title across every column stays while the columns under it move.
    const wide = name(grid('w', 0, 0, 3, 3));
    const titled = {
        ...wide,
        cells: wide.cells.filter((cell) => cell.row > 0 || cell.column === 0)
            .map((cell) => cell.row === 0 ? { ...cell, columnSpan: 3 } : cell),
    };
    const under = getMovableLines(titled, block(1, 0, 2, 1), 'column')!;
    const result = reorderGridLines({ nodes: [titled], lines: [] }, 'w', under, 1).nodes[0];
    check(texts(result) === '00,11,10,12,21,20,22' && result.cells[0].columnSpan === 3, 'title ' + texts(result));
    check(getMovableLines(titled, block(0, 0, 1, 3), 'column') === null, 'the title fills every column');

    // Rows do not go into a merged cell.
    const merged = mergeGridCells({ nodes: [name(grid('m', 0, 0, 4, 2))], lines: [] }, 'm', block(1, 0, 3, 1)).nodes[0];
    const past = getMovableLines(merged, block(0, 0, 1, 1), 'row')!;
    check(past.targets.join() === '2,3', 'past the merged cell ' + past.targets);
});

tests.set('Dragging a selected row moves it within the box, and Alt with the arrow keys moves it by one', async () => {
    const table = grid('g', 100, 100, 3, 2);
    table.cells = table.cells.map((cell) => ({ ...cell, text: `${cell.row}${cell.column}` }));
    loadDocument(toDocument({ nodes: [table], lines: [] }), null);
    setViewport({ x: 0, y: 0, zoom: 1 });
    const container = document.createElement('div');
    container.style.cssText = 'position: fixed; top: 0; left: 0; width: 700px; height: 500px';
    document.body.append(container);
    const root = createRoot(container);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

    function Editor() {
        useShortcuts();
        return createElement(Canvas);
    }

    root.render(createElement(Editor));
    await settle();

    const get = useEditorStore.getState;
    const node = () => get().diagram.nodes[0];
    const texts = () => node().cells.map((cell) => cell.text).join();
    const formatCells = () => {
        const { anchor, focus } = get().selection.cells!;
        return `${anchor.row},${anchor.column} ${focus.row},${focus.column}`;
    };
    const canvas = container.querySelector<HTMLElement>('.canvas')!;
    // Pointers of scripted events do not exist, so they cannot be captured.
    canvas.setPointerCapture = () => undefined;
    const drag = async (from: Point, to: Point, init: PointerEventInit = {}) => {
        const send = (type: string, point: Point) => canvas.dispatchEvent(new PointerEvent(type, {
            bubbles: true, cancelable: true, pointerId: 1, clientX: point.x, clientY: point.y, ...init,
        }));
        send('pointerdown', from);

        if (from.x !== to.x || from.y !== to.y)
            send('pointermove', to);

        send('pointerup', to);
        await settle();
    };
    const press = (key: string, init: KeyboardEventInit = {}) => {
        document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
    };

    try {
        selectCells('g', { row: 0, column: 0 }, { row: 0, column: 1 });
        await settle();
        await drag({ x: 115, y: 106 }, { x: 118, y: 129 });
        check(texts() === '10,11,00,01,20,21' && node().y === 100, 'row dragged ' + texts());
        check(get().selection.cells?.anchor.row === 1 && get().selection.cells?.focus.row === 1, 'row stays selected');
        undo();
        check(texts() === '00,01,10,11,20,21', 'one step to undo');

        // A click on the row still selects one cell. The cell moves its row or its column, by the way it is dragged.
        selectCells('g', { row: 0, column: 0 }, { row: 0, column: 1 });
        await settle();
        await drag({ x: 115, y: 106 }, { x: 115, y: 106 });
        check(get().selection.cells?.focus.column === 0, 'a click selects the cell');
        await drag({ x: 115, y: 106 }, { x: 119, y: 129 });
        check(texts() === '10,11,00,01,20,21' && node().y === 100, 'a cell moves its row ' + texts());
        check(formatCells() === '1,0 1,0', 'the cell stays selected ' + formatCells());
        undo();
        selectCells('g', { row: 1, column: 0 });
        await settle();
        const { width } = getCellRect(node(), node().cells[0]);
        await drag({ x: 115, y: 126 }, { x: 115 + width, y: 131 });
        check(texts() === '01,00,11,10,21,20' && node().x === 100, 'a cell moves its column ' + texts());
        check(formatCells() === '1,1 1,1', 'the cell goes with its column ' + formatCells());
        undo();

        // A cell that is not selected still moves the box.
        selectCells('g', { row: 0, column: 0 });
        await settle();
        await drag({ x: 115, y: 126 }, { x: 115, y: 156 });
        check(texts() === '00,01,10,11,20,21' && node().y === 130, 'another cell moves the box ' + node().y);
        undo();

        // So does a drag of the selected row with a modifier key.
        selectCells('g', { row: 0, column: 0 }, { row: 0, column: 1 });
        await settle();
        await drag({ x: 115, y: 106 }, { x: 115, y: 136 }, { shiftKey: true });
        check(texts() === '00,01,10,11,20,21' && node().y === 130, 'Shift moves the box');
        undo();

        selectCells('g', { row: 1, column: 0 }, { row: 1, column: 1 });
        press('ArrowDown', { altKey: true });
        check(texts() === '00,01,20,21,10,11' && get().selection.cells?.anchor.row === 2, 'Alt+Down ' + texts());
        press('ArrowDown', { altKey: true });
        press('ArrowLeft', { altKey: true });
        check(texts() === '00,01,20,21,10,11' && node().x === 100 && node().y === 100, 'no further, and not the box');
        press('ArrowUp', { altKey: true });
        check(texts() === '00,01,10,11,20,21', 'Alt+Up ' + texts());
        press('ArrowDown');
        check(node().y === 101, 'without Alt, the box moves');

        selectCells('g', { row: 0, column: 0 }, { row: 2, column: 0 });
        press('ArrowRight', { altKey: true });
        check(texts() === '01,00,11,10,21,20', 'Alt+Right ' + texts());
        selectCells('g', { row: 1, column: 1 });
        press('ArrowLeft', { altKey: true });
        press('ArrowUp', { altKey: true });
        check(texts() === '10,11,00,01,20,21' && formatCells() === '0,0 0,0', 'one cell with Alt ' + texts());
    } finally {
        root.unmount();
        container.remove();
    }
});

tests.set('Moved rows slide from where they show to their places, with the child and the line on them', async () => {
    const table = { ...grid('g', 0, 100, 3, 2), height: 90, rowLines: [30, 60] };
    const child = { ...box('k', 10, 110), width: 20, height: 10, parentId: 'g', parentCell: { row: 0, column: 0 } };
    const line = attach(link('l', 'g', 'right', 'o', 'left'), { row: 0, column: 1 }, { row: 0, column: 0 });
    const diagram: Diagram = { nodes: [table, child, box('o', 400, 100)], lines: [line] };
    const lines = getMovableLines(table, { row: 0, column: 0, rowEnd: 1, columnEnd: 2 }, 'row')!;
    const place = (index: number) => {
        const next = reorderGridLines(diagram, 'g', lines, index);
        return { next, placement: { node: next.nodes.find((node) => node.id === 'g')!, index } };
    };
    const offset = (row: number) => getCellOffset(useGridSlide.getState().slide!, { row, column: 0 }).y;
    const start = { node: table, index: 0 };

    // The held row is at the pointer, and the row that it passed starts from its old place.
    const second = place(1);
    const { node } = second.placement;
    slideGridLines(table, lines, start, second.placement, 18);
    const held = useGridSlide.getState().slide!;
    const top = (row: number) => getCellRect(node, node.cells[row * 2]).y;
    check(top(1) + offset(1) === 118 && offset(0) === 30 && offset(2) === 0, 'held at the pointer');

    const later = advanceSlide(held, 50)!;
    check(getCellOffset(later, { row: 1, column: 0 }).y === offset(1), 'the held row stays at the pointer');
    const rest = getCellOffset(later, { row: 0, column: 0 }).y;
    check(rest > 0 && rest < offset(0) / 2, 'the other row slides ' + rest);

    // The child and the line show with the row, and the diagram already has their new places.
    const slidNodes = getSlidNodes(second.next, held);
    const childPlace = second.next.nodes.find((item) => item.id === 'k')!;
    check(slidNodes.get('k')!.y === childPlace.y + offset(1) && slidNodes.size === 1, 'child');
    const nodes = buildNodeMap(second.next);
    const settled = new Map(second.next.lines.map((item) => [item.id, routeLine(item, nodes)]));
    const slid = getSlidRoutes(second.next.lines, settled, nodes, held, slidNodes).get('l')!;
    check(slid[0].y === settled.get('l')![0].y + offset(1) && slid.at(-1)!.y === settled.get('l')!.at(-1)!.y, 'line');

    // The row stops at the end of the box, and goes on from there to its place once it is let go.
    const last = place(2);
    slideGridLines(table, lines, second.placement, last.placement, 500);
    const { node: end } = last.placement;
    const bottom = getCellRect(end, end.cells[4]);
    check(bottom.y === 160 && offset(2) === 0, 'within the box ' + (bottom.y + offset(2)));
    slideGridLines(table, lines, last.placement, second.placement, 40);
    releaseGridLines();
    const released = useGridSlide.getState().slide!;
    check(!released.isHeld && Math.abs(offset(1)) > 0, 'slides after it is let go');
    check(advanceSlide(released, 1000) === null, 'ends in its place');
    useGridSlide.setState({ slide: null });
});

tests.set('Copying puts the file, the page and the names and ids of the selected shapes on the clipboard', async () => {
    const get = useEditorStore.getState;
    const written: string[] = [];
    // A function, so that one check of the count does not narrow its type for the next.
    const writes = () => written.length;
    let cleared = 0;
    const desktopApi = window.desktopApi;
    window.desktopApi = {
        writeClipboardText: (text: string) => written.push(text),
        clearClipboardPicture: () => { cleared++; },
    } as Partial<DesktopApi> as Window['desktopApi'];
    const named = (node: DiagramNode, text: string, parentId: string | null = null): DiagramNode => {
        return { ...node, parentId, cells: [{ ...node.cells[0], text }] };
    };
    const table = stack('table', 400, 400, 3);
    const diagram: Diagram = {
        nodes: [
            named({ ...box('unity', 0, 0), width: 300, height: 200 }, 'Unity Collision\n  Agency : MonoBehaviour'),
            named(box('unity-objects', 20, 60), 'Collider Objects', 'unity'),
            named({ ...box('rapier', 400, 0), width: 300, height: 200 }, 'Rapier Collision Agency'),
            named(box('rapier-objects', 420, 60), 'Collider Objects', 'rapier'),
            named(box('blank', 0, 400), ''),
            named(box('note', 200, 400, 'text'), '메모 글'),
            { ...table, cells: table.cells.map((cell) => (cell.row === 2 ? { ...cell, text: ' ' } : cell)) },
        ],
        lines: [
            link('to-blank', 'unity-objects', undefined, 'blank', undefined),
            { ...createLine({ nodeId: 'rapier', x: 0, y: 0 }, { nodeId: null, x: 900, y: 300 }, 'arrow'), id: 'free' },
        ],
    };

    try {
        // Shapes are listed in the order of the file, each box with its parent and each line with its ends.
        loadDocument(toDocument(diagram), 'C:\\work\\Spatial System - TTC.ttd');
        const nodeIds = ['note', 'rapier-objects', 'unity', 'unity-objects', 'blank'];
        setSelection({ nodeIds, lineIds: ['free', 'to-blank'] });
        copySelection();
        const rule = '-'.repeat(30);
        const expected = [
            rule,
            'Twin Turbo Diagrams 선택 항목',
            '파일: C:\\work\\Spatial System - TTC.ttd',
            '페이지: 페이지 1 (id: page)',
            '',
            '상자 5개',
            '- Unity Collision Agency : MonoBehaviour (id: unity)',
            '- Collider Objects (id: unity-objects, 부모: Unity Collision Agency : MonoBehaviour)',
            '- Collider Objects (id: rapier-objects, 부모: Rapier Collision Agency)',
            '- 상자 blank (id: blank)',
            '- 메모 글 (텍스트, id: note)',
            '',
            '선 2개',
            '- id to-blank: Collider Objects → 상자 blank',
            '- id free: Rapier Collision Agency → 연결 안 됨',
            rule,
        ].join('\n');
        check(writes() === 1 && written[0] === expected, 'reference\n' + written[0]);

        // The editor still pastes the shapes, and pasting leaves the clipboard text alone.
        pasteClipboard();
        check(get().diagram.nodes.length === 12 && get().diagram.lines.length === 4, 'shapes pasted');
        check(writes() === 1, 'paste writes nothing');
        undo();

        // Selected cells follow their box with their rows and columns in the file.
        selectCells('table', { row: 1, column: 0 }, { row: 2, column: 0 });
        copySelection();
        const cells = written[1].split('\n').slice(5).join('\n');
        const listed = `상자 1개\n- r0 (id: table)\n  - 칸 [1, 0]: r1\n  - 칸 [2, 0]: (빈 칸)\n${rule}`;
        check(cells === listed, 'cells\n' + cells);

        // Cutting deletes the shapes, so the clipboard keeps its text but no picture, which would paste instead of the
        // shapes. Nothing selected copies nothing.
        setSelection({ nodeIds: ['blank'], lineIds: [] });
        cutSelection();
        check(cleared === 1, 'picture cleared');
        check(writes() === 2 && !get().diagram.nodes.some((node) => node.id === 'blank'), 'cut');
        undo();
        setSelection({ nodeIds: [], lineIds: [] });
        copySelection();
        check(writes() === 2, 'nothing selected');

        // A document without a file asks to save it first.
        loadDocument(toDocument(diagram), null);
        setSelection({ nodeIds: [], lineIds: ['free'] });
        copySelection();
        const unsaved = written[2].split('\n');
        check(unsaved[2] === '파일: 저장하지 않은 새 문서 (에이전트가 읽으려면 먼저 저장해야 합니다)', unsaved[2]);
        const lineText = `\n선 1개\n- id free: Rapier Collision Agency → 연결 안 됨\n${rule}`;
        check(unsaved.slice(4).join('\n') === lineText, written[2]);
    } finally {
        window.desktopApi = desktopApi;
    }
});

tests.set('Touching draw.io boxes merge into one box, and its name rows stack', async () => {
    const xml = page(vertex('base', 'dashed=1;fillColor=#fff2cc;', 0, 0, 200, 30, 'value="IRenewable"')
        + vertex('card', 'swimlane;startSize=30;fontStyle=1;', 0, 30, 200, 120, 'value="Loan"')
        + vertex('field', 'rounded=0;', 10, 50, 80, 30, 'value="Due Date" parent="card"')
        + '<mxCell id="divider" value="" edge="1" parent="card" style="endArrow=none;" ttdDivider="1">'
        + '<mxGeometry relative="1" as="geometry"><mxPoint x="100" y="30" as="sourcePoint"/>'
        + '<mxPoint x="100" y="120" as="targetPoint"/></mxGeometry></mxCell>'
        + vertex('left', '', 300, 0, 60, 40, 'value="L" tooltip="왼쪽"')
        + vertex('right', '', 360, 0, 80, 40, 'value="R" tooltip="오른쪽" link="#card"')
        + vertex('apart', '', 0, 170, 200, 40, 'value="Apart"')
        + vertex('linked-a', '', 500, 0, 60, 40) + vertex('linked-b', '', 500, 40, 60, 40)
        + '<mxCell id="ab" edge="1" source="linked-a" target="linked-b" parent="1"><mxGeometry relative="1"/></mxCell>'
        + '<mxCell id="to-card" edge="1" source="apart" target="card" parent="1"><mxGeometry relative="1"/></mxCell>');
    const { diagram, changes } = importDrawio(await read(xml), IMPORT);
    const node = (id: string) => diagram.nodes.find((item) => item.id === id);
    const base = node('base')!;
    check(!node('card') && base.height === 150 && base.rowLines.join() === '30,60', 'stacked rows');
    check(formatCells(base) === '0,0,1,2:IRenewable 1,0,1,2:Loan 2,0,1,1: 2,1,1,1:', 'name rows over the body');
    check(base.cells[0].dashed && !base.cells[1].dashed && base.cells[1].bold, 'cell styles');
    check(node('field')?.parentId === 'base' && node('field')?.parentCell?.row === 2, 'child in the body');
    check(diagram.lines.some((line) => line.end.nodeId === 'base'), 'line moved to the merged box');
    const side = node('left')!;
    check(!node('right') && side.width === 140 && side.columnLines.join() === '60', 'side by side');
    check(side.summary === '**L**\n왼쪽\n\n**R**\n오른쪽' && side.link === '#base', 'memo and remapped link');
    check(node('apart') !== undefined && node('linked-b') !== undefined, 'gaps and linked boxes stay apart');
    check(changes.get('mergedBoxes') === 2, 'merge report');
    await roundTrip(diagram);

    const separate = importDrawio(await read(xml), { mergeTouching: false, recoverTtc: false }).diagram;
    check(separate.nodes.some((item) => item.id === 'card'), 'merging can be turned off');
});

tests.set('UML classes and tables come in as cells', async () => {
    const row = (id: string, label: string, y: number, extra = '') => vertex(id,
        'text;strokeColor=none;fillColor=none;align=left;verticalAlign=top;' + extra, 0, y, 160, 26,
        `value="${label}" parent="class"`);
    const xml = page(vertex('class', 'swimlane;fontStyle=1;childLayout=stackLayout;startSize=26;', 0, 0, 160, 112,
        'value="Member"')
        + row('f1', '- id: String', 26) + row('f2', '- name: String', 52)
        + vertex('sep', 'line;strokeWidth=1;fillColor=none;', 0, 78, 160, 8, 'parent="class"')
        + row('m1', '+ count(): Integer', 86, 'fontStyle=4;')
        + vertex('table', 'shape=table;startSize=0;container=1;fillColor=#dae8fc;', 300, 0, 180, 60)
        + vertex('r1', 'shape=tableRow;', 0, 0, 180, 30, 'parent="table"')
        + vertex('r2', 'shape=tableRow;', 0, 30, 180, 30, 'parent="table"')
        + vertex('a', 'shape=partialRectangle;fillColor=none;colspan=2;', 0, 0, 120, 30, 'value="Head" parent="r1"')
        + vertex('hidden', 'shape=partialRectangle;', 60, 0, 60, 30, 'parent="r1" visible="0"')
        + vertex('b', 'shape=partialRectangle;fillColor=#ffffff;', 120, 0, 60, 30, 'value="x" parent="r1"')
        + vertex('c', 'shape=partialRectangle;', 0, 0, 60, 30, 'value="1" parent="r2"')
        + vertex('d', 'shape=partialRectangle;', 60, 0, 60, 30, 'value="2" parent="r2"')
        + vertex('e', 'shape=partialRectangle;dashed=1;', 120, 0, 60, 30, 'value="3" parent="r2"')
        + '<mxCell id="uses" edge="1" source="m1" target="d" parent="1"><mxGeometry relative="1"/></mxCell>');
    const { diagram, changes } = importDrawio(await read(xml), IMPORT);
    check(diagram.nodes.length === 2, `two boxes, not ${diagram.nodes.length}`);
    const [member, table] = diagram.nodes;
    check(member.height === 116 && member.rowLines.join() === '30,86', 'class rows below the 30px title');
    check(formatCells(member) === '0,0,1,1:Member 1,0,1,1:- id: String\n- name: String 2,0,1,1:+ count(): Integer',
        'one cell per compartment');
    check(member.cells[0].bold && member.cells[2].underline && !member.cells[1].underline, 'compartment styles');
    check(table.columnLines.join() === '60,120' && table.rowLines.join() === '30', 'table grid');
    check(formatCells(table) === '0,0,1,2:Head 0,2,1,1:x 1,0,1,1:1 1,1,1,1:2 1,2,1,1:3', 'table cells');
    check(table.cells[0].fill === '#dae8fc' && table.cells[1].fill === '#ffffff' && table.cells[4].dashed, 'fills');
    const [line] = diagram.lines;
    check(line.start.nodeId === 'class' && line.end.nodeId === 'table', 'lines to rows and cells');
    check(changes.has('classCompartments') && changes.has('tables'), 'reports');
    check(!changes.has('hiddenLayers'), 'covered table cells are no layer');
    await roundTrip(diagram);
});

tests.set('Dashed cells keep solid lines next to solid cells, in TTD files and draw.io', async () => {
    let diagram: Diagram = {
        nodes: [{ ...createNode('box', { x: 0, y: 0 }, null), id: 'g', width: 240, height: 80 }],
        lines: [],
    };
    diagram = insertGridLine(insertGridLine(diagram, 'g', 'column', 1), 'g', 'row', 1);
    diagram = updateCells(diagram, ['g'], { dashed: true }, { row: 0, column: 0, rowEnd: 1, columnEnd: 2 });
    diagram = updateCells(diagram, ['g'], { dashed: true }, { row: 1, column: 0, rowEnd: 2, columnEnd: 1 });
    const grid = diagram.nodes[0];
    const describe = getBorderSegments(grid).map((segment) => {
        return `${segment.axis[0]}${segment.offset}:${segment.from}-${segment.to}${segment.dashed ? 'd' : ''}`;
    }).join(' ');
    check(describe === 'c0:0-80d c120:0-40d c120:40-80 c240:0-40d c240:40-80 r0:0-240d r40:0-120d r40:120-240 '
        + 'r80:0-120d r80:120-240', describe);

    const text = serializeDiagram(diagram);
    check((text.match(/"dashed": true/g) ?? []).length === 3, 'dashed cells saved');
    check(serializeDiagram(parseDiagram(text)) === text, 'TTD round trip');
    const whole = parseDiagram(text.replace('"type": "box",', '"type": "box",\n      "dashed": true,'));
    check(whole.nodes[0].cells.every((cell) => cell.dashed), 'a dashed node dashes every cell');
    const model = await roundTrip(diagram);
    check(model.querySelectorAll('[ttdCell] > mxCell[style*="dashed=1"]').length === 3, 'dashed rectangles');
});

/** A styled piece of text, with its styles as letters: b for bold, i for italic and u for underline. */
function piece(text: string, styles = '', color = DEFAULT_TEXT_COLOR): TextRun {
    return { text, bold: styles.includes('b'), italic: styles.includes('i'), underline: styles.includes('u'), color };
}

/** Styled text as `text[styles]` pieces joined by `|`, with the cell's own styles first. Colors follow the styles. */
function formatRuns(text: Parameters<typeof getTextRuns>[0]): string {
    const styles = (style: TextStyle) => {
        return (style.bold ? 'b' : '') + (style.italic ? 'i' : '') + (style.underline ? 'u' : '')
            + (style.color === DEFAULT_TEXT_COLOR ? '' : style.color);
    };
    const pieces = text.runs?.map((item) => `${item.text}[${styles(item)}]`).join('|') ?? text.text;
    return `${styles(text)}:${pieces.replaceAll('\n', '/')}`;
}

tests.set('Styled pieces join, and styles that cannot show follow the text around them', async () => {
    check(formatRuns(joinTextRuns([piece('Pla', 'b'), piece('yer', 'b'), piece(''), piece(' HP')], PLAIN_STYLE))
        === ':Player[b]| HP[]', 'adjacent pieces join');
    check(formatRuns(joinTextRuns([piece('Game', 'b'), piece(' '), piece('Manager', 'b')], PLAIN_STYLE))
        === 'b:Game Manager', 'a plain space keeps a bold name whole');
    check(formatRuns(joinTextRuns([piece('a', 'iu'), piece('\n'), piece('b', 'iu')], PLAIN_STYLE)) === 'iu:a/b',
        'a line break takes every style');
    check(formatRuns(joinTextRuns([piece('a', 'u'), piece(' '), piece('b', 'u')], PLAIN_STYLE)) === ':a[u]| []|b[u]',
        'a space keeps its own underline');
    check(formatRuns(joinTextRuns([piece('a', 'b'), piece(' '), piece('b')], PLAIN_STYLE)) === ':a[b]| b[]',
        'a space between two styles keeps its style');
    check(formatRuns(joinTextRuns([], { ...PLAIN_STYLE, italic: true })) === 'i:', 'empty text keeps the fallback');

    const cell = withTextRuns(createCell(0, 0, 'old'), [piece('hp', 'b'), piece(': int')]);
    check(formatRuns(cell) === ':hp[b]|: int[]' && cell.text === 'hp: int', 'cell text and pieces');
    check(withTextRuns(cell, [piece('plain')]).runs === undefined, 'one style drops the pieces');
    check(getTextRuns(createCell(0, 0, 'x')).length === 1, 'plain text is one piece');
});

tests.set('HTML text reads line breaks and styles as a browser shows them', async () => {
    const element = document.createElement('div');
    document.body.append(element);
    const read = (html: string, base = PLAIN_STYLE) => {
        element.innerHTML = html;
        return formatRuns(joinTextRuns(readHtmlRuns(element, base), base));
    };

    check(read('a<br>b') === ':a/b', 'break');
    check(read('a<br>') === ':a', 'a break that ends the content');
    check(read('a<br><br>') === ':a/', 'a last empty line');
    check(read('<br>') === ':', 'an empty line only');
    check(read('a<div>b</div>') === ':a/b' && read('<div>a</div><div>b</div>') === ':a/b', 'blocks');
    check(read('<div>a</div><div><br></div><div>b</div>') === ':a//b', 'an empty block');
    check(read('a<br><div>b</div>') === ':a/b', 'a break before a block');
    check(read('<b>a<span style="font-weight: normal">b</span></b><i>c</i><u>d</u>') === ':a[b]|b[]|c[i]|d[u]',
        'tags and inline styles');
    check(read('<span style="font-style: italic; text-decoration: underline">x</span>&nbsp;y') === ':x[iu]| y[]',
        'inline styles and a no-break space');
    check(read('x<b>y</b>', { ...PLAIN_STYLE, italic: true }) === 'i:x[i]|y[bi]', 'base styles');

    const runs = [piece('<a> & "b"', 'b'), piece('\nc', 'iu'), piece('\n')];
    const html = writeHtmlRuns(runs, PLAIN_STYLE);
    check(html === '<b>&lt;a&gt; &amp; &quot;b&quot;</b><i><u><br>c</u></i><br>', html);
    check(read(html + '<br>') === formatRuns(joinTextRuns(runs, PLAIN_STYLE)), 'written HTML reads back');
    check(writeHtmlRuns([piece('a', 'b'), piece('b', 'bi')], { ...PLAIN_STYLE, bold: true }) === 'a<i>b</i>', 'base');
    element.remove();
});

tests.set('Styled text, italic and alignment survive TTD saves and draw.io round trips', async () => {
    const single = box('a', 0, 0);
    single.cells = [{ ...withTextRuns(single.cells[0], [piece('Player', 'bi'), piece(' HP', 'i')]), align: 'left' }];
    let diagram: Diagram = { nodes: [single, { ...box('g', 200, 0), width: 240 }], lines: [] };
    diagram = insertGridLine(diagram, 'g', 'column', 1);
    diagram = {
        ...diagram,
        nodes: diagram.nodes.map((node) => node.id !== 'g' ? node : {
            ...node,
            cells: [
                {
                    ...withTextRuns(node.cells[0], [piece('hp', 'u'), piece(': int\n'), piece('mp', 'u')]),
                    align: 'right',
                },
                { ...node.cells[1], text: 'Name', italic: true },
            ],
        }),
    };

    const text = serializeDiagram(diagram);
    check(text.includes('"align": "left"') && text.includes('"align": "right"'), 'alignment saved');
    check((text.match(/"italic": true/g) ?? []).length === 4 && text.includes('"runs": ['), 'italic and pieces saved');
    check(serializeDiagram(parseDiagram(text)) === text, 'TTD round trip');

    // Pieces that no longer match the text are left out, and the styles of the whole text stay.
    const edited = parseDiagram(text.replace('"text": "Player HP"', '"text": "Player MP"')).nodes[0].cells[0];
    check(formatRuns(edited) === 'i:Player MP' && edited.align === 'left', 'pieces of changed text');

    const model = await roundTrip(diagram);
    const label = model.querySelector('[id="a"]');
    check(label?.getAttribute('label') === '<b>Player</b> HP', String(label?.getAttribute('label')));
    const style = label?.querySelector('mxCell')?.getAttribute('style') ?? '';
    check(style.includes('html=1;') && style.includes('fontStyle=2;') && style.includes('align=left;'), style);
    const plain = model.querySelector('[ttdCell="0,1,1,1"] > mxCell')?.getAttribute('style') ?? '';
    check(plain.includes('html=0;') && plain.includes('fontStyle=2;') && plain.includes('align=center;'), plain);
});

tests.set('draw.io labels keep partial styles, italic and alignment', async () => {
    const xml = page(vertex('t', 'text;html=1;fontStyle=2;align=right;', 0, 0, 120, 40,
        'value="&lt;b&gt;Bold&lt;/b&gt; rest&lt;br&gt;&lt;u&gt;line&lt;/u&gt;"')
        + vertex('r', 'rounded=0;fontStyle=3;align=left;', 0, 80, 120, 40, 'value="Whole"'));
    const { diagram, changes } = importDrawio(await read(xml), IMPORT);
    const [label] = diagram.nodes[0].cells;
    check(formatRuns(label) === 'i:Bold[bi]| rest/[i]|line[iu]' && label.align === 'right', formatRuns(label));
    const [whole] = diagram.nodes[1].cells;
    check(formatRuns(whole) === 'bi:Whole' && whole.align === 'left', formatRuns(whole));
    check(!getChangeTexts(changes).some((message) => message.includes('서식') || message.includes('정렬')),
        getChangeTexts(changes).join(', '));
});

tests.set('Text styles apply to whole cells, merged cells keep pieces, and text nodes fit styled text', async () => {
    let diagram: Diagram = { nodes: [{ ...createNode('box', { x: 0, y: 0 }, null), id: 'g' }], lines: [] };
    diagram = insertGridLine(diagram, 'g', 'column', 1);
    const [first, second] = diagram.nodes[0].cells;
    diagram = {
        ...diagram,
        nodes: [{
            ...diagram.nodes[0],
            cells: [withTextRuns(first, [piece('A', 'b'), piece('a')]), withTextRuns(second, [piece('B', 'i')])],
        }],
    };

    const bold = updateCells(diagram, ['g'], { bold: true }).nodes[0].cells;
    check(formatRuns(bold[0]) === 'b:Aa' && formatRuns(bold[1]) === 'bi:B', 'bold on the whole text');
    check(formatRuns(updateCells(diagram, ['g'], { text: 'new' }).nodes[0].cells[0]) === ':new', 'new plain text');
    const merged = mergeGridCells(diagram, 'g', { row: 0, column: 0, rowEnd: 1, columnEnd: 2 }).nodes[0].cells[0];
    check(formatRuns(merged) === ':A[b]|a/[]|B[i]', formatRuns(merged));

    loadDocument(toDocument(diagram), null);
    selectCells('g', { row: 0, column: 0 });
    toggleStyle('italic');
    setTextAlign('right');
    let cell = useEditorStore.getState().diagram.nodes[0].cells[0];
    check(formatRuns(cell) === 'i:A[bi]|a[i]' && cell.align === 'right', 'italic and alignment of a selected cell');
    commitNodeText('g', { row: 0, column: 0 }, [piece('x', 'u'), piece('y')]);
    cell = useEditorStore.getState().diagram.nodes[0].cells[0];
    check(formatRuns(cell) === ':x[u]|y[]' && cell.align === 'right', 'committed styled text');
    commitNodeText('g', { row: 0, column: 0 }, []);
    cell = useEditorStore.getState().diagram.nodes[0].cells[0];
    check(cell.text === '' && cell.runs === undefined, 'emptied text');
    undo();
    check(formatRuns(useEditorStore.getState().diagram.nodes[0].cells[0]) === ':x[u]|y[]', 'undo text');

    const plain = measureTextNode(createCell(0, 0, 'Wide text'));
    const styled = measureTextNode(withTextRuns(createCell(0, 0), [piece('Wide ', 'b'), piece('text', 'bi')]));
    check(styled.width > plain.width && styled.height === plain.height, 'styled text is wider');
});

const RED = '#dc2626';
const BLUE = '#2563eb';

tests.set('Text colors read from HTML and follow the text around spaces and line breaks', async () => {
    check(formatRuns(joinTextRuns([piece('a', '', RED), piece(' '), piece('b', '', RED)], PLAIN_STYLE))
        === `${RED}:a b`, 'a plain space takes the color around it');
    check(formatRuns(joinTextRuns([piece('a', '', RED), piece(' ', 'u'), piece('b', '', RED)], PLAIN_STYLE))
        === `:a[${RED}]| [u]|b[${RED}]`, 'an underlined space shows its own color');
    check(formatRuns(joinTextRuns([piece('a', '', RED), piece('\n'), piece('b', '', BLUE)], PLAIN_STYLE))
        === `:a/[${RED}]|b[${BLUE}]`, 'a line break between colors takes the color before it');

    const element = document.createElement('div');
    document.body.append(element);
    element.innerHTML = '<font color="#DC2626">a</font><span style="color: rgb(37, 99, 235)">b</span>c';
    check(formatRuns(joinTextRuns(readHtmlRuns(element, PLAIN_STYLE), PLAIN_STYLE)) === `:a[${RED}]|b[${BLUE}]|c[]`,
        'font tags and inline colors');
    element.remove();

    const html = writeHtmlRuns([piece('a', 'b', RED), piece('b')], PLAIN_STYLE);
    check(html === `<span style="color: ${RED}"><b>a</b></span>b`, html);
    check(writeHtmlRuns([piece('a', '', RED)], { ...PLAIN_STYLE, color: RED }) === 'a', 'base color');
});

tests.set('Text colors, vertical alignment and line spacing survive TTD saves and draw.io round trips', async () => {
    const single = box('a', 0, 0);
    single.cells = [{
        ...withTextRuns(single.cells[0], [piece('Red', 'b', RED), piece(' rest')]),
        verticalAlign: 'top',
        lineSpacing: 150,
    }];
    const text = { ...box('t', 0, 100, 'text'), height: 28 };
    const centered = { ...box('c', 0, 200, 'text'), height: 28 };
    centered.cells = [{ ...centered.cells[0], align: 'center' as const }];
    let diagram: Diagram = { nodes: [single, text, centered, { ...box('g', 200, 0), width: 240 }], lines: [] };
    diagram = insertGridLine(diagram, 'g', 'column', 1);
    diagram = updateCells(diagram, ['g'], { color: BLUE, verticalAlign: 'bottom' },
        { row: 0, column: 1, rowEnd: 1, columnEnd: 2 });
    check(text.cells[0].align === 'left' && single.cells[0].align === 'center', 'text nodes start left aligned');

    const saved = serializeDiagram(diagram);
    check(saved.includes(`"textColor": "${RED}"`) && saved.includes(`"textColor": "${BLUE}"`), 'colors saved');
    check(saved.includes('"verticalAlign": "top"') && saved.includes('"verticalAlign": "bottom"'), 'vertical saved');
    check(saved.includes('"lineSpacing": 150') && (saved.match(/"lineSpacing"/g) ?? []).length === 1, 'spacing saved');
    check((saved.match(/"align"/g) ?? []).length === 1 && saved.includes('"align": "center"'),
        'only a centered text writes its alignment');
    check(serializeDiagram(parseDiagram(saved)) === saved, 'TTD round trip');
    const read = parseDiagram(saved);
    check(read.nodes[1].cells[0].align === 'left' && read.nodes[2].cells[0].align === 'center', 'text alignment read');
    check(read.nodes[3].cells[1].color === BLUE && read.nodes[3].cells[1].runs === undefined, 'whole cell color');

    const model = await roundTrip(diagram);
    const label = model.querySelector('[id="a"]');
    check(label?.getAttribute('label') === `<span style="color: ${RED}"><b>Red</b></span> rest`,
        String(label?.getAttribute('label')));
    check(label?.getAttribute('ttdLineSpacing') === '150', 'spacing kept aside');
    const style = label?.querySelector('mxCell')?.getAttribute('style') ?? '';
    check(style.includes(`fontColor=${DEFAULT_TEXT_COLOR};`) && style.includes('verticalAlign=top;'), style);
    const cell = model.querySelector('[ttdCell="0,1,1,1"]');
    const cellStyle = cell?.querySelector('mxCell')?.getAttribute('style') ?? '';
    check(cellStyle.includes(`fontColor=${BLUE};`) && cellStyle.includes('verticalAlign=bottom;')
        && !cell?.hasAttribute('ttdLineSpacing'), cellStyle);
});

tests.set('draw.io font colors and vertical alignment import', async () => {
    const xml = page(vertex('t', 'text;html=1;fontColor=#FF0000;verticalAlign=bottom;', 0, 0, 120, 40,
        'value="a&lt;font color=&quot;#2563eb&quot;&gt;b&lt;/font&gt;"')
        + vertex('d', 'rounded=0;fontColor=default;verticalAlign=top;', 0, 80, 120, 40, 'value="Plain"'));
    const { diagram, changes } = importDrawio(await read(xml), IMPORT);
    const [colored] = diagram.nodes[0].cells;
    check(formatRuns(colored) === `:a[#ff0000]|b[${BLUE}]` && colored.verticalAlign === 'bottom', formatRuns(colored));
    check(colored.align === 'center', 'a draw.io text without an alignment stays centered');
    const [plain] = diagram.nodes[1].cells;
    check(formatRuns(plain) === ':Plain' && plain.verticalAlign === 'top' && plain.lineSpacing === 100, 'default');
    check(!getChangeTexts(changes).some((message) => message.includes('색') || message.includes('정렬')),
        getChangeTexts(changes).join(', '));
});

tests.set('Text colors, vertical alignment and line spacing apply to the selection', async () => {
    const text = { ...createNode('text', { x: 0, y: 0 }, null), id: 't' };
    let diagram: Diagram = { nodes: [{ ...createNode('box', { x: 0, y: 100 }, null), id: 'g' }, text], lines: [] };
    diagram = insertGridLine(diagram, 'g', 'column', 1);
    loadDocument(toDocument(diagram), null);

    selectCells('g', { row: 0, column: 1 });
    setTextColor(RED);
    setVerticalAlign('bottom');
    setLineSpacing(120);
    let [first, second] = useEditorStore.getState().diagram.nodes[0].cells;
    check(second.color === RED && second.verticalAlign === 'bottom' && second.lineSpacing === 120, 'selected cell');
    check(first.color === DEFAULT_TEXT_COLOR && first.verticalAlign === 'middle' && first.lineSpacing === 100,
        'other cell');
    check(getTargetCells(useEditorStore.getState().diagram, useEditorStore.getState().selection).length === 1,
        'target cells');

    // Colors apply to every piece, so a partly bold cell keeps its pieces.
    commitNodeText('g', { row: 0, column: 0 }, [piece('A', 'b'), piece('a')]);
    selectCells('g', { row: 0, column: 0 });
    setTextColor(BLUE);
    [first, second] = useEditorStore.getState().diagram.nodes[0].cells;
    check(formatRuns(first) === `${BLUE}:A[b${BLUE}]|a[${BLUE}]`, formatRuns(first));

    const height = useEditorStore.getState().diagram.nodes[1].height;
    setSelection({ nodeIds: ['t'], lineIds: [] });
    setLineSpacing(200);
    const grown = useEditorStore.getState().diagram.nodes[1];
    check(grown.height > height && grown.height === measureTextNode(grown.cells[0]).height, 'text node grows');
    undo();
    check(useEditorStore.getState().diagram.nodes[1].height === height, 'undo spacing');
});

tests.set('Font sizes save, import from draw.io and scale text', async () => {
    const big = box('a', 0, 0);
    big.cells = [{ ...big.cells[0], text: 'Big', fontSize: 24 }];
    const unsized = box('b', 0, 100);
    unsized.cells = [{ ...unsized.cells[0], fontSize: FONT_SIZE }];
    const saved = serializeDiagram({ nodes: [big, unsized], lines: [] });
    check(saved.includes('"fontSize": 24') && (saved.match(/"fontSize"/g) ?? []).length === 1, 'only a set size saved');
    const reread = parseDiagram(saved);
    check(reread.nodes[0].cells[0].fontSize === 24 && reread.nodes[1].cells[0].fontSize === FONT_SIZE, 'sizes read');

    // A shape without a size has draw.io's default size.
    const xml = page(vertex('s', 'rounded=0;whiteSpace=wrap;html=1;fontSize=11;', 0, 0, 80, 20, 'value="Small"')
        + vertex('d', 'rounded=0;whiteSpace=wrap;html=1;', 0, 40, 80, 20, 'value="Plain"'));
    const { diagram: imported, changes } = importDrawio(await read(xml), IMPORT);
    check(imported.nodes[0].cells[0].fontSize === 11 && imported.nodes[1].cells[0].fontSize === 12, 'draw.io sizes');
    check(!getChangeTexts(changes).some((message) => message.includes('글자')), getChangeTexts(changes).join(', '));
    const model = await roundTrip({ nodes: [big], lines: [] });
    const style = model.querySelector('[id="a"] mxCell')?.getAttribute('style');
    check(style?.includes('fontSize=24;'), String(style));

    // Headings and inline sizes of an HTML label set its size. Mixed sizes take the size of most characters.
    const html = page(vertex('h', 'text;html=1;fontSize=9;', 0, 0, 120, 40, 'value="&lt;h1&gt;Head&lt;/h1&gt;"')
        + vertex('i', 'text;html=1;', 0, 40, 120, 40,
            'value="&lt;span style=&quot;font-size: 16px&quot;&gt;In&lt;/span&gt;"')
        + vertex('m', 'text;html=1;fontSize=10;', 0, 80, 120, 40,
            'value="a&lt;font style=&quot;font-size: 1.5em&quot;&gt;bbb&lt;/font&gt;"'));
    const { diagram: sized, changes: sizeChanges } = importDrawio(await read(html), IMPORT);
    const [heading, inline, mixed] = sized.nodes.map((node) => node.cells[0]);
    check(heading.fontSize === 18 && heading.bold && inline.fontSize === 16 && mixed.fontSize === 15,
        `${heading.fontSize} ${heading.bold} ${inline.fontSize} ${mixed.fontSize}`);
    check(getChangeTexts(sizeChanges).filter((message) => message.includes('크기')).length === 1,
        getChangeTexts(sizeChanges).join(', '));

    // A text grows until it breaks no word, and Korean text may break anywhere.
    const narrow = page(vertex('w', 'text;html=1;fontSize=20;', 0, 0, 40, 30, 'value="Infrastructure"')
        + vertex('k', 'text;html=1;', 0, 40, 40, 30, 'value="가나다라마바사"'));
    const { diagram: fitted, changes: fitChanges } = importDrawio(await read(narrow), IMPORT);
    check(fitted.nodes[0].width === measureWidestWord(fitted.nodes[0].cells[0]) && fitted.nodes[0].width > 120
        && fitted.nodes[1].width === 40, `widths ${fitted.nodes[0].width}, ${fitted.nodes[1].width}`);
    check(getChangeTexts(fitChanges).some((message) => message.includes('폭')), getChangeTexts(fitChanges).join(', '));

    // Lines grow with the text: 20 pixels for 14-pixel text, 40 for 28-pixel text, plus the padding.
    const small = measureTextNode({ ...createCell(0, 0, 'Two\nlines'), fontSize: 14 });
    const large = measureTextNode({ ...createCell(0, 0, 'Two\nlines'), fontSize: 28 });
    const textWidth = (size: { width: number }) => size.width - TEXT_PADDING * 2 - 2;
    check(small.height === 48 && large.height === 88 && textWidth(large) > textWidth(small) * 1.8,
        `${small.width} x ${small.height}, ${large.width} x ${large.height}`);

    const image = readSvg(drawDiagram({ nodes: [big, imported.nodes[0]], lines: [] })!.toSvg());
    const sizeOf = (text: string) => Array.from(image.querySelectorAll('text'))
        .find((element) => element.textContent === text)?.getAttribute('font-size');
    check(sizeOf('Big') === '24' && sizeOf('Small') === '11', `image sizes ${sizeOf('Big')}, ${sizeOf('Small')}`);
});

tests.set('New boxes start with 12-pixel text, and boxes of saved files keep their size', async () => {
    const sizes = (node: DiagramNode) => node.cells.map((cell) => cell.fontSize).join();
    const titled = { ...createTitledBox({ x: 0, y: 100 }, null), id: 't' };
    check(sizes(box('a', 0, 0)) === '12' && sizes(titled) === '12,12', 'new boxes');
    check(sizes(createNode('text', { x: 0, y: 0 }, null)) === '14', 'new text');

    // A file that names no size was saved with the size that boxes had before.
    const file = JSON.parse(serializeDiagram({ nodes: [box('a', 0, 0), titled], lines: [] }));
    const [plain, card] = file.pages[0].nodes;
    check(plain.fontSize === 12 && card.cells[1].fontSize === 12, 'new sizes saved');
    delete plain.fontSize;
    card.cells.forEach((cell: { fontSize?: number }) => delete cell.fontSize);
    const old = parseDiagram(JSON.stringify(file));
    check(sizes(old.nodes[0]) === '14' && sizes(old.nodes[1]) === '14,14', 'sizes of an older file');

    // Cells that come from dividing a box, or from splitting a merged cell, keep its size.
    const divided = insertGridLine({ nodes: [titled], lines: [] }, 't', 'column', 1);
    check(sizes(divided.nodes[0]) === '12,12,12', `divided ${sizes(divided.nodes[0])}`);
    const plainGrid = insertGridLine({ nodes: [box('a', 0, 0)], lines: [] }, 'a', 'column', 1);
    const grid = insertGridLine(plainGrid, 'a', 'row', 1);
    const block = { row: 1, column: 0, rowEnd: 2, columnEnd: 2 };
    const merged = mergeGridCells(grid, 'a', block);
    check(sizes(merged.nodes[0]) === '12,12,12', `merged ${sizes(merged.nodes[0])}`);
    const split = splitGridCells(merged, 'a', block);
    check(sizes(split.nodes[0]) === '12,12,12,12', `split ${sizes(split.nodes[0])}`);
    const dividedOld = insertGridLine(old, 't', 'column', 1).nodes[1];
    check(sizes(dividedOld) === '14,14,14', `divided older box ${sizes(dividedOld)}`);

    // A titled box stays a swimlane in draw.io, whatever size its empty body has.
    for (const diagram of [divided, { nodes: [old.nodes[1]], lines: [] }]) {
        const model = await roundTrip(diagram);
        const style = model.querySelector('[id="t"] mxCell')?.getAttribute('style');
        check(style?.startsWith('swimlane;') === true, String(style));
    }
});

tests.set('An added row has no background, and an added column takes that of its neighbor', async () => {
    const card = { ...createTitledBox({ x: 0, y: 0 }, null), id: 't' };
    card.cells = [{ ...card.cells[0], fill: '#dae8fc' }, { ...card.cells[1], fill: '#fff2cc', dashed: true }];
    const diagram: Diagram = { nodes: [card], lines: [] };
    const fills = (changed: Diagram) => [...changed.nodes[0].cells]
        .sort((a, b) => a.row - b.row || a.column - b.column)
        .map((cell) => cell.fill).join();

    const below = insertGridLine(diagram, 't', 'row', 2);
    check(fills(below) === '#dae8fc,#fff2cc,none', `row below ${fills(below)}`);
    check(below.nodes[0].cells.find((cell) => cell.row === 2)?.dashed === true, 'border of the neighbor');
    const above = insertGridLine(diagram, 't', 'row', 0);
    check(fills(above) === 'none,#dae8fc,#fff2cc', `row above ${fills(above)}`);
    const beside = insertGridLine(diagram, 't', 'column', 1);
    check(fills(beside) === '#dae8fc,#fff2cc,#fff2cc', `column ${fills(beside)}`);
    const both = insertGridLine(beside, 't', 'row', 2);
    check(fills(both) === '#dae8fc,#fff2cc,#fff2cc,none,none', `row of two columns ${fills(both)}`);

    // A plain box with an added row goes to draw.io and back without gaining a background.
    const plain = insertGridLine({ nodes: [box('a', 0, 0)], lines: [] }, 'a', 'row', 1);
    check(fills(plain) === '#ffffff,none', `plain box ${fills(plain)}`);
    await roundTrip(plain);
    await roundTrip(both);
});

tests.set('A cell gets a new cell above, below, left or right of it', async () => {
    const add = (node: DiagramNode, ref: CellRef, side: LineSide) => {
        const result = insertCellBeside({ nodes: [node], lines: [] }, node.id, ref, side)!;
        const [changed] = result.diagram.nodes;
        return { node: changed, cell: `${result.cell.row},${result.cell.column}`, cells: formatCells(changed) };
    };
    const first = { row: 0, column: 0 };
    const axis = box('a', 0, 0);
    axis.cells = [{ ...axis.cells[0], text: 'Axis' }];
    const expected: Record<LineSide, [string, string]> = {
        top: ['0,0,1,1: 1,0,1,1:Axis', '0,0'],
        bottom: ['0,0,1,1:Axis 1,0,1,1:', '1,0'],
        left: ['0,0,1,1: 0,1,1,1:Axis', '0,0'],
        right: ['0,0,1,1:Axis 0,1,1,1:', '0,1'],
    };

    for (const side of LINE_SIDES) {
        const { node, cell, cells } = add(axis, first, side);
        check(cells === expected[side][0] && cell === expected[side][1], `${side} of a plain box: ${cells} / ${cell}`);
        check(node.width === 120 && node.height === 40, `${side} keeps the outline`);
    }

    // The title keeps its height under a new row, and shares its row only when the cell is added beside it.
    const titled = { ...createTitledBox({ x: 0, y: 0 }, null), id: 't' };
    const above = add(titled, first, 'top');
    check(above.node.rowLines.join() === '45,75' && above.node.height === 120, `above ${above.node.rowLines}`);
    check(add(titled, { row: 1, column: 0 }, 'right').cells === '0,0,1,2:제목 1,0,1,1: 1,1,1,1:', 'beside the body');
    const beside = add(titled, first, 'right');
    check(beside.cells === '0,0,1,1:제목 0,1,1,1: 1,0,1,1: 1,1,1,1:', `beside the title ${beside.cells}`);
    const twoColumns = insertGridLine({ nodes: [titled], lines: [] }, 't', 'column', 1).nodes[0];
    const third = add(twoColumns, first, 'left');
    check(third.cells === '0,0,1,1: 0,1,1,2:제목 1,0,1,1: 1,1,1,1: 1,2,1,1:', `beside a merged title ${third.cells}`);

    // In the middle of a grid, the whole row or column joins, and a merged cell across it grows.
    const middle = add(grid('g', 0, 0, 2, 2), { row: 0, column: 1 }, 'left');
    const columnCount = getColumnCount(middle.node);
    check(columnCount === 3 && middle.node.cells.length === 6 && middle.cell === '0,1', 'middle column');
    check(insertCellBeside({ nodes: [axis], lines: [] }, 'a', { row: 3, column: 0 }, 'top') === null, 'no such cell');
});

tests.set('A right click on a cell opens a menu that adds cells around it', async () => {
    const titled = { ...createTitledBox({ x: 100, y: 200 }, null), id: 't' };
    const axis = box('a', 100, 100);
    const label = { ...createNode('text', { x: 400, y: 100 }, null), id: 'x' };
    loadDocument(toDocument({ nodes: [axis, titled, label], lines: [] }), null);
    setViewport({ x: 0, y: 0, zoom: 1 });
    const container = document.createElement('div');
    container.style.cssText = 'position: fixed; top: 0; left: 0; width: 700px; height: 500px';
    document.body.append(container);
    const root = createRoot(container);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
    root.render(createElement(Canvas));
    await settle();

    const get = useEditorStore.getState;
    const menu = () => container.querySelector('.context-menu');
    const rightClick = async (x: number, y: number) => {
        const init = { bubbles: true, cancelable: true, button: 2, clientX: x, clientY: y };
        const canvas = container.querySelector('.canvas')!;
        canvas.dispatchEvent(new PointerEvent('pointerdown', { ...init, pointerId: 3 }));
        canvas.dispatchEvent(new PointerEvent('pointerup', { ...init, pointerId: 3 }));
        canvas.dispatchEvent(new MouseEvent('contextmenu', init));
        await settle();
    };
    const choose = async (text: string) => {
        [...menu()!.querySelectorAll('button')].find((button) => button.textContent === text)!.click();
        await settle();
    };
    const node = (id: string) => get().diagram.nodes.find((item) => item.id === id)!;

    try {
        await rightClick(160, 120);
        const labels = [...menu()?.querySelectorAll('button') ?? []].map((button) => button.textContent).join();
        check(labels === '위에 칸 추가,아래에 칸 추가,왼쪽에 칸 추가,오른쪽에 칸 추가', 'commands ' + labels);
        check(get().selection.nodeIds.join() === 'a' && get().selection.cells === undefined, 'selects the box');
        await choose('오른쪽에 칸 추가');
        check(formatCells(node('a')) === '0,0,1,1: 0,1,1,1:' && menu() === null, 'added ' + formatCells(node('a')));
        check(JSON.stringify(get().selection.cells?.anchor) === '{"row":0,"column":1}', 'selects the new cell');
        undo();
        check(node('a').cells.length === 1, 'one step to undo');

        // In a box with several cells, the cell under the pointer is selected and gets the new cell.
        await rightClick(150, 215);
        check(JSON.stringify(get().selection.cells?.anchor) === '{"row":0,"column":0}', 'selects the title cell');
        await choose('위에 칸 추가');
        check(formatCells(node('t')) === '0,0,1,1: 1,0,1,1:제목 2,0,1,1:', 'above the title ' + formatCells(node('t')));

        // Esc and a press elsewhere close the menu, and a text or an empty place opens none.
        await rightClick(160, 120);
        document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await settle();
        check(menu() === null, 'closed by Esc');
        await rightClick(160, 120);
        await rightClick(410, 110);
        check(menu() === null, 'none on a text');
        await rightClick(600, 400);
        check(menu() === null, 'none on an empty place');

        // Near the corner of the window, the menu opens up and to the left.
        setViewport({ x: window.innerWidth - 110, y: window.innerHeight - 110, zoom: 1 });
        container.style.width = '100vw';
        container.style.height = '100vh';
        await settle();
        await rightClick(window.innerWidth - 5, window.innerHeight - 5);
        const rect = menu()!.getBoundingClientRect();
        const isInside = rect.right <= window.innerWidth && rect.bottom <= window.innerHeight && rect.top > 0;
        check(isInside, 'inside the window');
    } finally {
        root.unmount();
        container.remove();
    }
});

tests.set('Boxes dropped together into a smaller cell keep their arrangement, and the cell grows', async () => {
    const container = document.createElement('div');
    container.style.cssText = 'position: fixed; top: 0; left: 0; width: 900px; height: 700px';
    document.body.append(container);
    const root = createRoot(container);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
    root.render(createElement(Canvas));
    await settle();

    const get = useEditorStore.getState;
    const node = (id: string) => get().diagram.nodes.find((item) => item.id === id)!;
    const formatPlace = (id: string) => `${node(id).x},${node(id).y}`;
    const drag = async (nodeIds: string[], lineIds: string[], from: Point, to: Point) => {
        setViewport({ x: 0, y: 0, zoom: 1 });
        setSelection({ nodeIds, lineIds });
        await settle();
        const canvas = container.querySelector('.canvas')!;
        const send = (type: string, point: Point) => canvas.dispatchEvent(new PointerEvent(type, {
            bubbles: true, cancelable: true, button: 0, buttons: 1, pointerId: 1, clientX: point.x, clientY: point.y,
        }));
        send('pointerdown', from);
        send('pointermove', { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 });
        send('pointermove', to);
        send('pointerup', to);
        await settle();
    };
    const checkInside = (parentId: string, ids: string[], label: string) => {
        const area = inflateRect(node(parentId), -CONTAINER_MARGIN);

        for (const child of ids.map(node)) {
            const isInside = containsRect(area, child);
            check(child.parentId === parentId && isInside, `${label}: ${child.id} inside ${parentId}`);
        }
    };

    try {
        // A row three times as wide as the titled box, dropped by its first box and by its last one.
        for (const [grabbed, x] of [['a', 160], ['c', 460]] as const) {
            const title = { ...createTitledBox({ x: 100, y: 400 }, null), id: 't' };
            const start = { nodeId: null, x: 170, y: 160 };
            const free = { ...createLine(start, { ...start, x: 450 }, 'none'), id: 'f' };
            const row = [box('a', 100, 100), box('b', 250, 100), box('c', 400, 110)];
            loadDocument(toDocument({ nodes: [title, ...row], lines: [free] }), null);
            const body = getCellRect(node('t'), node('t').cells[1]);
            const target = { x: body.x + body.width / 2, y: body.y + body.height / 2 };
            await drag(['a', 'b', 'c'], ['f'], { x, y: 125 }, target);

            const label = 'row by ' + grabbed;
            const { x: left, y: top } = node('a');
            check(formatPlace('b') === `${left + 150},${top}`, `${label}: b at ${formatPlace('b')}`);
            check(formatPlace('c') === `${left + 300},${top + 10}`, `${label}: c at ${formatPlace('c')}`);
            check(get().diagram.lines[0].start.x === left + 70, `${label}: the free line came along`);
            checkInside('t', ['a', 'b', 'c'], label);
            check(['a', 'b', 'c'].every((id) => node(id).parentCell?.row === 1), `${label}: below the title`);
            check(node('t').rowLines[0] === title.rowLines[0], `${label}: the title row keeps its height`);
            undo();
            check(formatPlace('b') === '250,100' && node('b').parentId === null, `${label}: one step to undo`);
        }

        // A column taller than the titled box, dropped by its last box, stays below the title as well.
        const titled = { ...createTitledBox({ x: 400, y: 400 }, null), id: 't' };
        const column = [box('a', 100, 100), box('b', 100, 160), box('c', 100, 220)];
        loadDocument(toDocument({ nodes: [titled, ...column], lines: [] }), null);
        const body = getCellRect(node('t'), node('t').cells[1]);
        await drag(['a', 'b', 'c'], [], { x: 160, y: 240 }, { x: body.x + 60, y: body.y + body.height / 2 });
        check(node('b').y - node('a').y === 60 && node('c').y - node('b').y === 60, 'column spacing');
        check(node('a').x === node('b').x && node('b').x === node('c').x, 'column alignment');
        check(node('a').parentCell?.row === 1, 'column below the title');
        checkInside('t', ['a', 'b', 'c'], 'column');

        // Boxes that fit over the cells still go into the cell under each of them.
        const cells = { ...grid('g', 300, 300, 1, 2), width: 400, height: 100, columnLines: [200], rowLines: [] };
        loadDocument(toDocument({ nodes: [cells, box('a', 100, 100), box('b', 300, 100)], lines: [] }), null);
        await drag(['a', 'b'], [], { x: 160, y: 120 }, { x: 400, y: 350 });
        check(node('a').parentCell?.column === 0 && node('b').parentCell?.column === 1, 'one box in each cell');
        check(node('g').width === 400 && node('g').height === 100, 'no growth for boxes that fit');
    } finally {
        root.unmount();
        container.remove();
    }
});

tests.set('Large text shows whole lines, past the edges of a low text or cell', async () => {
    // Text of draw.io that is lower than its line, as its own height came from the file.
    const note = { ...createNode('text', { x: 0, y: 0 }, null), id: 'n', width: 180, height: 30 };
    note.cells = [{ ...note.cells[0], text: 'Navigation', fontSize: 28, bold: true }];
    const wrapped = { ...note, id: 'w', y: 100, cells: [{ ...note.cells[0], text: 'Navigation\nSystem\ngroup' }] };
    const low = { ...box('b', 300, 0), width: 200, height: 20 };
    low.cells = [{ ...low.cells[0], text: 'Pages', fontSize: 28 }];
    const hiding = { ...low, id: 'h', y: 100, cells: [{ ...low.cells[0], text: 'Pages\nhidden' }] };
    const card = { ...createTitledBox({ x: 600, y: 0 }, null), id: 'c' };
    card.cells = [{ ...card.cells[0], text: 'Paging', fontSize: 32 }, card.cells[1]];
    const nodes = [note, wrapped, low, hiding, card];
    const image = drawDiagram({ nodes, lines: [] })!;
    const svg = readSvg(image.toSvg());
    const texts = [...svg.querySelectorAll('text')];
    const shown = texts.filter((text) => text.closest('g') === null).map((text) => text.textContent).join();
    check(shown === 'Navigation,Navigation,System,group,Pages,Paging', 'whole lines ' + shown);

    // The only clip hides the second line of a box and leaves the room below the first line for its letters.
    const clipped = svg.querySelector('g[clip-path]')!;
    check(svg.querySelectorAll('g[clip-path]').length === 1 && clipped.textContent!.startsWith('Pages'), 'one clip');
    const clip = svg.querySelector('clipPath rect')!;
    const [top, height] = ['y', 'height'].map((name) => Number(clip.getAttribute(name)));
    check(Math.abs(top - 91.5) < 0.6 && Math.abs(height - 37) < 0.6, `clip ${top} ${height}`);

    // The line lies around the middle of its text or cell, and the image has room for lines past the edges.
    const baseline = Number(texts[0].getAttribute('y'));
    check(baseline > 22 && baseline < 29, 'baseline ' + baseline);
    const [, imageTop] = svg.documentElement.getAttribute('viewBox')!.split(' ').map(Number);
    check(imageTop === -26 || imageTop === -25 || imageTop === -24, 'image top ' + imageTop);

    // While it is edited, a box is as high as the line.
    loadDocument(toDocument({ nodes, lines: [] }), null);
    setViewport({ x: 0, y: 0, zoom: 1 });
    const container = document.createElement('div');
    container.style.cssText = 'position: fixed; top: 0; left: 0; width: 900px; height: 500px';
    document.body.append(container);
    const root = createRoot(container);
    root.render(createElement(Canvas));
    await new Promise((resolve) => setTimeout(resolve, 30));

    try {
        startEditing('b');
        await new Promise((resolve) => setTimeout(resolve, 30));
        const rect = container.querySelector('.text-editor')!.getBoundingClientRect();
        check(rect.height === 40 && rect.top === -10, `editor ${rect.top} ${rect.height}`);
    } finally {
        root.unmount();
        container.remove();
        useEditorStore.setState({ editingNodeId: null, editingCell: null });
    }
});

tests.set('Font sizes apply to the selection and step through the listed sizes', async () => {
    check(getNextFontSize(13, 1) === 14 && getNextFontSize(13, -1) === 12, 'unlisted size');
    check(getNextFontSize(72, 1) === 72 && getNextFontSize(8, -1) === 8 && getNextFontSize(100, -1) === 72, 'ends');

    const created = createNode('text', { x: 0, y: 0 }, null);
    const text = { ...created, id: 't', ...measureTextNode(created.cells[0]) };
    let diagram: Diagram = { nodes: [{ ...createNode('box', { x: 0, y: 100 }, null), id: 'g' }, text], lines: [] };
    diagram = insertGridLine(diagram, 'g', 'column', 1);
    loadDocument(toDocument(diagram), null);
    const sizes = (id: string) => useEditorStore.getState().diagram.nodes.find((node) => node.id === id)!
        .cells.map((cell) => cell.fontSize).join();

    selectCells('g', { row: 0, column: 1 });
    setFontSize(20);
    check(sizes('g') === '12,20', sizes('g'));

    // Mixed sizes grow from the largest and shrink from the smallest.
    setSelection({ nodeIds: ['g'], lineIds: [] });
    stepFontSize(1);
    check(sizes('g') === '24,24', sizes('g'));
    setFontSize(13);
    stepFontSize(-1);
    check(sizes('g') === '12,12', sizes('g'));

    setSelection({ nodeIds: ['t'], lineIds: [] });
    const before = useEditorStore.getState().diagram.nodes[1];
    stepFontSize(1);
    const grown = useEditorStore.getState().diagram.nodes[1];
    check(grown.cells[0].fontSize === 16 && grown.height > before.height && grown.width > before.width
        && grown.height === measureTextNode(grown.cells[0]).height,
        `text node fits its larger text: ${before.width} x ${before.height} -> ${grown.width} x ${grown.height}`);
    undo();
    check(useEditorStore.getState().diagram.nodes[1].height === before.height && sizes('t') === '14', 'undo size');
});

/** A box, a titled box with a filled title and wrapped body, a dashed text node, an overflowing box and a line. */
function imageDiagram(): Diagram {
    const alpha = box('a', 0, 0);
    alpha.cells = [{ ...alpha.cells[0], text: 'Alpha' }];
    const card = box('b', 300, 0, 'titled-box');
    card.cells = [
        { ...card.cells[0], text: 'Title', fill: '#dae8fc' },
        withTextRuns({ ...card.cells[1], align: 'left', verticalAlign: 'top' }, [
            piece('Bold', 'b'),
            piece(' words wrap across lines inside the body', '', '#dc2626'),
        ]),
    ];
    const note = { ...createNode('text', { x: 0, y: 200 }, null), id: 't', width: 120, height: 48 };
    note.cells = [{ ...note.cells[0], text: 'left\nlines', dashed: true }];
    const full = box('c', 0, 300);
    full.cells = [{ ...full.cells[0], text: '1\n2\n3\n4\n5', fontSize: 14 }];
    const short = { ...box('d', 300, 300), height: 16 };
    short.cells = [{ ...short.cells[0], text: 'Tall' }];
    const line = { ...link('l', 'a', 'right', 'b', 'left'), dashed: true };
    return { ...createEmptyDiagram(), nodes: [alpha, card, note, full, short], lines: [line] };
}

function readSvg(svg: string): Document {
    const image = new DOMParser().parseFromString(svg, 'image/svg+xml');
    check(!image.querySelector('parsererror'), 'SVG parses');
    return image;
}

/** Width of text in a new box. */
function textWidth(text: string, bold = false): number {
    const context = document.createElement('canvas').getContext('2d')!;
    context.font = `${bold ? 700 : 400} ${DEFAULT_NODE_FONT_SIZES.box}px ${FONT_FAMILY}`;
    return context.measureText(text).width;
}

tests.set('Images draw boxes, cells, wrapped text and lines as SVG', async () => {
    const image = drawDiagram(imageDiagram())!;
    check(image.width === 460 && image.height === 380, `size ${image.width} x ${image.height}`);
    check(drawDiagram(createEmptyDiagram()) === null, 'nothing to draw');

    const svg = readSvg(image.toSvg());
    const root = svg.documentElement;
    check(root.getAttribute('viewBox') === '-20 -20 460 380' && root.getAttribute('width') === '460', 'view box');
    check(readSvg(image.toSvg(2)).documentElement.getAttribute('height') === '760', 'scaled size');

    const texts = Array.from(svg.querySelectorAll('text'));
    const find = (text: string) => texts.find((element) => element.textContent === text)!;
    const x = (element: Element) => Number(element.getAttribute('x'));
    const y = (element: Element) => Number(element.getAttribute('y'));

    const alpha = find('Alpha');
    check(Math.abs(x(alpha) + textWidth('Alpha') / 2 - 60) < 1 && y(alpha) > 20 && y(alpha) < 34, 'centered box text');
    const title = find('Title');
    check(Math.abs(x(title) + textWidth('Title') / 2 - 360) < 1 && y(title) < 30, 'centered title');
    check(svg.querySelector('rect[fill="#dae8fc"][x="301"][y="1"][width="118"][height="29"]'), 'title fill');
    check(svg.querySelector('line[x1="300"][y1="29.5"][x2="420"][y2="29.5"]'), 'title border');

    const body = texts.slice(texts.indexOf(title) + 1, texts.indexOf(title) + 8)
        .filter((element) => element.getAttribute('fill') === '#dc2626' || element.textContent === 'Bold');
    const rows = new Map<number, string>();
    body.forEach((element) => rows.set(y(element), (rows.get(y(element)) ?? '') + element.textContent));
    const joined = [...rows.values()].join(' ');
    check(joined === 'Bold words wrap across lines inside the body', [...rows.values()].join('|'));
    check(rows.size >= 3 && Math.min(...rows.keys()) < 50, 'wrapped from the top');
    check(body[0].getAttribute('font-weight') === '700' && Math.abs(x(body[0]) - 305) < 0.5, 'bold, left aligned');
    check(body.filter((element) => x(element) < 306).length === rows.size, 'every row starts at the left');

    const left = find('left');
    const lines = find('lines');
    check(Math.abs(x(left) - 5) < 0.5 && Math.abs(x(lines) - 5) < 0.5 && y(lines) - y(left) > 15, 'text node');
    check(svg.querySelector('rect[stroke-dasharray="3 3"][x="0.5"][y="200.5"]'), 'dashed text node');

    // Five lines in a box of 40 pixels: the two lines that fit share its height, and the rest stay hidden.
    check(find('1') && find('2') && !find('3') && !find('5'), 'whole lines of overflowing text');
    // A box lower than a line shows the whole line.
    const tall = find('Tall');
    check(y(tall) > 308 && y(tall) < 316 && !svg.querySelector('g[clip-path]'), `whole line at ${y(tall)}`);

    check(svg.querySelectorAll('polyline[stroke-dasharray="6 4"]').length === 1, 'dashed line');
    check(svg.querySelectorAll('path[fill="none"][transform]').length === 1, 'open arrow');
});

tests.set('PNG images are twice the size of the diagram and show its ink on white', async () => {
    const image = drawDiagram(imageDiagram())!;
    const png = await toPng(image);
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    check(view.getUint32(0) === 0x89504e47, 'PNG signature');
    check(view.getUint32(16) === image.width * 2 && view.getUint32(20) === image.height * 2, 'size');

    const bitmap = await createImageBitmap(new Blob([png as Uint8Array<ArrayBuffer>], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.drawImage(bitmap, 0, 0);
    const pixel = (left: number, top: number) => Array.from(context.getImageData(left, top, 1, 1).data).join();
    check(pixel(0, 0) === '255,255,255,255', 'white background');
    // The middle of the body text, 2 x (300 + 20 + 30) down and 2 x (300 + 20) across, holds red letters.
    const body = context.getImageData(2 * 320, 2 * 50, 2 * 110, 2 * 60).data;
    let red = 0;

    for (let index = 0; index < body.length; index += 4)
        red += Number(body[index] > 150 && body[index + 1] < 120 && body[index + 2] < 120);

    check(red > 100, `red text pixels ${red}`);
});

tests.set('Exports take the format of the chosen file type and suggest the last one next to the document', async () => {
    const errors: string[] = [];
    const { api, asked, requests } = stubExports(['png', 'png', 'pdf', 'svg', 'drawio', null, 'drawio', 'svg'], errors);
    window.desktopApi = api as DesktopApi;

    loadDocument(toDocument(createEmptyDiagram()), 'C:/work/plan.ttd');
    await exportDocument();
    check(!requests.length && errors.length === 1 && errors[0].includes('상자나 선이 없습니다'), 'nothing to export');

    loadDocument(toDocument(imageDiagram()), 'C:/work/plan.ttd');
    const state = useEditorStore.getState();

    for (let count = 0; count < 4; count++)
        await exportDocument();

    const suggested = 'png C:/work/plan.png,png C:/work/plan.png,pdf C:/work/plan.pdf,svg C:/work/plan.svg';
    check(asked.slice(1).join() === suggested, 'suggested paths');
    check(requests.map((request) => request.format).join() === 'png,pdf,svg,drawio', 'chosen formats');
    check(requests.every((request) => request.pages.length === 1), 'one page');
    const contents = requests.map((request) => request.pages[0].content);
    check(contents[0] instanceof Uint8Array && contents.slice(1).every((content) => typeof content === 'string'),
        'contents');
    // The main process reads the PDF page size from the start of the SVG text.
    const size = /^<svg [^>]*?width="([\d.]+)" height="([\d.]+)"/.exec(contents[1] as string);
    check(size && size[1] === '460' && size[2] === '380', 'PDF page size');
    check(String(contents[3]).includes('<mxfile') && useEditorStore.getState() === state, 'unchanged');

    await exportDocument();
    check(requests.length === 4 && errors.length === 1, 'canceled');

    loadDocument(toDocument(imageDiagram()), null, 'C:/work/drawing.ttd');
    await exportDocument();
    await exportDocument();
    check(asked[6] === 'drawio C:/work/drawing 사본.drawio', 'copy of an imported file');
    check(requests[5].format === 'svg' && errors.length === 1, 'image of an imported file');
});

tests.set('Open shows draw.io files in the import dialog and settles changes once a document is read', async () => {
    const questions: boolean[] = [];
    let confirmed = '';
    let file: OpenedFile | null = null;
    window.desktopApi = {
        openFile: async () => file,
        askUnsavedChanges: async (isConflict) => {
            questions.push(isConflict);
            return 'cancel';
        },
        confirmOpened: (path) => { confirmed = path; },
    } as Partial<Window['desktopApi']> as Window['desktopApi'];

    loadDocument(toDocument(createEmptyDiagram()), null);
    commitDiagram(parseDiagram(classSample));
    const { diagram } = useEditorStore.getState();
    await openDocument();
    check(!questions.length && useEditorStore.getState().diagram === diagram, 'no file chosen');

    const content = exportDrawio([{ name: 'TTC', diagram: parseDiagram(ttcSample) }]);
    file = { path: 'C:/work/drawing.drawio', content };
    await openDocument();
    const request = useEditorStore.getState().importRequest;
    check(!questions.length && request?.mode === 'open' && request.source.path === file.path, 'import dialog');
    check(request.source.kind === 'drawio' && request.source.pages.length === 1, 'pages to import');
    check(useEditorStore.getState().diagram === diagram, 'document kept until the import');
    closeImportDialog();

    file = { path: 'C:/work/plan.ttd', content: ttcSample };
    await openDocument();
    check(questions.length === 1 && !confirmed, 'asked once and not opened');
    check(useEditorStore.getState().diagram === diagram, 'kept after canceling');
});

tests.set('Dropped files open as a chosen file does, and only Twin Turbo or draw.io files open', async () => {
    const dropped: string[] = [];
    const errors: string[] = [];
    let confirmed = '';
    const contents = new Map([
        ['plan.ttd', ttcSample],
        ['drawing.drawio', exportDrawio([{ name: 'TTC', diagram: parseDiagram(ttcSample) }])],
    ]);
    window.desktopApi = {
        openDroppedFile: async (file: File) => {
            dropped.push(file.name);
            return { path: `C:/work/${file.name}`, content: contents.get(file.name)! };
        },
        askUnsavedChanges: async () => 'discard',
        confirmOpened: (path) => { confirmed = path; },
        showError: async (message) => { errors.push(message); },
    } as Partial<Window['desktopApi']> as Window['desktopApi'];
    const files = (...names: string[]) => names.map((name) => new File([''], name));
    const get = useEditorStore.getState;

    loadDocument(toDocument(parseDiagram(classSample)), null);
    await openDroppedFiles(files('notes.txt', 'picture.png'));
    check(!dropped.length && errors.length === 1 && errors[0].includes('.ttd 또는 .drawio'), 'other files refused');

    await openDroppedFiles(files('notes.txt', 'plan.ttd', 'drawing.drawio'));
    check(dropped.join() === 'plan.ttd', `first document opens: ${dropped.join()}`);
    check(get().filePath === 'C:/work/plan.ttd' && confirmed === 'C:/work/plan.ttd', 'opened and confirmed');
    check(get().pages[0].name === 'TTC', 'document read');

    await openDroppedFiles(files('drawing.drawio'));
    const request = get().importRequest;
    check(request?.mode === 'open' && request.source.kind === 'drawio', 'draw.io file shows the import dialog');
    check(get().filePath === 'C:/work/plan.ttd', 'document kept until the import');
    closeImportDialog();
});

tests.set('Aligning the origin starts the content 40 from it on the grid, except on pages with paper', async () => {
    const parent = { ...box('parent', -300, 520), width: 300, height: 200 };
    const child = { ...box('child', -280, 560, 'text'), parentId: 'parent' };
    const target = box('target', 200, 900);
    const shaped = {
        ...link('shaped', 'parent', 'right', 'target', 'left'),
        manualRoute: [{ x: 0, y: 620 }, { x: 100, y: 620 }, { x: 100, y: 920 }, { x: 200, y: 920 }],
    };
    const free = {
        ...createLine({ nodeId: null, x: -350, y: 800 }, { nodeId: null, x: -310, y: 800 }, 'none'),
        id: 'f',
    };
    const diagram: Diagram = { nodes: [parent, child, target], lines: [shaped, free] };
    const aligned = alignOrigin(diagram);
    const at = (id: string) => aligned.nodes.find((node) => node.id === id)!;
    const bounds = measureDiagram(aligned).bounds!;
    check(bounds.x === ORIGIN_MARGIN && bounds.y === ORIGIN_MARGIN, `top left ${bounds.x},${bounds.y}`);
    check(at('parent').x === 90 && at('parent').y === 40 && at('child').x === 110 && at('child').y === 80, 'boxes');
    check(formatRoute(aligned.lines[0].manualRoute!) === '390,140 490,140 490,440 590,440', 'shaped route');
    check(aligned.lines[1].start.x === 40 && aligned.lines[1].end.y === 320, 'free line');

    // Content off the grid keeps its offset within a grid step, so boxes on the grid stay on it.
    const loose = alignOrigin({ nodes: [box('a', 13.5, 207), box('b', 100, 300)], lines: [] });
    check(loose.nodes[0].x === 43.5 && loose.nodes[0].y === 47 && loose.nodes[1].x === 130, 'off the grid');

    check(alignOrigin(aligned) === aligned, 'aligned content stays');
    check(alignOrigin(createEmptyDiagram()).nodes.length === 0, 'empty page');
    const paper = { ...diagram, paper: { width: 500, height: 300, scale: 1, visible: true } };
    check(alignOrigin(paper) === paper, 'page with paper');
});

tests.set('Opening aligns the origin in one step, and undoing it shows a notice that aligns it again', async () => {
    const far: Diagram = {
        nodes: [box('a', 500, 300), box('b', 800, 600)],
        lines: [link('l', 'a', 'right', 'b', undefined)],
    };
    const paper: Diagram = {
        nodes: [box('p', 500, 300)],
        lines: [],
        paper: { width: 900, height: 600, scale: 1, visible: true },
    };
    const content = serializeDocument({
        ...EMPTY_MEMO,
        pages: [
            { id: 'far', name: '먼 페이지', diagram: far },
            { id: 'paper', name: '용지', diagram: paper },
            { id: 'aligned', name: '맞춘 페이지', diagram: alignOrigin(far) },
        ],
    });
    window.desktopApi = {
        openFile: async () => ({ path: 'C:/work/far.ttd', content }),
        askUnsavedChanges: async () => 'discard',
        confirmOpened: () => undefined,
        acceptFileChange: () => undefined,
    } as Partial<Window['desktopApi']> as Window['desktopApi'];
    const get = useEditorStore.getState;
    const topLeft = (pageId: string) => {
        const bounds = measureDiagram(getPages(get()).find((page) => page.id === pageId)!.diagram).bounds!;
        return `${bounds.x},${bounds.y}`;
    };

    loadDocument(toDocument(createEmptyDiagram()), null);
    await openDocument();
    check(topLeft('far') === '40,40' && topLeft('paper') === '500,300', 'aligned except on paper');
    check(topLeft('aligned') === '40,40', 'aligned page');
    check(get().past.length === 1 && get().past[0].isOriginAlignment === true && isDirty(get()), 'one edit');
    check(get().diagram.lines[0].start.cell !== undefined, 'line cells kept');

    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
    root.render(createElement(OriginNotice));
    await settle();
    check(container.textContent === '', 'no notice before undo');

    undo();
    await settle();
    check(topLeft('far') === '500,300' && !isDirty(get()) && hasUndoneOriginAlignment(get()), 'undone');
    check(container.textContent?.includes('원점 맞추기를 취소했습니다') === true, 'notice ' + container.textContent);
    [...container.querySelectorAll('button')].find((button) => button.textContent === '다시 맞추기')!.click();
    await settle();
    check(topLeft('far') === '40,40' && !hasUndoneOriginAlignment(get()) && container.textContent === '', 'redone');

    undo();
    commitDiagram(alignOrigin(get().diagram));
    await settle();
    check(!hasUndoneOriginAlignment(get()) && container.textContent === '', 'the next edit ends the notice');
    root.unmount();
    container.remove();

    // A file changed by another program reads as it is.
    reloadFromDisk(content);
    check(topLeft('far') === '500,300' && !get().past.at(-1)!.isOriginAlignment, 'reload keeps the coordinates');
});

tests.set('A changed file that holds what the editor shows counts as saved, with no reload or conflict', async () => {
    const path = 'C:/work/twin.ttd';
    const content = serializeDocument(toDocument({ nodes: [box('a', 500, 300), box('b', 800, 300)], lines: [] }));
    const accepted: string[] = [];
    let listener: ((file: OpenedFile) => void) | null = null;
    window.desktopApi = {
        openFile: async () => ({ path, content }),
        askUnsavedChanges: async () => 'discard',
        confirmOpened: () => undefined,
        acceptFileChange: (text) => { accepted.push(text); },
        onFileChanged: (callback) => {
            listener = callback;
            return () => { listener = null; };
        },
        onCloseRequested: () => () => undefined,
        saveFile: async () => ({ status: 'saved', path }),
    } as Partial<Window['desktopApi']> as Window['desktopApi'];
    const get = useEditorStore.getState;
    const stop = startFileSync();

    try {
        loadDocument(toDocument(createEmptyDiagram()), null);
        await openDocument();
        const aligned = get().diagram;
        check(isDirty(get()) && get().past.length === 1, 'origin aligned and not saved yet');

        // Another window that opened the same file saves the same alignment, laid out differently.
        const same = JSON.stringify(JSON.parse(serializeDocument(getDocument(get()))));
        listener!({ path, content: same });
        check(!isDirty(get()) && get().fileNotice === null && accepted.at(-1) === same, 'taken as saved');
        check(get().diagram === aligned && get().past.length === 1, 'no reload');

        commitDiagram(moveItems(aligned, ['a'], [], 10, 0));
        listener!({ path, content });
        check(get().fileNotice?.kind === 'conflict', 'a different file still asks');
    } finally {
        stop();
    }
});

tests.set('An alignment made before auto save starts is saved without another edit', async () => {
    const path = 'C:/work/early.ttd';
    const far = { ...createEmptyDiagram(), nodes: [createNode('box', { x: 400, y: 300 }, null)] };
    const content = serializeDiagram(far);
    const saved: string[] = [];
    window.desktopApi = {
        openFile: async () => ({ path, content }),
        confirmOpened: () => undefined,
        onFileChanged: () => () => undefined,
        onCloseRequested: () => () => undefined,
        saveFile: async (request) => {
            saved.push(request.content);
            return { status: 'saved', path };
        },
    } as Partial<Window['desktopApi']> as Window['desktopApi'];

    // The file given at launch can open before the page draws, which is when auto save starts.
    loadDocument(toDocument(createEmptyDiagram()), null);
    await openDocument('launch');
    check(isDirty(useEditorStore.getState()), 'aligned before auto save starts');
    const stop = startFileSync();

    try {
        await new Promise((resolve) => setTimeout(resolve, 1300));
        check(saved.length === 1 && saved[0] !== content, 'aligned content saved');
        check(!isDirty(useEditorStore.getState()), 'nothing left to save');
    } finally {
        stop();
    }
});

/** Text of a memo as its live preview shows it: hidden marks left out, and widgets as ☐, ☑, • and —. */
function describePreview(state: EditorState, decorations: DecorationSet): { text: string; lines: string[] } {
    const replaced: { from: number; to: number; text: string }[] = [];
    const lines: string[] = [];
    decorations.between(0, state.doc.length, (from, to, decoration) => {
        const widget = decoration.spec.widget as WidgetType | undefined;

        if (from === to && typeof decoration.spec.class === 'string') {
            lines.push(`${state.doc.lineAt(from).number}:${decoration.spec.class}`);
        } else if (widget !== undefined) {
            const element = widget.toDOM(null as unknown as EditorView);
            const checkbox = element instanceof HTMLInputElement ? (element.checked ? '☑' : '☐') : null;
            replaced.push({ from, to, text: checkbox ?? (element.textContent === '•' ? '•' : '—') });
        } else if (decoration.spec.class === undefined) {
            replaced.push({ from, to, text: '' });
        }
    });

    let text = '';
    let position = 0;

    for (const range of replaced) {
        text += state.sliceDoc(position, range.from) + range.text;
        position = range.to;
    }

    return { text: text + state.sliceDoc(position), lines };
}

tests.set('The memo live preview formats Markdown and shows its marks only where the cursor is', async () => {
    const source = [
        '## 제목',
        '**굵게** *기울임* ~~취소~~ `code`',
        '- [ ] 할 일',
        '- [x] 끝',
        '  - 하위',
        '1. 번호',
        '> 인용',
        '',
        '[웹](https://example.com) https://a.com <https://b.com> ![그림](a.png)',
        '',
        '---',
    ].join('\n');
    const preview = (focused: boolean, cursor = 0) => {
        const state = EditorState.create({
            doc: source,
            selection: { anchor: cursor },
            extensions: [markdown({ base: markdownLanguage })],
        });
        return describePreview(state, buildPreviewDecorations(state, focused));
    };
    const lineOf = (text: string, index: number) => text.split('\n')[index];

    const rendered = preview(false);
    const expected = [
        '제목',
        '굵게 기울임 취소 code',
        '☐ 할 일',
        '☑ 끝',
        '  • 하위',
        '1. 번호',
        '인용',
        '',
        '웹 https://a.com https://b.com 그림',
        '',
        '—',
    ].join('\n');
    check(rendered.text === expected, 'without the focus\n' + rendered.text);
    check(['1:cm-md-h2', '7:cm-md-quote'].every((line) => rendered.lines.includes(line)), rendered.lines.join(' '));

    const onHeading = preview(true, 3);
    check(lineOf(onHeading.text, 0) === '## 제목' && lineOf(onHeading.text, 1) === '굵게 기울임 취소 code', 'heading');
    const inBold = preview(true, source.indexOf('굵게') + 1);
    check(lineOf(inBold.text, 1) === '**굵게** 기울임 취소 code' && lineOf(inBold.text, 0) === '제목', 'bold');
    // As in Obsidian, a task keeps its checkbox while the cursor is in its text.
    check(lineOf(preview(true, source.indexOf('할 일')).text, 2) === '☐ 할 일', 'task text');
    const onTask = preview(true, source.indexOf('[ ]') + 1);
    check(lineOf(onTask.text, 2) === '- [ ] 할 일' && lineOf(onTask.text, 3) === '☑ 끝', 'task marker');
    const linkLine = '[웹](https://example.com) https://a.com https://b.com 그림';
    const inLink = preview(true, source.indexOf('웹') + 1);
    check(lineOf(inLink.text, 8) === linkLine, 'link');
    check(preview(true, source.length).text.endsWith('\n---'), 'rule');
});

tests.set('A memo is edited in its live preview, opens links, ticks tasks, and undoes as one step', async () => {
    const memo = ['# 제목', '- [ ] 할 일', '', '[상자로](#target) [웹](https://example.com)'].join('\n');
    const opened: string[] = [];
    window.desktopApi = {
        openLink: async (link) => {
            opened.push(link);
            return null;
        },
    } as Partial<Window['desktopApi']> as Window['desktopApi'];
    loadDocument(toDocument({ nodes: [{ ...box('a', 0, 0), detail: memo }, box('target', 400, 0)], lines: [] }), null);
    const get = useEditorStore.getState;
    const container = document.createElement('div');
    container.style.width = '320px';
    document.body.append(container);
    const root = createRoot(container);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
    root.render(createElement(MemoField, { owner: { kind: 'node', id: 'a' }, part: 'detail' }));
    await settle();

    try {
        const view = EditorView.findFromDOM(container.querySelector('.cm-editor') as HTMLElement)!;
        const shownText = () => view.contentDOM.textContent ?? '';
        check(container.querySelector('.cm-md-h1') !== null && !shownText().includes('#'), 'formatted ' + shownText());

        const pastLength = get().past.length;
        (container.querySelector('.cm-md-checkbox') as HTMLInputElement).click();
        await settle();
        check(get().diagram.nodes[0].detail.includes('- [x] 할 일') && get().past.length === pastLength + 1, 'ticked');
        check((container.querySelector('.cm-md-checkbox') as HTMLInputElement).checked, 'the checkbox follows');
        undo();
        await settle();
        check(view.state.doc.toString() === memo, 'undo reaches the editor');

        const press = (text: string) => {
            const link = [...container.querySelectorAll('.cm-md-link')].find((item) => item.textContent === text)!;
            const rect = link.getBoundingClientRect();
            link.dispatchEvent(new MouseEvent('mousedown', {
                bubbles: true, cancelable: true, button: 0, clientX: rect.left + 2, clientY: rect.top + rect.height / 2,
            }));
        };
        press('웹');
        await settle();
        check(opened.join() === 'https://example.com', 'opened ' + opened.join());
        press('상자로');
        await settle();
        check(get().selection.nodeIds[0] === 'target', 'internal link');

        // Typing with the focus is one step, taken when the focus leaves.
        const before = get().past.length;
        view.contentDOM.dispatchEvent(new FocusEvent('focus'));
        view.dispatch({ changes: { from: view.state.doc.length, insert: '\n추가' }, userEvent: 'input' });
        view.dispatch({ changes: { from: view.state.doc.length, insert: ' 글' }, userEvent: 'input' });
        check(get().diagram.nodes[0].detail.endsWith('\n추가 글') && get().past.length === before, 'typing');
        view.contentDOM.dispatchEvent(new FocusEvent('blur'));
        check(get().past.length === before + 1, 'one step');
        undo();
        await settle();
        check(view.state.doc.toString() === memo, `undo the typing ${JSON.stringify(view.state.doc.toString())} `
            + JSON.stringify(get().diagram.nodes[0].detail));

        commitDiagram(updateNode(get().diagram, 'a', { detail: '' }));
        await settle();
        check(container.querySelector('.cm-placeholder') !== null, 'an empty memo shows the placeholder');
    } finally {
        root.unmount();
        container.remove();
    }
});

tests.set('With nothing selected, the property panel edits the memo of the whole file', async () => {
    const saved: string[] = [];
    window.desktopApi = {
        saveFile: async ({ content }) => {
            saved.push(content);
            return { status: 'saved', path: 'C:/work/plan.ttd' };
        },
        acceptFileChange: () => undefined,
        closeFile: () => undefined,
    } as Partial<DesktopApi> as Window['desktopApi'];
    useEditorStore.setState({ isBottomPanelOpen: false });
    const source = { ...toDocument({ nodes: [box('a', 0, 0)], lines: [] }), summary: '처음 개요' };
    loadDocument(source, 'C:/work/plan.ttd');
    const get = useEditorStore.getState;
    const container = document.createElement('div');
    container.style.cssText = 'display: flex; width: 1200px; height: 800px';
    document.body.append(container);
    const root = createRoot(container);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
    root.render(createElement(PropertyPanel));
    await settle();

    const getView = (part: 'summary' | 'detail') => EditorView.findFromDOM(
        container.querySelector(part === 'summary' ? '.memo-summary .cm-editor' : '.memo-frame .cm-editor')!,
    )!;
    const shownText = (part: 'summary' | 'detail') => getView(part).state.doc.toString();
    /** Types into a part with the focus, which is one step once the focus leaves. */
    const type = (part: 'summary' | 'detail', text: string) => {
        const view = getView(part);
        view.contentDOM.dispatchEvent(new FocusEvent('focus'));
        view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, userEvent: 'input' });
        view.contentDOM.dispatchEvent(new FocusEvent('blur'));
    };

    try {
        check(container.querySelector('.file-identity-name')?.textContent === 'plan', 'name of the file');
        check(shownText('summary') === '처음 개요' && shownText('detail') === '', 'memo of the file');
        const placeholder = container.querySelector('.memo-frame .cm-placeholder')?.textContent;
        check(placeholder?.startsWith('이 파일을') === true, 'placeholder ' + placeholder);
        check(!isDirty(get()), 'nothing changed yet');

        type('summary', '고친 개요');
        check(get().documentMemo.summary === '고친 개요' && get().past.length === 1 && isDirty(get()), 'one step');
        type('summary', '고친 개요');
        check(get().past.length === 1, 'the same text is no step');
        type('detail', '- [ ] 할 일');
        (container.querySelector('.cm-md-checkbox') as HTMLInputElement).click();
        check(get().documentMemo.detail === '- [x] 할 일' && get().past.length === 3, 'ticked without the focus');

        undo();
        undo();
        undo();
        await settle();
        check(shownText('summary') === '처음 개요' && shownText('detail') === '' && !isDirty(get()), 'undone');
        redo();
        await settle();
        check(shownText('summary') === '고친 개요' && isDirty(get()), 'redone');

        // Every page shares the memo, and steps on the pages leave it as it is.
        addPage();
        await settle();
        check(shownText('summary') === '고친 개요', 'on another page');
        undo();
        check(get().documentMemo.summary === '고친 개요' && get().pages.length === 1, 'undo of the page alone');
        check(await saveDocument() && !isDirty(get()), 'saved');
        check(parseDocument(saved[0]).summary === '고친 개요', 'in the file');

        // Another program changes the memo of the open file.
        check(reloadFromDisk(serializeDocument({ ...getDocument(get()), detail: '에이전트의 상세' })), 'reloaded');
        await settle();
        check(shownText('detail') === '에이전트의 상세' && !isDirty(get()), 'shown after the reload');
        undo();
        await settle();
        check(shownText('detail') === '' && isDirty(get()), 'undo of the reload');

        setSelection({ nodeIds: ['a'], lineIds: [] });
        await settle();
        check(shownText('summary') === '', 'memo of the box');
        type('summary', '상자의 개요');
        check(get().diagram.nodes[0].summary === '상자의 개요', 'typed into the box');
        check(get().documentMemo.summary === '고친 개요', 'memo of the file kept');
        setSelection({ nodeIds: [], lineIds: [] });
        await settle();
        check(shownText('summary') === '고친 개요', 'back to the memo of the file');

        // The next document starts with fields of its own.
        const view = getView('summary');
        loadDocument(createDocument(), null);
        await settle();
        check(getView('summary') !== view && shownText('summary') === '' && !isDirty(get()), 'new document');
    } finally {
        root.unmount();
        container.remove();
    }
});

/** Makes the top bar take the window as narrow or wide, whatever its size. Returns a function that puts it back. */
function stubWindowWidth(isNarrow: boolean): () => void {
    const matchMedia = window.matchMedia;
    const list = { matches: isNarrow, addEventListener: () => undefined, removeEventListener: () => undefined };
    window.matchMedia = () => list as Partial<MediaQueryList> as MediaQueryList;

    return () => {
        window.matchMedia = matchMedia;
    };
}

tests.set('The file buttons copy the path of a saved file and open its folder', async () => {
    const restoreWidth = stubWindowWidth(false);
    const copied: string[] = [];
    const shown: string[] = [];
    window.desktopApi = {
        writeClipboardText: (text) => {
            copied.push(text);
        },
        showInFolder: (path) => {
            shown.push(path);
        },
    } as Partial<Window['desktopApi']> as Window['desktopApi'];
    loadDocument(toDocument(createEmptyDiagram()), null);
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
    root.render(createElement(TopBar));
    await settle();

    const buttons = [...container.querySelectorAll('button')];
    const findButton = (text: string) => buttons.find((item) => item.textContent === text)!;
    const button = findButton('경로 복사');
    const folderButton = findButton('폴더 열기');
    check(button.disabled && button.previousElementSibling?.textContent === '내보내기', 'disabled after export');
    check(folderButton.disabled && folderButton.previousElementSibling === button, 'folder button after it');
    check(container.querySelector('.menu-bar + .toolbar-separator + .document-title') !== null, 'separator');
    loadDocument(toDocument(createEmptyDiagram()), 'C:/work/plan.ttd');
    await settle();
    check(!button.disabled && button.title.endsWith('C:/work/plan.ttd'), 'enabled');
    check(!folderButton.disabled && folderButton.title.endsWith('\nC:/work'), 'folder ' + folderButton.title);
    folderButton.click();
    check(shown.join() === 'C:/work/plan.ttd', 'shown ' + shown.join());
    button.click();
    await settle();
    const status = container.querySelector('.document-status')?.textContent;
    check(copied.join() === 'C:/work/plan.ttd' && status === '경로를 복사했습니다.', `copied ${copied} ${status}`);
    root.unmount();
    container.remove();
    restoreWidth();
});

tests.set('A narrow window folds the menus into one button with submenus', async () => {
    const restoreWidth = stubWindowWidth(true);
    const copied: string[] = [];
    window.desktopApi = {
        writeClipboardText: (text) => {
            copied.push(text);
        },
        getRecentFiles: async () => [],
    } as Partial<Window['desktopApi']> as Window['desktopApi'];
    loadDocument(toDocument(createEmptyDiagram()), null);
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    const settle = (time = 20) => new Promise((resolve) => setTimeout(resolve, time));
    root.render(createElement(TopBar));
    await settle();

    const menuButton = container.querySelector<HTMLButtonElement>('.menu-bar button')!;
    const labels = (selector: string) => [...container.querySelectorAll(`${selector} > * > .menu-item > :first-child`)]
        .map((item) => item.textContent).join();
    const entry = (label: string) => [...container.querySelectorAll<HTMLButtonElement>('.menu-item')]
        .find((item) => item.firstElementChild?.textContent === label)!;
    const submenu = () => container.querySelector('.submenu')?.getAttribute('aria-label') ?? null;
    // React takes `pointerover` from outside an element as the pointer entering it.
    const hover = (label: string) => entry(label).dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));

    try {
        check(container.querySelectorAll('.menu-bar button').length === 1, 'one button');
        check(menuButton.getAttribute('aria-label') === '메뉴', 'named');
        menuButton.click();
        await settle();
        const folded = '파일,불러오기,내보내기,경로 복사,폴더 열기,언어,환경설정,도움말';
        check(labels('.menu') === folded, 'entries ' + labels('.menu'));
        check(entry('경로 복사').disabled && entry('폴더 열기').disabled, 'disabled without a file');

        // A menu opens as a submenu by a click, or once the pointer rests on it, and closes over another entry.
        entry('파일').click();
        await settle();
        check(submenu() === '파일' && entry('새로 만들기') !== undefined, 'file submenu');
        check(container.querySelector('.submenu .recent-files') !== null, 'recent files');
        hover('도움말');
        check(submenu() === '파일', 'stays for a moment');
        await settle(250);
        check(submenu() === '도움말', 'switched ' + submenu());
        hover('불러오기');
        await settle(250);
        check(submenu() === null, 'closed');

        // Choosing a command closes the whole menu.
        loadDocument(toDocument(createEmptyDiagram()), 'C:/work/plan.ttd');
        await settle();
        entry('경로 복사').click();
        await settle();
        check(copied.join() === 'C:/work/plan.ttd', 'copied ' + copied.join());
        check(container.querySelector('.menu') === null, 'menu closed');
    } finally {
        root.unmount();
        container.remove();
        restoreWidth();
    }
});

tests.set('The language menu switches the editor between Korean and English', async () => {
    check(resolveLanguage('system', ['ko-KR', 'en-US']) === 'ko', 'Korean system');
    check(resolveLanguage('system', ['fr-FR', 'ja-JP']) === 'en', 'English for other languages');
    check(resolveLanguage('system', ['fr-FR', 'ko']) === 'ko', 'first supported language');
    check(resolveLanguage('en', ['ko-KR']) === 'en', 'chosen language');

    // The editor follows the system at first. The tests read Korean, so the system counts as Korean here.
    setLanguagePreference('system');
    setLanguage('ko');
    const restoreWidth = stubWindowWidth(true);
    window.desktopApi = { getRecentFiles: async () => [] } as Partial<DesktopApi> as Window['desktopApi'];
    loadDocument(toDocument(createEmptyDiagram()), null);
    const get = useEditorStore.getState;
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    const settle = (time = 20) => new Promise((resolve) => setTimeout(resolve, time));
    root.render(createElement(TopBar));
    await settle();

    const menuButton = () => container.querySelector<HTMLButtonElement>('.menu-bar button')!;
    const entry = (label: string) => [...container.querySelectorAll<HTMLButtonElement>('.menu-item')]
        .find((item) => item.firstElementChild?.textContent === label)!;
    const openLanguageMenu = async (label: string) => {
        menuButton().click();
        await settle();
        entry(label).click();
        await settle();
    };

    try {
        await openLanguageMenu('언어');
        check(entry('시스템 설정 따르기').getAttribute('aria-checked') === 'true', 'the system at first');
        check(entry('English').getAttribute('aria-checked') === 'false', 'English not chosen');
        entry('English').click();
        await settle();
        check(get().language === 'en' && loadPreferences().language === 'en', 'kept for the next start');
        check(getLanguage() === 'en' && menuButton().getAttribute('aria-label') === 'Menu', 'menu in English');

        addPage();
        check(get().pages[1].name === 'Page 2', 'new page ' + get().pages[1].name);
        insertPaletteItem('titled-box', { x: 0, y: 0 });
        check(getNodeName(get().diagram.nodes[0]) === 'Title', 'new title ' + getNodeName(get().diagram.nodes[0]));

        await openLanguageMenu('Language');
        check(entry('English').getAttribute('aria-checked') === 'true', 'English marked');
        entry('한국어').click();
        await settle();
        check(getLanguage() === 'ko' && menuButton().getAttribute('aria-label') === '메뉴', 'back to Korean');
        addPage();
        check(get().pages[2].name === '페이지 3', 'Korean page ' + get().pages[2].name);
    } finally {
        setLanguagePreference('system');
        setLanguage('ko');
        root.unmount();
        container.remove();
        restoreWidth();
    }
});

tests.set('Ctrl+C with nothing selected copies the path of the open file', async () => {
    const copied: string[] = [];
    window.desktopApi = {
        writeClipboardText: (text) => {
            copied.push(text);
        },
    } as Partial<Window['desktopApi']> as Window['desktopApi'];
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
    const BarWithKeys = () => {
        useShortcuts();
        return createElement(TopBar);
    };
    root.render(createElement(BarWithKeys));
    const status = () => container.querySelector('.document-status')?.textContent;
    // A function, so that one check of the count does not narrow its type for the next.
    const copies = () => copied.length;
    /** Returns whether the editor took the key, so that the browser does not copy. */
    const pressCopy = (target: Element = document.body) => {
        const init = { code: 'KeyC', key: 'c', ctrlKey: true, bubbles: true, cancelable: true };
        return !target.dispatchEvent(new KeyboardEvent('keydown', init));
    };

    try {
        loadDocument(toDocument({ nodes: [box('a', 0, 0)], lines: [] }), null);
        await settle();
        pressCopy();
        check(copies() === 0, 'no path without a file');

        loadDocument(toDocument({ nodes: [box('a', 0, 0)], lines: [] }), 'C:/work/plan.ttd');
        await settle();
        check(pressCopy() && copied.join() === 'C:/work/plan.ttd', 'copied ' + copied.join());
        await settle();
        check(status() === '경로를 복사했습니다.', 'told ' + status());

        // Selected shapes are copied as before.
        setSelection({ nodeIds: ['a'], lineIds: [] });
        pressCopy();
        check(copies() === 2 && copied[1].includes('(id: a)'), 'shapes ' + copied[1]);

        // Text selected in a panel, or a text field with the focus, keeps the usual copy.
        setSelection({ nodeIds: [], lineIds: [] });
        const text = document.createElement('p');
        text.textContent = '읽기 전용 글';
        const field = document.createElement('input');
        container.after(text, field);
        window.getSelection()!.selectAllChildren(text);
        check(!pressCopy() && copies() === 2, 'selected text');
        window.getSelection()!.removeAllRanges();
        check(!pressCopy(field) && copies() === 2, 'text field');
        text.remove();
        field.remove();
    } finally {
        root.unmount();
        container.remove();
    }
});

tests.set('The property panel and the memo box resize by dragging their edges and keep their size', async () => {
    window.desktopApi = {} as Window['desktopApi'];
    setPropertyPanelWidth(PROPERTY_PANEL_WIDTH.default, true);
    setMemoHeight(null, true);
    loadDocument(toDocument({ nodes: [box('a', 0, 0)], lines: [] }), null);
    setSelection({ nodeIds: ['a'], lineIds: [] });
    const container = document.createElement('div');
    container.style.cssText = 'display: flex; width: 1200px; height: 800px';
    document.body.append(container);
    const root = createRoot(container);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
    root.render(createElement(PropertyPanel));
    await settle();

    const pointer = (target: Element, type: string, x: number, y: number) => {
        const init = { bubbles: true, button: 0, pointerId: 7, clientX: x, clientY: y };
        target.dispatchEvent(new PointerEvent(type, init));
    };

    try {
        const panel = container.querySelector('.property-panel') as HTMLElement;
        const handle = container.querySelector('.panel-resize-handle')!;
        // A function, so that one check of the width does not narrow its type for the next.
        const width = () => panel.style.width;
        check(panel.getBoundingClientRect().width === 300, 'default width ' + width());
        pointer(handle, 'pointerdown', 900, 100);
        pointer(handle, 'pointermove', 800, 100);
        await settle();
        check(panel.getBoundingClientRect().width === 400, 'dragged left ' + width());
        check(loadPreferences().propertyPanelWidth === 300, 'kept only once the drag ends');
        pointer(handle, 'pointermove', 0, 100);
        pointer(handle, 'pointerup', 0, 100);
        await settle();
        // The canvas keeps half of the room beside the panel.
        const saved = loadPreferences().propertyPanelWidth;
        check(width() === '600px' && saved === 600, `limit ${width()} ${saved}`);
        handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
        await settle();
        check(width() === '584px', 'narrowed by a key ' + width());
        handle.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        await settle();
        check(width() === '300px' && loadPreferences().propertyPanelWidth === 300, 'reset by a double click');

        // The summary stands above the detail, which the user sizes.
        const labels = [...container.querySelectorAll('.panel-section > .field-label')].map((label) => {
            return label.textContent;
        });
        check(labels.join().includes('개요,상세'), 'summary above the detail ' + labels.join());
        const summary = container.querySelector('.memo-summary')!;
        check(summary.querySelector('[aria-labelledby="memo-summary-label"]') !== null, 'summary named by its label');
        const memo = container.querySelector('.memo-frame .memo-editor') as HTMLElement;
        check(summary.getBoundingClientRect().bottom < memo.getBoundingClientRect().top, 'detail under the summary');
        const summaryHeight = summary.getBoundingClientRect().height;
        check(summaryHeight < 100, 'a summary starts short ' + summaryHeight);
        const memoHandle = container.querySelector('.memo-resize-handle')!;
        const grownHeight = memo.getBoundingClientRect().height;
        check(!memo.classList.contains('is-sized') && grownHeight > 150, 'grows with its text ' + grownHeight);
        pointer(memoHandle, 'pointerdown', 100, 500);
        pointer(memoHandle, 'pointermove', 100, 600);
        pointer(memoHandle, 'pointerup', 100, 600);
        await settle();
        const height = Math.round(grownHeight + 100);
        check(memo.classList.contains('is-sized') && memo.getBoundingClientRect().height === height, 'dragged down');
        check(loadPreferences().memoHeight === height, 'memo height kept');
        const editor = memo.querySelector('.cm-editor') as HTMLElement;
        check(Math.abs(editor.getBoundingClientRect().height - (height - 2)) < 1, 'editor fills the box');
        memoHandle.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        await settle();
        check(!memo.classList.contains('is-sized') && loadPreferences().memoHeight === null, 'grows again');
    } finally {
        root.unmount();
        container.remove();
        setPropertyPanelWidth(PROPERTY_PANEL_WIDTH.default, true);
        setMemoHeight(null, true);
    }
});

tests.set('The shape panel shows shapes, marks and figures on keys 1 to 9, and the text in rows', async () => {
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    root.render(createElement(ShapePanel));
    await new Promise((resolve) => setTimeout(resolve, 20));
    const describe = (item: Element) => [item.querySelector('kbd'), item.querySelector('span')]
        .map((part) => part?.textContent).join(' ');
    const groups = [...container.querySelectorAll('.shape-grid')]
        .map((grid) => [...grid.querySelectorAll('.shape-item')].map(describe).join(', '));
    root.unmount();
    container.remove();
    const expected = '1 상자, 2 제목 상자, 3 선 / 4 시작 표시, 5 종료 표시, 6 분기 표시 / 7 타원, 8 마름모, 9 블록 화살표 / T 텍스트';
    check(groups.join(' / ') === expected, groups.join(' / '));
});

tests.set('Opening and closing the shape panel keeps the diagram where it is on screen', async () => {
    loadDocument(toDocument({ nodes: [box('a', 100, 100)], lines: [] }), null);
    setViewport({ x: 0, y: 0, zoom: 1 });
    useEditorStore.setState({ isShapePanelOpen: false });

    // The panel and the canvas as the app lays them out side by side.
    const Workspace = () => {
        const isShapePanelOpen = useEditorStore((state) => state.isShapePanelOpen);
        return createElement(
            'div',
            { className: 'workspace', style: { width: 1200, height: 800 } },
            isShapePanelOpen && createElement(ShapePanel),
            createElement('main', { className: 'canvas-area' }, createElement(Canvas)),
        );
    };

    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
    root.render(createElement(Workspace));
    await settle();

    try {
        const canvas = container.querySelector('.canvas')!;
        const node = container.querySelector('.node')!;
        // Layout puts edges on whole device pixels, so a scaled screen moves them by less than a pixel.
        const isNear = (a: number, b: number) => Math.abs(a - b) < 1;
        const canvasLeft = canvas.getBoundingClientRect().left;
        const nodeLeft = node.getBoundingClientRect().left;
        toggleShapePanel();
        await settle();
        const openedLeft = canvas.getBoundingClientRect().left;
        let left = node.getBoundingClientRect().left;
        check(openedLeft - canvasLeft > 200, `canvas moved for the panel ${canvasLeft} ${openedLeft}`);
        check(isNear(left, nodeLeft), `box stays ${nodeLeft} ${left}`);
        check(isNear(useEditorStore.getState().viewport.x, canvasLeft - openedLeft), 'view moved back');
        toggleShapePanel();
        await settle();
        left = node.getBoundingClientRect().left;
        check(isNear(left, nodeLeft), `box stays when closed ${nodeLeft} ${left}`);
        check(useEditorStore.getState().viewport.x === 0, 'view back ' + useEditorStore.getState().viewport.x);
    } finally {
        root.unmount();
        container.remove();

        if (useEditorStore.getState().isShapePanelOpen)
            toggleShapePanel();
    }
});

tests.set('An embedded editor leaves opening, naming and listing files to the app around it', async () => {
    const saved: string[] = [];
    window.desktopApi = {
        isEmbedded: true,
        onFileChanged: () => () => undefined,
        onCloseRequested: () => () => undefined,
        setDirty: () => undefined,
        setLanguage: () => undefined,
        saveFile: async ({ path }) => {
            saved.push(path);
            return { status: 'saved', path };
        },
    } as Partial<DesktopApi> as Window['desktopApi'];
    useEditorStore.setState({ isBottomPanelOpen: true });
    loadDocument(toDocument({ nodes: [box('a', 0, 0)], lines: [] }), 'C:/vault/plan.ttd');
    const container = document.createElement('div');
    container.style.cssText = 'position: absolute; top: 0; left: 0; width: 1200px; height: 800px';
    document.body.append(container);
    const root = createRoot(container);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
    /** Whether the editor takes a shortcut, rather than leaving it to the app around it. */
    const takes = (code: string, shiftKey = false) => {
        const init = { code, key: code.slice(3), ctrlKey: true, shiftKey, bubbles: true, cancelable: true };
        return !document.body.dispatchEvent(new KeyboardEvent('keydown', init));
    };

    try {
        root.render(createElement(App));
        await settle();
        const labels = [...container.querySelectorAll('.menu-bar button')].map((button) => button.textContent);
        check(!labels.includes('파일') && (labels.includes('내보내기') || labels.length === 1), 'menus ' + labels.join());
        check(container.querySelector('.bottom-panel .memo-editor') !== null, 'memo in the bottom panel');
        check(container.querySelector('.file-explorer') === null, 'no file explorer');

        check(!takes('KeyO') && !takes('KeyN') && !takes('KeyS', true), 'keys left to the app');
        check(takes('KeyS'), 'saves');
        await settle();
        check(saved.join() === 'C:/vault/plan.ttd', 'saved to its file ' + saved.join());

        openHelp('shortcuts');
        await settle();
        const keys = [...container.querySelectorAll('.shortcut-table kbd')].map((key) => key.textContent);
        check(keys.includes('Ctrl+F') && !keys.includes('Ctrl+O') && !keys.includes('Ctrl+Shift+S'), 'help');
    } finally {
        closeHelp();
        root.unmount();
        container.remove();
        useEditorStore.setState({ isBottomPanelOpen: false });
    }
});

tests.set('The bottom panel spans the canvas with the file explorer beside the memo of the selected box', async () => {
    const folders: Record<string, FolderEntry[]> = {
        'C:\\work\\proj': [
            { name: 'diagrams', path: 'C:\\work\\proj\\diagrams', isFolder: true },
            { name: 'README.md', path: 'C:\\work\\proj\\README.md', isFolder: false },
            { name: 'logo.png', path: 'C:\\work\\proj\\logo.png', isFolder: false },
        ],
        'C:\\work\\proj\\diagrams': [
            { name: 'parts', path: 'C:\\work\\proj\\diagrams\\parts', isFolder: true },
            { name: 'check.ttd', path: 'C:\\work\\proj\\diagrams\\check.ttd', isFolder: false },
            { name: 'notes.md', path: 'C:\\work\\proj\\diagrams\\notes.md', isFolder: false },
        ],
        'C:\\work\\proj\\diagrams\\parts': [
            { name: 'wheel.drawio', path: 'C:\\work\\proj\\diagrams\\parts\\wheel.drawio', isFolder: false },
        ],
    };
    const texts: Record<string, TextFileResult> = {
        'C:\\work\\proj\\diagrams\\notes.md': {
            status: 'text',
            content: '노트 첫 줄\n- [ ] 할 일\n\n| 타입 | 책임 |\n| :--- | ---: |\n| `Space` | **등록** \\| 질의 |\n| 빈칸 |\n',
        },
        'C:\\work\\proj\\logo.png': { status: 'binary' },
    };
    const opened: OpenFileSource[] = [];
    const links: string[] = [];
    const watched: (string | null)[] = [];
    const fileListeners = new Set<(path: string) => void>();
    window.desktopApi = {
        onFileChanged: () => () => undefined,
        onCloseRequested: () => () => undefined,
        setDirty: () => undefined,
        listFolder: async (path: string) => {
            if (folders[path] === undefined)
                throw new Error('no folder');

            return folders[path];
        },
        openFile: async (source: OpenFileSource) => {
            opened.push(source);
            return null;
        },
        openLink: async (link: string) => {
            links.push(link);
            return null;
        },
        readTextFile: async (path: string) => texts[path],
        watchTextFile: (path: string | null) => watched.push(path),
        onTextFileChanged: (listener: (path: string) => void) => {
            fileListeners.add(listener);
            return () => fileListeners.delete(listener);
        },
        setLanguage: () => {},
    } as Partial<DesktopApi> as Window['desktopApi'];
    useEditorStore.setState({ isShapePanelOpen: false, isPropertyPanelOpen: true, isBottomPanelOpen: false });
    setBottomPanelHeight(BOTTOM_PANEL_HEIGHT.default, true);
    setFileExplorerWidth(FILE_EXPLORER_WIDTH.default, true);
    const memoBox = { ...box('a', 0, 0), summary: '첫 줄', detail: '자세한 줄' };
    loadDocument(
        {
            ...toDocument({ nodes: [memoBox, box('b', 400, 0)], lines: [] }),
            summary: '파일의 개요',
            detail: '파일의 상세',
        },
        'C:\\work\\proj\\diagrams\\check.ttd',
    );
    setSelection({ nodeIds: ['a'], lineIds: [] });
    const container = document.createElement('div');
    container.style.cssText = 'position: absolute; top: 0; left: 0; width: 1200px; height: 800px';
    document.body.append(container);
    const root = createRoot(container);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
    root.render(createElement(App));
    await settle();

    const pointer = (target: Element, type: string, x: number, y: number) => {
        const init = { bubbles: true, button: 0, pointerId: 7, clientX: x, clientY: y };
        target.dispatchEvent(new PointerEvent(type, init));
    };
    const press = (target: Element, code: string, key = code) => {
        target.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true }));
    };
    const doubleClick = (target: Element) => target.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    const isNear = (a: number, b: number) => Math.abs(a - b) < 1;
    const propertyPanel = () => container.querySelector('.property-panel');
    const bottomPanel = () => container.querySelector('.bottom-panel');
    const rowNames = () => [...container.querySelectorAll('.file-row')].map((row) => row.textContent);
    const row = (name: string) => [...container.querySelectorAll<HTMLButtonElement>('.file-row')]
        .find((candidate) => candidate.textContent === name)!;

    try {
        const toggle = container.querySelector('[aria-label="아래 패널 (\')"]') as HTMLButtonElement;
        const canvas = container.querySelector('.canvas-area')!;
        const tabs = container.querySelector('.page-tabs')!;
        const zoomControls = container.querySelector('.zoom-controls')!;
        const tabsBottom = tabs.getBoundingClientRect().bottom;
        check(propertyPanel()!.querySelector('.memo-editor') !== null && bottomPanel() === null, 'memo in the panel');
        press(document.body, 'Quote', "'");
        await settle();
        const panel = bottomPanel()!;
        check(panel !== null && toggle.getAttribute('aria-pressed') === 'true', 'opened by the quote key');
        check(propertyPanel()!.querySelector('.memo-editor') === null, 'property panel leaves the memo out');
        check(panel.querySelector('.cm-content')?.textContent === '첫 줄', 'memo of the box');

        // The summary stands at the left of the detail, without labels, and takes a third of their width.
        const summaryRect = panel.querySelector('.memo-summary')!.getBoundingClientRect();
        const detailBox = panel.querySelector('.memo-detail')!;
        const detailRect = detailBox.getBoundingClientRect();
        check(detailBox.querySelector('.cm-content')?.textContent === '자세한 줄', 'detail of the box');
        check(summaryRect.right < detailRect.left && isNear(summaryRect.top, detailRect.top), 'side by side');
        // Their borders and the rounding of the pixels keep the shares a pixel or two off the exact third.
        const thirdError = Math.abs(summaryRect.width * 2 - detailRect.width);
        check(thirdError < 3, `a third ${summaryRect.width} ${detailRect.width}`);
        check(panel.querySelector('.field-label') === null, 'no labels');
        check(detailBox.querySelector('[aria-label="상세"]') !== null, 'named for assistive technology');

        // The panel spans the bottom of the canvas, 10 pixels inside its border, and the controls move above it.
        const panelRect = panel.getBoundingClientRect();
        const canvasRect = canvas.getBoundingClientRect();
        check(isNear(panelRect.left, canvasRect.left + 11) && isNear(panelRect.right, canvasRect.right - 11),
            `spans the canvas ${panelRect.left} ${panelRect.right}`);
        check(isNear(panelRect.bottom, canvasRect.bottom - 11) && isNear(panelRect.height, 280), 'at the bottom');
        check(tabs.getBoundingClientRect().bottom <= panelRect.top, 'tabs above');
        check(zoomControls.getBoundingClientRect().bottom <= panelRect.top, 'zoom above');
        check(panel.querySelector('.resize-handle[aria-label^="메모"]') === null, 'no side edges');
        const { viewport } = useEditorStore.getState();
        const viewCenter = getViewportCenter().y * viewport.zoom + viewport.y;
        check(isNear(viewCenter, (panelRect.top - canvasRect.top - 1) / 2), 'center above the panel ' + viewCenter);

        // The explorer at the left lists the folder of the open file, and the memo with its title takes the rest.
        const explorer = panel.querySelector('.file-explorer')!;
        let explorerRect = explorer.getBoundingClientRect();
        const editorRect = panel.querySelector('.cm-editor')!.getBoundingClientRect();
        const headingRect = panel.querySelector('.memo-section-heading')!.getBoundingClientRect();
        check(isNear(explorerRect.left, panelRect.left + 1) && isNear(explorerRect.width, FILE_EXPLORER_WIDTH.default),
            'explorer at the left ' + explorerRect.width);
        check(isNear(explorerRect.height, panelRect.height - 2), 'explorer takes the height of the panel');
        check(explorerRect.right <= headingRect.left && headingRect.right <= editorRect.left, 'memo beside it');
        check(panelRect.height - editorRect.height < 30, 'memo fills the panel ' + editorRect.height);
        check(explorer.querySelector('.file-explorer-folder')?.textContent === 'diagrams', 'folder of the file');
        check(rowNames().join() === 'parts,check.ttd,notes.md', rowNames().join());
        check(row('check.ttd').classList.contains('is-current'), 'open file stands out');

        // A folder opens in place. A double click opens a diagram in the editor and other files in their program.
        row('parts').click();
        await settle();
        check(rowNames().join() === 'parts,wheel.drawio,check.ttd,notes.md', 'folder opened ' + rowNames().join());
        check(row('parts').getAttribute('aria-expanded') === 'true', 'folder marked open');
        const indent = (name: string) => parseFloat(row(name).style.paddingLeft);
        check(indent('wheel.drawio') > indent('parts'), 'nested file indented');
        doubleClick(row('wheel.drawio'));
        doubleClick(row('notes.md'));
        doubleClick(row('check.ttd'));
        await settle();
        check(JSON.stringify(opened) === JSON.stringify([{ path: 'C:\\work\\proj\\diagrams\\parts\\wheel.drawio' }]),
            'diagram opened by path, the open file not again ' + JSON.stringify(opened));
        check(links.join() === 'C:\\work\\proj\\diagrams\\notes.md', 'other file opened in its program');

        // The keys move through the list and leave the selected box where it is.
        row('parts').focus();
        press(row('parts'), 'ArrowDown');
        check(document.activeElement === row('wheel.drawio'), 'down to the next row');
        press(row('wheel.drawio'), 'ArrowUp');
        press(row('parts'), 'ArrowLeft');
        await settle();
        check(rowNames().join() === 'parts,check.ttd,notes.md', 'left closes the folder');
        check(useEditorStore.getState().diagram.nodes[0].x === 0, 'box stays');
        press(row('parts'), 'Enter');
        await settle();
        check(row('parts').getAttribute('aria-expanded') === 'true', 'Enter opens the folder');
        press(row('parts'), 'Enter');
        await settle();

        // The folder above takes the place of the listed one and keeps the open file in sight.
        (explorer.querySelector('[aria-label="상위 폴더"]') as HTMLButtonElement).click();
        await settle();
        check(explorer.querySelector('.file-explorer-folder')?.textContent === 'proj', 'folder above');
        const aboveRows = rowNames().join();
        check(aboveRows === 'diagrams,parts,check.ttd,notes.md,README.md,logo.png', 'file in sight ' + aboveRows);

        // A text file shows in place of the memo, only to read, and is read again when it changes on disk.
        const notesPath = 'C:\\work\\proj\\diagrams\\notes.md';
        const fileText = () => panel.querySelector('.text-file-view .cm-content');
        const heading = () => panel.querySelector('.memo-section-heading')!.textContent;
        row('notes.md').click();
        await settle();
        check(fileText()?.textContent?.startsWith('노트 첫 줄') === true, 'file in place of the memo');
        check(heading().startsWith('파일notes.md'), 'titled with the file ' + heading());
        check(fileText()!.getAttribute('contenteditable') === 'false', 'only to read');
        const task = panel.querySelector<HTMLInputElement>('.text-file-view .cm-md-checkbox')!;
        check(task.disabled, 'tasks stay as they are');
        check(watched.at(-1) === notesPath, 'file followed');

        // Tables show as tables, with the formatting and the alignment of their cells.
        const table = panel.querySelector('.text-file-view .cm-md-table-block table')!;
        const cellTexts = [...table.querySelectorAll('th, td')].map((cell) => cell.textContent).join();
        check(cellTexts === '타입,책임,Space,등록 | 질의,빈칸,', 'table cells ' + cellTexts);
        check(table.querySelector('td code.cm-md-code')?.textContent === 'Space', 'code in a cell');
        check(table.querySelector('td strong')?.textContent === '등록', 'bold in a cell');
        const alignments = [...table.querySelectorAll<HTMLElement>('tr:first-child th')].map((cell) => {
            return cell.style.textAlign;
        });
        check(alignments.join() === 'left,right', 'aligned columns ' + alignments.join());
        texts[notesPath] = { status: 'text', content: '노트 둘째 판' };
        fileListeners.forEach((listener) => listener(notesPath));
        await settle();
        check(fileText()?.textContent === '노트 둘째 판', 'read again ' + fileText()?.textContent);
        row('logo.png').click();
        await settle();
        check(panel.querySelector('.memo-section-body .empty-state')?.textContent?.includes('텍스트 파일이 아니어서')
            === true, 'no text to show');

        // One button switches between the memo and the file last picked.
        const switchButton = () => panel.querySelector<HTMLButtonElement>('.memo-section-switch')!;
        row('notes.md').click();
        await settle();
        check(switchButton().textContent === '메모 보기', 'button to the memo');
        switchButton().click();
        await settle();
        check(panel.querySelector('.cm-content')?.textContent === '첫 줄' && watched.at(-1) === null, 'memo back');
        check(switchButton().textContent === '파일 보기', 'button to the file');
        switchButton().click();
        await settle();
        check(heading().startsWith('파일notes.md') && fileText()?.textContent === '노트 둘째 판', 'file again');
        setSelection({ nodeIds: [], lineIds: [] });
        await settle();
        check(panel.querySelector('.text-file-view') === null, 'choosing on the canvas brings the memo back');
        check(switchButton().textContent === '파일 보기', 'file still at hand');
        setSelection({ nodeIds: ['a'], lineIds: [] });
        await settle();

        // A button lists the folder of the open file again.
        (explorer.querySelector('[aria-label="열린 파일이 있는 폴더로 가기"]') as HTMLButtonElement).click();
        await settle();
        check(explorer.querySelector('.file-explorer-folder')?.textContent === 'diagrams', 'back to the folder');
        check(row('check.ttd').classList.contains('is-selected'), 'open file picked');

        // The line between the explorer and the memo sets the explorer's width.
        const divider = explorer.querySelector('.file-explorer-resize-handle')!;
        pointer(divider, 'pointerdown', explorerRect.right, 700);
        pointer(divider, 'pointermove', explorerRect.right + 100, 700);
        await settle();
        explorerRect = explorer.getBoundingClientRect();
        check(isNear(explorerRect.width, FILE_EXPLORER_WIDTH.default + 100), 'wider ' + explorerRect.width);
        check(loadPreferences().fileExplorerWidth === FILE_EXPLORER_WIDTH.default, 'kept only once the drag ends');
        pointer(divider, 'pointermove', 5000, 700);
        pointer(divider, 'pointerup', 5000, 700);
        await settle();
        explorerRect = explorer.getBoundingClientRect();
        check(isNear(explorerRect.width, panelRect.width - 2 - 360), 'memo keeps its room ' + explorerRect.width);
        doubleClick(divider);
        await settle();
        check(loadPreferences().fileExplorerWidth === FILE_EXPLORER_WIDTH.default, 'reset by a double click');

        const handle = panel.querySelector('.bottom-panel-resize-handle')!;
        pointer(handle, 'pointerdown', 500, panelRect.top);
        pointer(handle, 'pointermove', 500, panelRect.top - 100);
        await settle();
        check(isNear(panel.getBoundingClientRect().height, BOTTOM_PANEL_HEIGHT.default + 100), 'dragged up');
        check(loadPreferences().bottomPanelHeight === BOTTOM_PANEL_HEIGHT.default, 'kept only once the drag ends');
        pointer(handle, 'pointermove', 500, 0);
        pointer(handle, 'pointerup', 500, 0);
        await settle();
        // The panel leaves a third of the canvas uncovered.
        const limit = Math.round(useEditorStore.getState().canvasSize.height * 2 / 3);
        check(loadPreferences().bottomPanelHeight === limit, `limit ${loadPreferences().bottomPanelHeight} ${limit}`);
        doubleClick(handle);
        await settle();
        check(loadPreferences().bottomPanelHeight === BOTTOM_PANEL_HEIGHT.default, 'reset by a double click');

        // The bracket keys show or hide the side panels. Typing in the memo leaves the panels alone.
        press(panel.querySelector('.cm-content')!, 'Quote', "'");
        await settle();
        check(bottomPanel() !== null, 'quote typed in the memo');
        press(document.body, 'BracketLeft', '[');
        press(document.body, 'BracketRight', ']');
        await settle();
        check(container.querySelector('.shape-panel') !== null && propertyPanel() === null, 'side panels toggled');
        press(document.body, 'BracketLeft', '[');
        press(document.body, 'BracketRight', ']');
        await settle();

        // Z shows the whole diagram, as the fit button does, but not while typing.
        const away = { x: -900, y: 700, zoom: 0.3 };
        const viewportText = () => JSON.stringify(useEditorStore.getState().viewport);
        setViewport(away);
        (container.querySelector('[aria-label="전체 보기 (Z)"]') as HTMLButtonElement).click();
        const fitted = viewportText();
        setViewport(away);
        press(panel.querySelector('.cm-content')!, 'KeyZ', 'z');
        check(viewportText() === JSON.stringify(away), 'z typed in the memo');
        press(document.body, 'KeyZ', 'z');
        check(viewportText() === fitted && fitted !== JSON.stringify(away), 'fitted by Z ' + fitted);
        await settle();

        // With nothing selected, the memo of the whole file takes the place of the memo of a box.
        setSelection({ nodeIds: [], lineIds: [] });
        await settle();
        const fileMemo = [...panel.querySelectorAll('.cm-content')].map((content) => content.textContent);
        check(fileMemo.join('|') === '파일의 개요|파일의 상세', 'memo of the file ' + fileMemo.join('|'));
        check(heading() === '메모check파일 보기', 'named after the file ' + heading());
        check(propertyPanel()!.querySelector('.file-identity-name')?.textContent === 'check', 'file in the panel');
        check(propertyPanel()!.querySelector('.memo-editor') === null, 'no memo of the file beside it');
        setSelection({ nodeIds: ['a', 'b'], lineIds: [] });
        await settle();
        check(panel.querySelector('.empty-state') !== null && panel.querySelector('.memo-editor') === null, 'two boxes');
        setSelection({ nodeIds: ['a'], lineIds: [] });
        await settle();
        (panel.querySelector('[aria-label="아래 패널 닫기 (\')"]') as HTMLButtonElement).click();
        await settle();
        check(bottomPanel() === null && propertyPanel()!.querySelector('.memo-editor') !== null, 'closed');
        check(isNear(tabs.getBoundingClientRect().bottom, tabsBottom), 'tabs back down');
    } finally {
        root.unmount();
        container.remove();
        useEditorStore.setState({ isShapePanelOpen: false, isPropertyPanelOpen: true, isBottomPanelOpen: false });
        setFileExplorerWidth(FILE_EXPLORER_WIDTH.default, true);
        setBottomPanelHeight(BOTTOM_PANEL_HEIGHT.default, true);
    }
});

tests.set('The file explorer reads Windows paths for the folder above and what lies inside a folder', async () => {
    check(getParentFolder('C:\\work\\proj\\check.ttd') === 'C:\\work\\proj', 'folder of a file');
    check(getParentFolder('C:\\work\\') === 'C:\\', 'drive root keeps its separator');
    check(getParentFolder('C:\\') === null, 'nothing above a drive root');
    check(isInsideFolder('C:\\Work\\Proj\\a.ttd', 'c:/work/proj/'), 'case and separators ignored');
    check(isInsideFolder('C:\\work\\a.ttd', 'C:\\'), 'inside a drive root');
    check(!isInsideFolder('C:\\work\\project\\a.ttd', 'C:\\work\\proj'), 'a longer name is another folder');
    check(!isInsideFolder('C:\\work\\proj', 'C:\\work\\proj'), 'a folder is not inside itself');
});

tests.set('The panels and their sizes stay as they were left for the next window', async () => {
    useEditorStore.setState({ isShapePanelOpen: false, isPropertyPanelOpen: true, isBottomPanelOpen: false });

    try {
        toggleShapePanel();
        togglePropertyPanel();
        toggleBottomPanel();
        setFileExplorerWidth(300, true);
        setBottomPanelHeight(320, true);
        const saved = loadPreferences();
        check(saved.isShapePanelOpen && !saved.isPropertyPanelOpen && saved.isBottomPanelOpen, 'open panels kept');
        check(saved.fileExplorerWidth === 300 && saved.bottomPanelHeight === 320, 'sizes kept');

        // Another open window shares the sizes but keeps its own panels open or closed.
        receivePreferences({ ...saved, isShapePanelOpen: false, fileExplorerWidth: 340 });
        const state = useEditorStore.getState();
        check(state.isShapePanelOpen && state.fileExplorerWidth === 340, 'own panels, shared sizes');
    } finally {
        useEditorStore.setState({ isShapePanelOpen: false, isPropertyPanelOpen: true, isBottomPanelOpen: false });
        setFileExplorerWidth(FILE_EXPLORER_WIDTH.default, true);
        setBottomPanelHeight(BOTTOM_PANEL_HEIGHT.default, true);
    }
});

tests.set('The shortcuts dialog finds shortcuts by action or key, and Esc clears the search', async () => {
    openHelp('shortcuts');
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
    root.render(createElement(HelpDialog));
    await settle();

    try {
        const input = container.querySelector('.shortcut-search input') as HTMLInputElement;
        const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
        const search = async (query: string) => {
            setValue.call(input, query);
            input.dispatchEvent(new Event('input', { bubbles: true }));
            await settle();
            return [...container.querySelectorAll('.shortcut-table tr td:first-child')].map((cell) => cell.textContent);
        };
        const allRows = container.querySelectorAll('.shortcut-table tr').length;
        check(document.activeElement === input && allRows === 46, `focused search over ${allRows} rows`);
        check((await search('복사')).join() === '복사, 잘라내기, 붙여넣기,선 스타일 복사, 붙여넣기,복사해서 옮기기,'
            + '파일 경로 복사 (아무것도 고르지 않았을 때)', 'by action');
        check((await search('ctrl+d')).join() === '복제', 'by key');
        check((await search('shift 휠')).join() === '가로로 화면 이동', 'by every word');
        check((await search('파일과 화면 격자')).join() === '격자 보이기·숨기기 (맞춤은 유지)', 'by group');
        check((await search('상자 추가 b')).join() === '상자 추가', 'the second key of a box');
        check((await search('아래 패널')).join() === '도형 패널, 속성 패널, 아래 패널 보이기·숨기기', 'panels');
        await search('없는 기능');
        check(container.querySelector('.empty-state')?.textContent === '‘없는 기능’에 맞는 단축키가 없습니다.', 'none');
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await settle();
        const rows = container.querySelectorAll('.shortcut-table tr').length;
        check(input.value === '' && rows === allRows && useEditorStore.getState().helpTopic === 'shortcuts', 'cleared');
    } finally {
        root.unmount();
        container.remove();
        closeHelp();
    }
});

tests.set('Pages save in order with their names and paper, and older files open as one page', async () => {
    const paper = { width: 500, height: 300, scale: 1, visible: true };
    const document: DiagramDocument = {
        summary: '파일의 개요',
        detail: '첫 줄\n둘째 줄',
        pages: [
            { id: 'p1', name: '클래스', diagram: parseDiagram(classSample) },
            { id: 'p2', name: 'TTC & "구성"', diagram: { ...parseDiagram(ttcSample), paper } },
            { id: 'p3', name: '빈 페이지', diagram: createEmptyDiagram() },
        ],
    };
    const text = serializeDocument(document);
    const file = JSON.parse(text);
    check(file.version === 13 && file.pages.length === 3 && !('nodes' in file), 'version 13 with pages');
    check(Object.keys(file).join() === 'about,format,version,summary,detail,pages', 'memo ahead of the pages');
    const read = parseDocument(text);
    check(read.pages.map((page) => `${page.id}:${page.name}`).join() === 'p1:클래스,p2:TTC & "구성",p3:빈 페이지', 'pages');
    check(read.pages.every((page, i) => serializeDiagram(page.diagram) === serializeDiagram(document.pages[i].diagram)),
        'page content');
    check(read.pages[1].diagram.paper?.width === 500 && !read.pages[0].diagram.paper, 'paper of each page');
    check(read.summary === document.summary && read.detail === document.detail, 'memo of the file');
    check(serializeDocument(read) === text, 'round trip');
    const bare = JSON.parse(serializeDocument({ ...document, ...EMPTY_MEMO }));
    check(!('summary' in bare) && !('detail' in bare), 'empty memo left out');

    const old = parseDocument(JSON.stringify({
        format: 'twin-turbo-diagrams', version: 3, page: { width: 100, height: 200, scale: 1 }, nodes: [], lines: [],
    }));
    check(old.pages.length === 1 && old.pages[0].name === '페이지 1', 'one page from version 3');
    check(old.pages[0].diagram.paper?.height === 200, 'paper from version 3');
    const older = parseDocument(JSON.stringify({
        format: 'twin-turbo-diagrams', version: 5,
        pages: [{ id: 'p', name: 'P', nodes: [{ id: 'm', type: 'box', memo: '예전 메모' }], lines: [] }],
    }));
    check(older.summary === '' && older.detail === '', 'no memo of the file before version 7');
    const [oneMemo] = older.pages[0].diagram.nodes;
    check(oneMemo.summary === '예전 메모' && oneMemo.detail === '', 'memo of version 5 as the summary');

    const repaired = parseDocument(text.replace('"id": "p2"', '"id": "p1"').replace('"name": "빈 페이지"', '"name": " "'));
    check(new Set(repaired.pages.map((page) => page.id)).size === 3, 'repeated page id replaced');
    check(repaired.pages[2].name === '페이지 3', 'blank page name');

    let error = '';

    try {
        parseDocument(JSON.stringify({ format: 'twin-turbo-diagrams', version: 4, pages: [] }));
    } catch (reason) {
        error = String(reason);
    }

    check(error.includes('페이지가 없는 파일'), 'no pages');
});

tests.set('Page commands are undoable, undo goes to the page of the change, and saving keeps every page', async () => {
    let saved = '';
    window.desktopApi = {
        saveFile: async ({ content }) => {
            saved = content;
            return { status: 'saved', path: 'C:/work/pages.ttd' };
        },
    } as Partial<Window['desktopApi']> as Window['desktopApi'];

    const classDiagram = parseDiagram(classSample);
    const ttcDiagram = parseDiagram(ttcSample);
    loadDocument(toDocument(classDiagram), 'C:/work/pages.ttd');
    const get = useEditorStore.getState;
    const first = get().pageId;
    deletePage(first);
    check(get().pages.length === 1 && !isDirty(get()), 'the last page stays');

    addPage();
    const second = get().pageId;
    check(get().pages.length === 2 && second !== first && get().pages[1].name === '페이지 2', 'added page');
    check(get().diagram.nodes.length === 0 && isDirty(get()), 'empty and dirty');
    commitDiagram(ttcDiagram);
    switchPage(first);
    check(get().diagram === classDiagram && getPages(get())[1].diagram === ttcDiagram, 'switched');
    check(get().past.length === 2, 'switching is not a step');

    undo();
    check(get().pageId === second && get().diagram.nodes.length === 0, 'undo on the page of the change');
    undo();
    check(get().pages.length === 1 && get().pageId === first && !isDirty(get()), 'undo adding');
    redo();
    redo();
    check(get().pageId === second && get().diagram === ttcDiagram, 'redo');

    renamePage(second, '  TTC  ');
    renamePage(second, '');
    check(get().pages[1].name === 'TTC' && get().past.length === 3, 'renamed once');
    duplicatePage(second);
    const copy = get().pageId;
    check(get().pages.map((page) => page.name).join() === '페이지 1,TTC,TTC 사본', 'duplicated after it');
    check(get().diagram === ttcDiagram, 'copy shown');
    movePage(copy, -1);
    movePage(copy, -5);
    check(get().pages.map((page) => page.name).join() === '페이지 1,TTC 사본,TTC', 'moved');
    switchPageBy(1);
    check(get().pageId === second, 'next page');
    switchPageBy(1);
    check(get().pageId === second, 'no page after the last');
    deletePage(second);
    check(get().pages.length === 2 && get().pageId === copy, 'deleted the active page');

    check(await saveDocument() && !isDirty(get()), 'saved');
    const read = parseDocument(saved);
    check(read.pages.map((page) => page.name).join() === '페이지 1,TTC 사본', 'saved pages');
    check(serializeDiagram(read.pages[1].diagram) === serializeDiagram(ttcDiagram), 'saved content');
    renamePage(copy, '구성');
    check(isDirty(get()), 'rename is a change');
    undo();
    check(!isDirty(get()), 'back to the saved pages');
    markSaved(getDocument(get()), 'C:/work/pages.ttd');
});

tests.set('Imports fill an empty page, add a page, or paste into the middle of the view', async () => {
    const source = createNode('box', { x: 1000, y: 1000 }, null);
    const target = { ...createNode('box', { x: 1200, y: 1000 }, null), link: `#${source.id}` };
    const outside = { ...createNode('box', { x: 1200, y: 1200 }, null), link: '#elsewhere' };
    const line = createLine({ nodeId: source.id, x: 0, y: 0 }, { nodeId: target.id, x: 0, y: 0 }, 'arrow');
    const imported = { nodes: [source, target, outside], lines: [line] };
    loadDocument(createDocument(), null);
    const get = useEditorStore.getState;
    useEditorStore.setState({ canvasSize: { width: 800, height: 600 } });

    // An empty page gives its place to the imported page, name and all.
    pastePage({ name: 'Rack', diagram: imported });
    check(get().pages.length === 1 && get().diagram === imported && get().pages[0].name === 'Rack', 'empty page');
    importPages([{ name: 'Class', diagram: parseDiagram(classSample) }]);
    check(get().pages.length === 2 && get().pages[1].name === 'Class' && get().pageId === get().pages[1].id,
        'new page');

    switchPage(get().pages[0].id);
    useEditorStore.setState({ viewport: { x: 0, y: 0, zoom: 1 } });
    pastePage({ name: 'Rack', diagram: imported });
    const { diagram, selection } = get();
    check(get().pages.length === 2 && diagram.nodes.length === 6 && diagram.lines.length === 2, 'pasted');
    const pasted = diagram.nodes.slice(3);
    check(selection.nodeIds.join() === pasted.map((node) => node.id).join(), 'pasted shapes selected');
    check(selection.lineIds.length === 1 && selection.lineIds[0] !== line.id, 'pasted line selected');
    check(pasted.every((node) => !imported.nodes.some((original) => original.id === node.id)), 'fresh ids');
    check(pasted[1].link === `#${pasted[0].id}` && pasted[2].link === '#elsewhere', 'links to the copies');
    const left = Math.min(...pasted.map((node) => node.x));
    const right = Math.max(...pasted.map((node) => node.x + node.width));
    const top = Math.min(...pasted.map((node) => node.y));
    const bottom = Math.max(...pasted.map((node) => node.y + node.height));
    check(Math.abs((left + right) / 2 - 400) <= 10 && Math.abs((top + bottom) / 2 - 300) <= 10, 'centered');
    check(left % 10 === source.x % 10, 'on the grid');
    undo();
    check(get().diagram === imported, 'undo paste');
});

tests.set('Imports bring several pages after the active page in one undo step', async () => {
    const get = useEditorStore.getState;
    const names = () => get().pages.map((page) => page.name).join();
    const sources = [
        { name: 'X', diagram: parseDiagram(classSample) },
        { name: 'Y', diagram: parseDiagram(ttcSample) },
    ];

    loadDocument(createDocument(parseDiagram(classSample)), null);
    renamePage(get().pageId, 'A');
    addPage();
    renamePage(get().pageId, 'B');
    switchPage(get().pages[0].id);
    importPages(sources);
    check(names() === 'A,X,Y,B' && get().pageId === get().pages[1].id, `added after the active page: ${names()}`);
    check(get().diagram === sources[0].diagram && get().pages[2].diagram === sources[1].diagram, 'page contents');
    undo();
    check(names() === 'A,B' && get().pageId === get().pages[0].id, `one undo step: ${names()}`);
    redo();
    check(names() === 'A,X,Y,B' && get().pageId === get().pages[1].id, `redo: ${names()}`);

    // An empty active page takes the first page, and the rest follow it.
    loadDocument(createDocument(), null);
    const emptyId = get().pageId;
    addPage();
    renamePage(get().pageId, 'Q');
    switchPage(emptyId);
    importPages(sources);
    check(names() === 'X,Y,Q' && get().pageId === emptyId && get().diagram === sources[0].diagram,
        `empty page replaced: ${names()}`);
    undo();
    check(names() === '페이지 1,Q' && get().diagram.nodes.length === 0, `undo: ${names()}`);
});

tests.set('Import reads Twin Turbo and draw.io files into the import dialog without opening them', async () => {
    let chosen: OpenedFile | null = null;
    window.desktopApi = {
        chooseImportFile: async () => chosen,
    } as Partial<Window['desktopApi']> as Window['desktopApi'];

    loadDocument(toDocument(parseDiagram(classSample)), 'C:/work/plan.ttd');
    const get = useEditorStore.getState;
    await importFile();
    check(get().importRequest === null, 'canceled');

    chosen = { path: 'C:/work/ttc.ttd', content: ttcSample };
    await importFile();
    const request = get().importRequest;
    check(request?.mode === 'import' && request.source.kind === 'ttd', 'Twin Turbo file');
    check(request.source.document.pages[0].name === 'TTC' && get().filePath === 'C:/work/plan.ttd', 'document kept');
    closeImportDialog();

    chosen = { path: 'C:/work/resources.DRAWIO', content: resources };
    await importFile();
    const drawio = get().importRequest;
    check(drawio?.source.kind === 'drawio' && drawio.source.pages.length === 2, 'draw.io pages by the extension');
    closeImportDialog();
});

tests.set('A link to a box on another page shows that page', async () => {
    const target = createNode('box', { x: 2000, y: 2000 }, null);
    const source = { ...createNode('box', { x: 0, y: 0 }, null), link: `#${target.id}` };
    const pages = [createPage('A', { nodes: [source], lines: [] }), createPage('B', { nodes: [target], lines: [] })];
    loadDocument({ ...EMPTY_MEMO, pages }, null);
    await openNodeLink(source.id);
    const state = useEditorStore.getState();
    check(state.pageId === pages[1].id && state.selection.nodeIds.join() === target.id, 'other page');
});

tests.set('Images of several pages ask for the pages, skip empty ones, and draw.io takes every page', async () => {
    const errors: string[] = [];
    const { api, requests } = stubExports(['png', 'png', 'pdf', 'svg', 'drawio'], errors);
    window.desktopApi = api as DesktopApi;

    const pages = [
        createPage('개요', imageDiagram()),
        createPage('빈 페이지'),
        createPage('세부/구성', parseDiagram(classSample)),
    ];
    loadDocument({ ...EMPTY_MEMO, pages }, 'C:/work/plan.ttd');
    const get = useEditorStore.getState;
    await exportDocument();
    check(get().exportTarget?.format === 'png' && !requests.length, 'asks for the pages');
    closeExportDialog();

    // The page dialog writes the export with the pages chosen there.
    for (const scope of ['all', 'all', 'page'] as const) {
        await exportDocument();
        const target = get().exportTarget!;
        closeExportDialog();
        await writeExport(target.format, scope);
    }

    await exportDocument();
    check(get().exportTarget === null && requests.length === 4 && !errors.length, 'four exports');
    check(requests.map((request) => request.format).join() === 'png,pdf,svg,drawio', 'formats');
    check(requests[0].pages.map((page) => page.name).join() === '개요,세부/구성', 'empty page skipped');
    check(requests[0].pages.every((page) => page.content instanceof Uint8Array), 'PNG images');
    check(requests[1].pages.length === 2 && requests[1].pages.every((page) => {
        return typeof page.content === 'string' && page.content.startsWith('<svg ');
    }), 'PDF pages');
    check(requests[2].pages.length === 1 && requests[2].pages[0].name === '개요', 'active page');
    const drawioPages = readDrawioPages(String(requests[3].pages[0].content));
    check(drawioPages.map((page) => page.name).join() === '개요,빈 페이지,세부/구성', 'draw.io pages');
    const model = await readPageModel(drawioPages[2]);
    check(importDrawio(model, IMPORT).diagram.nodes.length === pages[2].diagram.nodes.length, 'draw.io content');
});

/** A picture whose left half is red and right half blue. */
async function createTestPicture(width: number, height: number, name = 'shot.png'): Promise<File> {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#ff0000';
    context.fillRect(0, 0, width / 2, height);
    context.fillStyle = '#0000ff';
    context.fillRect(width / 2, 0, width / 2, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    return new File([blob!], name, { type: 'image/png' });
}

/** Stubs the files of documents and their pictures, by their full paths. */
function stubPictureFiles(files = new Map<string, Uint8Array>(), errors: string[] = []) {
    const toFull = (path: string, documentPath: string) => `${documentPath.replace(/\/[^/]*$/, '')}/${path}`;
    const store = (name: string, content: Uint8Array, documentPath: string): string => {
        const path = `${documentPath.replace(/^.*\/|\.ttd$/g, '')}.images/${name}`;
        files.set(toFull(path, documentPath), content);
        return path;
    };
    const saves: { path: string; content: string }[] = [];
    const asked: { path: string; isForPicture: boolean }[] = [];
    const answers: (string | null)[] = [];
    const api: Partial<DesktopApi> = {
        addPicture: async (_file, name, content, documentPath) => store(name, content, documentPath),
        copyPictures: async (paths, from, to) => paths.flatMap((path): [string, string][] => {
            const content = files.get(toFull(path, from));
            return content === undefined ? [] : [[path, store(path.split('/').pop()!, content, to)]];
        }),
        readPicture: async (path, documentPath, knownVersion) => {
            const content = files.get(toFull(path, documentPath));
            const version = String(content?.length);

            if (content === undefined)
                return { status: 'missing' };

            return version === knownVersion ? { status: 'unchanged' } : { status: 'read', content, version };
        },
        chooseSaveFile: async (path, isForPicture) => {
            asked.push({ path, isForPicture });
            return answers.shift() ?? null;
        },
        saveFile: async ({ path, content }) => {
            saves.push({ path, content });
            return { status: 'saved', path };
        },
        writeClipboardText: () => undefined,
        clearClipboardPicture: () => undefined,
        showError: async (message) => { errors.push(message); },
    };
    window.desktopApi = api as DesktopApi;
    return { files, saves, asked, answers, errors };
}

function toTransfer(...files: File[]): DataTransfer {
    const transfer = new DataTransfer();
    files.forEach((file) => transfer.items.add(file));
    return transfer;
}

/** Waits until a condition holds, for up to two seconds. */
async function waitFor(condition: () => boolean, message: string): Promise<void> {
    for (let attempt = 0; attempt < 100 && !condition(); attempt++)
        await new Promise((resolve) => setTimeout(resolve, 20));

    check(condition(), message);
}

const withPicture = (cell: GridCell, path: string, fit: PictureFit = 'contain'): GridCell => {
    return { ...cell, picture: { path, fit } };
};

tests.set('Files name pictures by their paths, in images and in the cells of boxes', async () => {
    const image = { ...createImage('a.images/shot.png', { width: 400, height: 200 }, { x: 0, y: 0 }), id: 'image' };
    const plain = box('plain', 0, 300);
    const titled = box('titled', 300, 300, 'titled-box');
    const nodes = [
        { ...image, summary: '첫 화면' },
        { ...plain, cells: [withPicture(plain.cells[0], 'icon.svg', 'cover')] },
        { ...titled, cells: [titled.cells[0], withPicture(titled.cells[1], 'a.images/shot.png')] },
    ];
    const text = serializeDiagram({ nodes, lines: [] });
    const [savedImage, savedPlain, savedTitled] = JSON.parse(text).pages[0].nodes;
    check(JSON.parse(text).version === 13, 'version');
    check(JSON.stringify(savedImage) === '{"id":"image","type":"image","image":"a.images/shot.png","x":0,"y":0,'
        + '"width":400,"height":200,"summary":"첫 화면"}', JSON.stringify(savedImage));
    check(savedPlain.image === 'icon.svg' && savedPlain.imageFit === 'cover', 'picture of a plain box');
    const [title, body] = savedTitled.cells;
    check(!('image' in title) && body.image === 'a.images/shot.png' && !('imageFit' in body), 'picture of a cell');
    check(serializeDiagram(parseDiagram(text)) === text, 'saved again');

    // A file may leave out the size and the picture of an image, and write text that an image does not have.
    const file = JSON.parse(text);
    file.pages[0].nodes = [
        { id: 'i', type: 'image', x: 0, y: 0, text: 'x', cells: [] },
        { id: 't', type: 'text', x: 0, y: 200, text: 'x', image: 'a.png' },
    ];
    const [bare, note] = parseDiagram(JSON.stringify(file)).nodes;
    check(bare.type === 'image' && bare.width === 160 && bare.height === 120, 'default size');
    check(bare.cells.length === 1 && getNodeName(bare) === '' && !bare.cells[0].picture, 'no picture');
    check(!note.cells[0].picture, 'no picture in a text');

    // A selection names an image by its file and a cell by its text and its picture.
    const source = { filePath: 'C:/a.ttd', page: { id: 'p', name: 'P' }, diagram: { nodes, lines: [] }, lineIds: [] };
    check(describeSelection({ ...source, nodeIds: ['image'] }).includes('- shot.png (사진, id: image)'), 'image name');
    const cellRange = { row: 1, column: 0, rowEnd: 2, columnEnd: 1 };
    const cells = describeSelection({ ...source, nodeIds: ['titled'], cellRange });
    check(cells.includes('칸 [1, 0]: 사진 a.images/shot.png'), 'cell with a picture ' + cells);
});

tests.set('Cells keep, share and lose pictures, and an image takes no cell styles', async () => {
    stubPictureFiles();
    const table = box('table', 0, 0, 'titled-box');
    const image = { ...createImage('b.png', { width: 100, height: 100 }, { x: 300, y: 0 }), id: 'image' };
    const cells = [createCell(0, 0, '이름'), withPicture(createCell(0, 1), 'a.png'), createCell(1, 0),
        withPicture(createCell(1, 1), 'c.png')];
    const nodes = [{ ...table, width: 200, height: 100, columnLines: [100], rowLines: [50], cells }, image];
    loadDocument(toDocument({ nodes, lines: [] }), 'C:/work/a.ttd');
    const get = useEditorStore.getState;
    const pictures = () => get().diagram.nodes[0].cells.map(({ picture }) => {
        return picture === undefined ? '-' : `${picture.path} ${picture.fit}`;
    }).join();

    setPictureFit('table', 'cover', { row: 0, column: 0, rowEnd: 1, columnEnd: 2 });
    check(pictures() === '-,a.png cover,-,c.png contain', 'fit ' + pictures());
    removeCellPictures('table', { row: 1, column: 0, rowEnd: 2, columnEnd: 2 });
    check(pictures() === '-,a.png cover,-,-', 'removed ' + pictures());
    undo();

    // Merged cells keep the first picture among them, and splitting leaves it in the first cell.
    selectCells('table', { row: 0, column: 0 }, { row: 0, column: 1 });
    mergeSelectedCells();
    check(pictures() === 'a.png cover,-,c.png contain', 'merged ' + pictures());
    splitSelectedCells();
    check(pictures() === 'a.png cover,-,-,c.png contain', 'split ' + pictures());

    // Delete clears the picture with the text.
    selectCells('table', { row: 0, column: 0 });
    deleteSelection();
    check(pictures() === '-,-,-,c.png contain' && get().diagram.nodes[0].cells[0].text === '', 'cleared');

    // Styles for a selection with an image go to the boxes only, and an image has no text to edit.
    const before = get().diagram.nodes[1];
    selectAll();
    toggleStyle('bold');
    setNodeFill(['table', 'image'], '#dae8fc');
    check(get().diagram.nodes[1].cells[0] === before.cells[0], 'image kept');
    check(getTargetCells(get().diagram, get().selection).length === 4, 'cells of the box only');
    startEditing('image');
    check(get().editingNodeId === null, 'no text editor');
});

tests.set('An image keeps the proportions of its picture when a corner is dragged', async () => {
    const image = { ...createImage('a.png', { width: 1920, height: 1080 }, { x: 100, y: 100 }), id: 'image' };
    check(image.width === 480 && image.height === 270, `starts smaller ${image.width}x${image.height}`);
    const small = createImage('a.png', { width: 60, height: 30 }, { x: 0, y: 0 });
    check(small.width === 60 && small.height === 30, 'small picture keeps its size');

    const size = { width: 1920, height: 1080 };
    const diagram = { nodes: [image], lines: [] };
    const resize = (handle: string, point: Point, symmetric = false, known: typeof size | null = size) => {
        const [{ x, y, width, height }] = resizeImage(diagram, 'image', handle, point, symmetric, known).nodes;
        return [x, y, width, height].join();
    };
    check(resize('se', { x: 740, y: 300 }) === '100,100,640,360', 'wider ' + resize('se', { x: 740, y: 300 }));
    check(resize('nw', { x: 340, y: 235 }) === '340,235,240,135', 'smaller ' + resize('nw', { x: 340, y: 235 }));
    check(resize('se', { x: 660, y: 100 }, true) === '20,55,640,360', 'centered');
    check(resize('se', { x: 0, y: 0 }) === '100,100,36,20', 'smallest ' + resize('se', { x: 0, y: 0 }));
    check(resize('se', { x: 740, y: 300 }, false, null) === '100,100,640,360', 'own proportions');

    // Only the corners have handles, and only while the image is selected alone.
    const viewport = { x: 0, y: 0, zoom: 1 };
    const handles = getResizeHandles(image, { nodeIds: ['image'], lineIds: [] }, viewport).map(([handle]) => handle);
    check(handles.join() === 'nw,ne,se,sw', 'handles ' + handles);
    check(getResizeHandles(image, { nodeIds: ['image', 'b'], lineIds: [] }, viewport).length === 0, 'none together');

    // A container grows to hold the image.
    const container = { ...box('box', 90, 90), width: 500, height: 300 };
    const inside = { nodes: [container, { ...image, parentId: 'box' }], lines: [] };
    const [grown] = resizeImage(inside, 'image', 'se', { x: 740, y: 460 }, false, size).nodes;
    check(getRight(grown) === 750 && getBottom(grown) === 470, `container ${getRight(grown)},${getBottom(grown)}`);
});

tests.set('Pasted and dropped pictures become images or fill a cell, beside a saved document', async () => {
    const { files, asked, answers, errors } = stubPictureFiles();
    const shot = await createTestPicture(200, 100);
    const icon = await createTestPicture(40, 40, 'icon.png');
    const titled = { ...box('titled', 100, 100, 'titled-box'), width: 200, height: 200 };
    const plain = { ...box('plain', 500, 100), height: 100 };
    const diagram = { nodes: [titled, plain], lines: [] };
    const { container, settle, close } = await openCanvas(diagram);
    const shortcuts = document.createElement('div');
    const root = createRoot(shortcuts);
    root.render(createElement(() => {
        useShortcuts();
        return createElement(FileDropOverlay);
    }));
    await settle();
    const get = useEditorStore.getState;
    const count = () => get().diagram.nodes.length;
    const press = (transfer: DataTransfer) => {
        document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true }));
    };
    const canvas = container.querySelector('.canvas')!;
    const origin = canvas.getBoundingClientRect();
    const send = (type: string, transfer: DataTransfer, { x, y }: Point, target: Element = canvas) => {
        const event = new DragEvent(type, {
            dataTransfer: transfer, bubbles: true, cancelable: true, clientX: origin.left + x, clientY: origin.top + y,
        });
        target.dispatchEvent(event);
        return event;
    };

    try {
        // A document without a file asks for one first, and giving none adds nothing.
        press(toTransfer(shot));
        await waitFor(() => asked.length === 1, 'asked for a file');
        await settle();
        check(asked[0].isForPicture && count() === 2 && files.size === 0, 'canceled');
        answers.push('C:/work/plan.ttd');
        setCanvasPointer({ x: 400, y: 400 });
        press(toTransfer(shot));
        await waitFor(() => count() === 3, 'pasted');
        const pasted = get().diagram.nodes[2];
        check(get().filePath === 'C:/work/plan.ttd' && files.has('C:/work/plan.images/shot.png'), 'kept beside');
        check(pasted.type === 'image' && pasted.cells[0].picture?.path === 'plan.images/shot.png', 'image');
        check([pasted.x, pasted.y, pasted.width, pasted.height].join() === '400,400,200,100', 'at the pointer');
        check(get().selection.nodeIds.join() === pasted.id, 'selected');
        await waitFor(() => container.querySelector('.node-image img.cell-picture') !== null, 'shown');
        const shown = container.querySelector('.node-image img')!.getBoundingClientRect();
        check(shown.width === 200 && shown.height === 100, `fills the image ${shown.width}x${shown.height}`);
        undo();

        // A selected cell takes the picture, and so does a box of one cell.
        selectCells('titled', { row: 1, column: 0 });
        press(toTransfer(shot));
        await waitFor(() => Boolean(get().diagram.nodes[0].cells[1].picture), 'cell filled');
        check(count() === 2 && !get().diagram.nodes[0].cells[0].picture, 'only that cell');
        check(get().diagram.nodes[0].width === 200 && get().diagram.nodes[0].height === 200, 'size kept');
        setSelection({ nodeIds: ['plain'], lineIds: [] });
        press(toTransfer(icon));
        await waitFor(() => get().diagram.nodes[1].cells[0].picture?.path === 'plan.images/icon.png', 'plain box');

        // Over the canvas, a picture marks the cell that takes it, and the overlay for files stays away.
        clearPictures();
        const over = send('dragover', toTransfer(shot), { x: 150, y: 250 });
        await settle();
        const highlight = container.querySelector('.overlay-highlight');
        check(over.defaultPrevented && shortcuts.querySelector('.file-drop-overlay') === null, 'taken by the canvas');
        check(highlight?.getAttribute('y') === '130' && highlight.getAttribute('height') === '170', 'cell marked');
        send('drop', toTransfer(shot), { x: 150, y: 250 });
        await waitFor(() => Boolean(get().diagram.nodes[0].cells[1].picture), 'dropped on the cell');
        check(container.querySelector('.overlay-highlight') === null, 'mark gone');

        // Away from the boxes, it becomes an image centered where it was dropped.
        send('drop', toTransfer(shot), { x: 500, y: 500 });
        await waitFor(() => count() === 3, 'dropped on the canvas');
        check(get().diagram.nodes[2].x === 400 && get().diagram.nodes[2].y === 450, 'centered');
        undo();

        // Several pictures become images in a row, inside the box where they were dropped.
        clearPictures();
        send('drop', toTransfer(shot, icon), { x: 200, y: 200 });
        await waitFor(() => count() === 4, 'several dropped');
        const [first, second] = get().diagram.nodes.slice(2);
        check(first.parentId === 'titled' && second.parentId === 'titled', 'in the box');
        check(second.x === getRight(first) + 20 && second.y === first.y, 'side by side');
        check(!get().diagram.nodes[0].cells.some((cell) => cell.picture), 'not in the cell');
        undo();

        // A file that is no picture is refused, and so is a drop outside the canvas.
        press(toTransfer(new File(['text'], 'fake.png', { type: 'image/png' })));
        await waitFor(() => errors.length === 1, 'refused');
        check(errors[0].includes('fake.png') && count() === 2, errors[0]);
        const outside = send('dragover', toTransfer(shot), { x: 0, y: 0 }, document.body);
        check(outside.defaultPrevented && outside.dataTransfer!.dropEffect === 'none', 'nothing outside the canvas');

        // Nothing is pasted behind an open dialog. Without a picture on the clipboard, the copied shapes paste.
        setSelection({ nodeIds: ['plain'], lineIds: [] });
        copySelection();
        const dialog = document.createElement('dialog');
        document.body.append(dialog);
        dialog.showModal();
        press(toTransfer());
        check(count() === 2, 'nothing behind a dialog');
        dialog.remove();
        press(toTransfer());
        check(count() === 3 && get().diagram.nodes[2].type === 'box', 'shapes pasted');
    } finally {
        root.unmount();
        close();
        setCanvasPointer(null);
    }

    function clearPictures(): void {
        removeCellPictures('titled');
        removeCellPictures('plain');
    }
});

tests.set('Pictures follow the document, copied shapes and imported pages to another folder', async () => {
    const content = new Uint8Array(await (await createTestPicture(40, 20)).arrayBuffer());
    const { files, saves, answers, asked } = stubPictureFiles(new Map([['C:/work/a.images/shot.png', content]]));
    const plain = box('plain', 0, 300);
    const image = { ...createImage('a.images/shot.png', { width: 40, height: 20 }, { x: 0, y: 0 }), id: 'image' };
    const lost = { ...plain, id: 'lost', cells: [withPicture(plain.cells[0], 'gone.png')] };
    const diagram = { nodes: [image, plain, lost], lines: [] };
    const other = createPage('다른 페이지', createEmptyDiagram());
    const get = useEditorStore.getState;
    const pathOf = (id: string) => get().diagram.nodes.find((node) => node.id === id)?.cells[0].picture?.path;
    loadDocument({ ...EMPTY_MEMO, pages: [...toDocument(diagram).pages, other] }, 'C:/work/a.ttd');
    setNodeFill(['plain'], '#dae8fc');

    // A copy in the same folder shares the pictures.
    answers.push('C:/work/b.ttd');
    check(await saveDocument(true) && pathOf('image') === 'a.images/shot.png' && files.size === 1, 'same folder');

    // A copy in another folder has its own. Undo keeps the new paths, and nothing is left to save.
    setSelection({ nodeIds: ['image'], lineIds: [] });
    copySelection();
    answers.push('D:/share/c.ttd');
    check(await saveDocument(true) && !isDirty(get()), 'saved as another file');
    check(saves.at(-1)!.path === 'D:/share/c.ttd' && saves.at(-1)!.content.includes('"c.images/shot.png"'), 'saved');
    check(files.has('D:/share/c.images/shot.png') && pathOf('image') === 'c.images/shot.png', 'copied');
    check(pathOf('lost') === 'gone.png', 'a missing picture keeps its path');
    undo();
    check(pathOf('image') === 'c.images/shot.png' && get().diagram.nodes[1].cells[0].fill === '#ffffff', 'undone');
    redo();
    check(!isDirty(get()), 'saved state again');

    // Shapes copied from a document in another folder bring their pictures.
    loadDocument(createDocument(), 'C:/notes/d.ttd');
    await paste(null);
    const [pasted] = get().diagram.nodes;
    check(pasted.cells[0].picture?.path === 'd.images/shot.png' && files.has('C:/notes/d.images/shot.png'), 'pasted');

    // Pages of another file bring theirs, for which a document without a file needs one.
    const pages = [{ name: 'A', diagram }];
    loadDocument(createDocument(), null);
    check(await bringPagePictures(pages, 'C:/work/a.ttd') === null && asked.at(-1)!.isForPicture, 'canceled');
    answers.push('C:/notes/e.ttd');
    const brought = await bringPagePictures(pages, 'C:/work/a.ttd');
    check(brought?.[0].diagram.nodes[0].cells[0].picture?.path === 'e.images/shot.png', 'imported');
    check(diagram.nodes[0] === image, 'source kept');
    const plainPages = [{ name: 'B', diagram: { nodes: [plain], lines: [] } }];
    check(await bringPagePictures(plainPages, 'C:/x/f.ttd') === plainPages, 'nothing to bring');
});

tests.set('Exports hold the pictures, and draw.io keeps them in their shapes', async () => {
    const content = new Uint8Array(await (await createTestPicture(200, 100)).arrayBuffer());
    const files = new Map([['C:/work/a.images/shot.png', content]]);
    const { errors } = stubPictureFiles(files);
    const path = 'a.images/shot.png';
    const square = (id: string, x: number, fit: PictureFit, picture = path): DiagramNode => {
        const node = { ...box(id, x, 0), width: 102, height: 102 };
        return { ...node, cells: [withPicture(node.cells[0], picture, fit)] };
    };
    const titled = { ...box('titled', 700, 0, 'titled-box'), width: 100, height: 130 };
    const nodes: DiagramNode[] = [
        { ...createImage(path, { width: 200, height: 100 }, { x: 0, y: 0 }), id: 'image' },
        square('contain', 220, 'contain'),
        square('cover', 340, 'cover'),
        square('lost', 460, 'contain', 'gone.png'),
        { ...titled, cells: [titled.cells[0], withPicture(titled.cells[1], path)] },
    ];
    const diagram = { nodes, lines: [] };
    loadDocument(toDocument(diagram), 'C:/work/a.ttd');
    const pictures = await embedPictures(nodes);
    check(pictures.size === 1 && pictures.get(path)!.address.startsWith('data:image/png;base64,'), 'embedded');

    const drawn = drawDiagram(diagram, pictures)!;
    const png = await toPng(drawn);
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(png)], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    // The image has a margin of 20 pixels and two pixels for each one of the canvas.
    const colorAt = (x: number, y: number) => {
        return [...context.getImageData((x + 20) * 2, (y + 20) * 2, 1, 1).data.slice(0, 3)].join();
    };
    check(colorAt(2, 2) === '255,0,0' && colorAt(198, 98) === '0,0,255', 'image reaches its corners');
    check(colorAt(230, 50) === '255,0,0' && colorAt(312, 50) === '0,0,255', 'whole picture');
    check(colorAt(230, 10) === '255,255,255', 'space above it ' + colorAt(230, 10));
    check(colorAt(345, 5) === '255,0,0' && colorAt(437, 97) === '0,0,255', 'covers its cell');
    check(colorAt(510, 50) === '243,244,246', 'missing picture ' + colorAt(510, 50));

    // The styles of draw.io end at a semicolon, so the address of a picture has none.
    const text = exportDrawio([{ name: 'A', diagram }], pictures);
    const model = await read(text);
    const styleOf = (id: string) => {
        const cell = model.querySelector(`[id="${id}"]`)!;
        return (cell.querySelector('mxCell') ?? cell).getAttribute('style')!;
    };
    check(/^shape=image;.*image=data:image\/png,[^;]+;$/.test(styleOf('image')), 'draw.io image');
    check(styleOf('contain').includes('shape=label;') && styleOf('contain').includes('imageWidth=102;imageHeight=51;'),
        'draw.io label');
    check(styleOf('titled-cell-1-0').includes('image=data:image/png,'), 'draw.io cell');
    check(!styleOf('lost').includes('image='), 'missing picture has no address');

    // Coming back, the shapes are boxes without their pictures, which the import tells.
    const back = importDrawio(model, IMPORT);
    const types = back.diagram.nodes.map((node) => `${node.type}${node.cells.length}`).join();
    check(types === 'box1,box1,box1,box1,box2', 'boxes ' + types);
    check(back.diagram.nodes.every((node) => node.cells.every((cell) => !cell.picture)), 'no pictures');
    check(back.changes.get('unsupportedShapes') === 4, 'told ' + back.changes.get('unsupportedShapes'));

    // A picture that appears or changes shows after a refresh.
    files.set('C:/work/gone.png', content);
    await refreshPictures();
    check((await embedPictures(nodes)).size === 2 && errors.length === 0, 'found again');
});

tests.set('Selected lines change length together by the end of one of them', async () => {
    const free = (id: string, x1: number, y1: number, x2: number, y2: number) => {
        return { ...createLine({ nodeId: null, x: x1, y: y1 }, { nodeId: null, x: x2, y: y2 }, 'none'), id };
    };
    const attached: DiagramLine = {
        ...createLine({ nodeId: null, x: 100, y: 220 }, { nodeId: 'a', x: 300, y: 220, side: 'left' }, 'none'),
        id: 'attached',
    };
    const diagram: Diagram = {
        nodes: [box('a', 300, 200)],
        lines: [
            free('long', 100, 50, 300, 50), free('backward', 300, 80, 100, 80), free('short', 240, 110, 280, 110),
            free('vertical', 50, 50, 50, 300), free('bent', 100, 150, 300, 170), free('other', 100, 140, 300, 140),
            attached,
        ],
    };
    const ids = ['long', 'backward', 'short', 'vertical', 'bent', 'attached'];
    loadDocument(toDocument(diagram), null);
    setViewport({ x: 0, y: 0, zoom: 1 });
    const container = document.createElement('div');
    container.style.cssText = 'position: fixed; top: 0; left: 0; width: 700px; height: 500px';
    document.body.append(container);
    const root = createRoot(container);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
    root.render(createElement(Canvas));
    await settle();

    const canvas = container.querySelector<HTMLElement>('.canvas')!;
    // Pointers of scripted events do not exist, so they cannot be captured.
    canvas.setPointerCapture = () => undefined;
    const drag = async (...points: Point[]) => {
        const send = (type: string, { x, y }: Point) => canvas.dispatchEvent(new PointerEvent(type, {
            bubbles: true, cancelable: true, pointerId: 1, clientX: x, clientY: y,
        }));
        send('pointerdown', points[0]);
        points.slice(1).forEach((point) => send('pointermove', point));
        send('pointerup', points[points.length - 1]);
        await settle();
    };
    const format = (id: string) => {
        const { start, end } = useEditorStore.getState().diagram.lines.find((line) => line.id === id)!;
        return `${start.x},${start.y} ${end.x},${end.y}`;
    };
    const checkUnchanged = (names: string[], label: string) => {
        for (const id of names) {
            const { start, end } = diagram.lines.find((line) => line.id === id)!;
            check(format(id) === `${start.x},${start.y} ${end.x},${end.y}`, `${label} ${id} ${format(id)}`);
        }
    };

    try {
        // The right ends move together whichever way the lines were drawn, and stay on their lines.
        setSelection({ nodeIds: [], lineIds: ids });
        await settle();
        await drag({ x: 300, y: 50 }, { x: 341, y: 63 });
        check(format('long') === '100,50 340,50', 'dragged ' + format('long'));
        check(format('backward') === '340,80 100,80', 'drawn backward ' + format('backward'));
        check(format('short') === '240,110 320,110', 'another length ' + format('short'));
        checkUnchanged(['vertical', 'bent', 'other', 'attached'], 'left alone');
        check(useEditorStore.getState().selection.lineIds.length === ids.length, 'still selected');
        undo();
        checkUnchanged(ids, 'one step to undo');

        // The free left end of a line that is attached on the right moves too.
        setSelection({ nodeIds: [], lineIds: ids });
        await settle();
        await drag({ x: 100, y: 50 }, { x: 80, y: 50 });
        check(format('backward') === '300,80 80,80' && format('short') === '220,110 280,110', 'left ends');
        check(format('attached').startsWith('80,220'), 'attached on the other side ' + format('attached'));
        undo();

        // A short line stops at one grid step, and gets its length back when the pointer returns.
        setSelection({ nodeIds: [], lineIds: ids });
        await settle();
        await drag({ x: 300, y: 50 }, { x: 200, y: 50 });
        check(format('long') === '100,50 200,50' && format('short') === '240,110 250,110', 'stops ' + format('short'));
        undo();
        setSelection({ nodeIds: [], lineIds: ids });
        await settle();
        await drag({ x: 300, y: 50 }, { x: 200, y: 50 }, { x: 300, y: 50 });
        checkUnchanged(ids, 'back again');

        // With one line, or with no other line along the same axis, the end still moves freely.
        for (const lineIds of [['long'], ['long', 'vertical']]) {
            setSelection({ nodeIds: [], lineIds });
            await settle();
            await drag({ x: 300, y: 50 }, { x: 340, y: 20 });
            check(format('long') === '100,50 340,20', 'moves freely ' + format('long'));
            undo();
        }

        const resize = getLineResize(diagram, ['vertical', 'long'], 'vertical', 'end');
        check(resize === null, 'no other vertical line');
        const columns = { nodes: [], lines: [free('p', 0, 0, 0, 100), free('q', 40, 90, 40, 20)] };
        const lengthened = resizeLines(columns, getLineResize(columns, ['p', 'q'], 'p', 'end')!, { x: 70, y: 130 });
        check(lengthened.lines[0].end.y === 130 && lengthened.lines[1].start.y === 120, 'vertical lines');
    } finally {
        root.unmount();
        container.remove();
    }
});

tests.set('A text that follows its text keeps the place that it is aligned to', async () => {
    const created = createNode('text', { x: 300, y: 100 }, null);
    const cells = [{ ...created.cells[0], text: 'Name' }];
    const text = { ...created, id: 't', cells, ...measureTextNode(cells[0]) };
    const get = () => useEditorStore.getState().diagram.nodes[0];
    const places = { left: () => get().x, center: () => getCenter(get()).x, right: () => getRight(get()) };
    const container = document.createElement('div');
    container.style.cssText = 'position: fixed; top: 0; left: 0; width: 700px; height: 500px';
    document.body.append(container);
    const root = createRoot(container);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
    root.render(createElement(Canvas));

    try {
        for (const align of ['left', 'center', 'right'] as const) {
            loadDocument(toDocument({ nodes: [text], lines: [] }), null);
            setViewport({ x: 0, y: 0, zoom: 1 });
            setSelection({ nodeIds: ['t'], lineIds: [] });
            setTextAlign(align);
            check(get().x === 300, align + ' alone moves nothing');
            const place = places[align]();
            const isKept = (value: number) => Math.abs(value - place) <= 0.5;

            // The open editor widens the same way as the text does.
            startEditing('t', { row: 0, column: 0 });
            await settle();
            const editor = container.querySelector('.text-editor')!;
            const width = editor.getBoundingClientRect().width;
            document.execCommand('insertText', false, 'A much longer name than before');
            const rect = editor.getBoundingClientRect();
            const shown = align === 'left' ? rect.left : align === 'right' ? rect.right : (rect.left + rect.right) / 2;
            check(rect.width > width && Math.abs(shown - place) <= 1, `${align} editor ${shown} ${place}`);

            commitNodeText('t', { row: 0, column: 0 }, [piece('A much longer name than before')]);
            check(get().width > text.width && isKept(places[align]()), `${align} longer ${places[align]()} ${place}`);
            check(get().height === text.height && get().y === 100, 'one line');
            commitNodeText('t', { row: 0, column: 0 }, [piece('Two\nlines')]);
            check(get().height > text.height && get().y === 100 && isKept(places[align]()), align + ' line break');
            setFontSize(28);
            check(isKept(places[align]()), align + ' larger font');
            setFontSize(14);
            commitNodeText('t', { row: 0, column: 0 }, [piece('Name')]);
            check(get().x === 300 && get().width === text.width, align + ' back in place ' + get().x);
        }
    } finally {
        root.unmount();
        container.remove();
    }
});

tests.set('Double lines draw two strokes, save and round-trip through draw.io', async () => {
    const line = (id: string, y: number, marker: LineMarker, patch: Partial<DiagramLine> = {}): DiagramLine => ({
        ...createLine({ nodeId: null, x: 40, y }, { nodeId: null, x: 340, y }, marker), id, double: true, ...patch,
    });
    const diagram: Diagram = {
        nodes: [box('a', 40, 400), box('b', 300, 500)],
        lines: [
            line('plain', 40, 'none'), line('dashed', 80, 'none', { dashed: true }), line('arrow', 120, 'arrow'),
            line('triangle', 160, 'hollow-triangle'), line('diamond', 200, 'diamond'), line('circle', 240, 'circle'),
            { ...link('bent', 'a', 'right', 'b', 'top'), double: true, endMarker: 'none' },
            line('single', 280, 'none', { double: false }),
        ],
    };
    const strokes = (id: string) => {
        const item = diagram.lines.find((candidate) => candidate.id === id)!;
        return getLineShape(item, routeLine(item, buildNodeMap(diagram))).strokes.map(formatRoute).join(' | ');
    };
    check(strokes('single') === '40,280 340,280', 'single ' + strokes('single'));
    check(strokes('plain') === '40,38 340,38 | 40,42 340,42', 'plain ' + strokes('plain'));
    check(strokes('bent') === '160,418 362,418 362,500 | 160,422 358,422 358,500', 'corner ' + strokes('bent'));
    // The strokes end on the outlines of the markers.
    check(strokes('arrow').startsWith('40,118 336,118'), 'arrow ' + strokes('arrow'));
    check(strokes('triangle').startsWith('40,158 320,158'), 'triangle ' + strokes('triangle'));
    const [, tail] = getLineShape(diagram.lines[4], routeLine(diagram.lines[4], new Map())).strokes[0];
    check(Math.abs(tail.x - (340 - 24 + 2 * 12 / 9)) < 0.01, 'diamond ' + tail.x);

    const svg = readSvg(drawDiagram(diagram)!.toSvg());
    check(svg.querySelectorAll('polyline').length === 15, 'image ' + svg.querySelectorAll('polyline').length);
    check(svg.querySelectorAll('polyline[stroke-dasharray]').length === 2, 'both strokes dashed');

    const text = serializeDiagram(diagram);
    check(text.match(/"double": true/g)?.length === 7, 'saved');
    check(serializeDiagram(parseDiagram(text)) === text, 'read back');

    const model = await roundTrip(diagram);
    const styleOf = (id: string) => model.querySelector(`[id="${id}"]`)!.getAttribute('style')!;
    check(styleOf('plain').includes('shape=link;'), 'draw.io link');
    check(!styleOf('arrow').includes('shape=link') && styleOf('arrow').includes('ttdDouble=1;'), 'markers stay');

    // A link that draw.io drew names no arrowheads.
    const edge = model.querySelector('[id="plain"]')!;
    edge.setAttribute('style', 'shape=link;html=1;');
    const drawn = importDrawio(model, IMPORT).diagram.lines.find(({ id }) => id === 'plain')!;
    check(drawn.double && drawn.endMarker === 'none', 'link from draw.io');
});

tests.set('Block arrows point four ways, take lines on their outline and round-trip through draw.io', async () => {
    const turned = (id: string, x: number, rotation: number): DiagramNode => {
        const node = { ...figure(id, 'arrow', x, 0), arrow: { rotation } };
        return rotation === 180 ? node : { ...node, width: 60, height: 120 };
    };
    const nodes = [
        figure('right', 'arrow', 0, 0), turned('left', 200, 180), turned('down', 400, 90), turned('up', 600, 270),
        box('a', 0, 300), box('b', 600, 300),
    ];
    const outline = (node: DiagramNode) => String(getFigureOutline(node).attributes.points);
    check(outline(nodes[0]) === '0.5,12.5 90.5,12.5 90.5,1.21 119.29,30 90.5,58.79 90.5,47.5 0.5,47.5',
        'right ' + outline(nodes[0]));
    // Each arrow reaches its tip and stays inside its node.
    const tips = { right: [120, 30], left: [0, 30], down: [30, 120], up: [30, 0] };

    for (const [index, id] of (['right', 'left', 'down', 'up'] as const).entries()) {
        const points = outline(nodes[index]).split(' ').map((point) => point.split(',').map(Number));
        const [x, y] = tips[id];
        check(points.some((point) => Math.hypot(point[0] - x, point[1] - y) < 0.8), id + ' tip');
        check(points.every((point) => point[0] > 0 && point[1] > 0 && point[0] < nodes[index].width
            && point[1] < nodes[index].height), id + ' inside');
    }

    // Lines from the sides of the shaft start on it, and not on the rectangle around the arrow.
    const lines = [
        link('fixed', 'right', 'bottom', 'a', 'top'), link('auto', 'right', undefined, 'a', undefined),
        link('tip', 'right', 'right', 'left', 'left'), link('upright', 'up', 'right', 'b', 'right'),
        { ...link('slanted', 'right', undefined, 'b', undefined), straight: true },
    ];
    const diagram: Diagram = { nodes, lines };
    const nodeMap = buildNodeMap(diagram);
    const route = (id: string) => routeLine(diagram.lines.find((line) => line.id === id)!, nodeMap);
    check(formatRoute(route('fixed')) === '60,48 60,300', 'fixed ' + formatRoute(route('fixed')));
    check(formatRoute(route('auto')) === '60,48 60,300', 'automatic ' + formatRoute(route('auto')));
    check(formatRoute(route('tip')) === '120,30 200,30', 'tip ' + formatRoute(route('tip')));
    check(route('upright')[0].x === 648 && route('upright')[0].y === 60, 'upright ' + formatRoute(route('upright')));
    // The slanted line leaves through the head, whose lower edge runs at 45 degrees to the tip.
    const [exit] = route('slanted');
    check(exit.x > 90 && Math.abs(120 - exit.x - (exit.y - 30)) < 0.001, 'slanted ' + formatRoute(route('slanted')));

    const text = serializeDiagram(diagram);
    const saved = JSON.parse(text).pages[0].nodes as { type: string; arrow?: { rotation: number } }[];
    check(saved.slice(0, 4).map(({ type, arrow }) => `${type} ${arrow?.rotation}`).join()
        === 'arrow undefined,arrow 180,arrow 90,arrow 270', 'saved');
    check(serializeDiagram(parseDiagram(text)) === text, 'read back');
    const model = await roundTrip(diagram);
    const style = model.querySelector('[id="down"] mxCell')!.getAttribute('style')!;
    check(style.includes('shape=singleArrow;direction=south;') && style.includes('arrowSize=0.25;'), style);

    // draw.io measures the connection points of its own arrows as if they pointed east.
    const cell = model.querySelector('[id="up"] mxCell')!;
    cell.setAttribute('style', 'shape=singleArrow;direction=north;');
    model.querySelector('[id="upright"]')!.setAttribute('style', 'exitX=1;exitY=0.5;entryX=1;entryY=0.5;');
    const drawn = importDrawio(model, IMPORT).diagram;
    check(drawn.nodes.find(({ id }) => id === 'up')!.arrow?.rotation === 270, 'direction from draw.io');
    check(drawn.lines.find(({ id }) => id === 'upright')!.start.side === 'top', 'tip from draw.io');

    // Turning an arrow keeps its middle, and turning it back restores it.
    const get = () => useEditorStore.getState().diagram.nodes[0];
    const format = () => `${get().arrow?.rotation} ${get().x},${get().y} ${get().width}x${get().height}`;
    loadDocument(toDocument({ nodes: [figure('t', 'arrow', 100, 100), box('a', 400, 100)], lines: [] }), null);
    setSelection({ nodeIds: ['t', 'a'], lineIds: [] });
    setArrowRotation(90);
    check(format() === '90 130,70 60x120', 'turned ' + format());
    check(useEditorStore.getState().diagram.nodes[1].arrow === undefined, 'boxes have no angle');
    setArrowRotation(270);
    check(format() === '270 130,70 60x120', 'flipped ' + format());
    setArrowRotation(0);
    check(format() === 'undefined 100,100 120x60', 'turned back ' + format());
    undo();
    check(format() === '270 130,70 60x120', 'one step to undo');
    insertPaletteItem('arrow', { x: 600, y: 400 });
    check(useEditorStore.getState().diagram.nodes.at(-1)!.type === 'arrow', 'added from the panel');
});

tests.set('Block arrows turn to any angle and change shape by their handles', async () => {
    const arrow = { ...figure('t', 'arrow', 200, 200), width: 160 };
    const boxes = [box('a', 500, 210), box('b', 220, 450)];
    const lines = [link('tip', 't', 'right', 'a', 'left'), link('auto', 't', undefined, 'b', undefined)];
    const { container, drag, settle } = await openCanvas({ nodes: [arrow, ...boxes], lines });
    const get = () => useEditorStore.getState().diagram.nodes[0];
    const canvas = container.querySelector('.canvas') as HTMLElement;
    const at = (selector: string): Point => {
        const circle = canvas.querySelector(selector)!;
        return { x: Number(circle.getAttribute('cx')), y: Number(circle.getAttribute('cy')) };
    };
    const show = () => {
        const { length, breadth, head, shaft, rotation, center } = getArrowFrame(get());
        return [rotation, `${center.x},${center.y}`, `${length}x${breadth}`, Math.round(head * 100) / 100,
            Math.round(shaft * 100) / 100].join(' ');
    };

    try {
        setSelection({ nodeIds: ['t'], lineIds: [] });
        await settle();
        const shape = at('.overlay-shape-handle');
        check(shape.x === 330 && shape.y === 212, 'shape handle ' + JSON.stringify(shape));
        await drag(shape, { x: 280, y: 220 });
        check(show() === '0 280,230 160x60 80 20', 'reshaped ' + show());
        const { head, shaft } = get().arrow!;
        check(Math.abs(head! - 133.33) < 0.01 && Math.abs(shaft! - 33.33) < 0.01, 'shares ' + head + ' ' + shaft);
        undo();
        check(show() === '0 280,230 160x60 30 36' && get().arrow === undefined, 'one step to undo ' + show());

        // The handle above the arrow, dragged to its right, turns it by a quarter, and near one it stays there.
        setSelection({ nodeIds: ['t'], lineIds: [] });
        await settle();
        const turn = at('.overlay-turn-line ~ .overlay-handle');
        check(turn.x === 280 && turn.y === 166, 'turn handle ' + JSON.stringify(turn));
        await drag(turn, { x: 340, y: 231 });
        check(show() === '90 280,230 160x60 30 36' && get().width === 60 && get().height === 160, 'quarter ' + show());
        undo();
        setSelection({ nodeIds: ['t'], lineIds: [] });
        await settle();
        await drag(turn, { x: 280 + 58 * Math.sin(Math.PI / 6), y: 230 - 58 * Math.cos(Math.PI / 6) });
        check(show() === '30 280,230 160x60 30 36', 'any angle ' + show());
        const rect = get();
        check([rect.x, rect.y, rect.width, rect.height].every(Number.isInteger), 'whole pixels');
        check(rect.width >= 160 * Math.cos(Math.PI / 6) + 30 && rect.width < 171, 'rectangle around it ' + rect.width);
        check(findTopmostNodeAt(useEditorStore.getState().diagram, { x: rect.x + 5, y: rect.y + rect.height - 5 }) === null,
            'its corners are empty');

        // Lines follow the tip and the sides.
        const { diagram } = useEditorStore.getState();
        const nodeMap = buildNodeMap(diagram);
        const [tip] = routeLine(diagram.lines[0], nodeMap);
        check(Math.hypot(tip.x - (280 + 80 * Math.cos(Math.PI / 6)), tip.y - 270) < 0.01, 'tip ' + formatRoute([tip]));
        const auto = routeLine(diagram.lines[1], nodeMap);
        check(auto.every((point, index) => index === 0 || Math.abs(point.x - auto[index - 1].x) < 0.01
            || Math.abs(point.y - auto[index - 1].y) < 0.01), 'right angles ' + formatRoute(auto));
        check(Math.hypot(auto[0].x - 271, auto[0].y - (230 + 18 * Math.cos(Math.PI / 6))) < 0.01,
            'side ' + formatRoute(auto));

        const text = serializeDiagram(diagram);
        check(serializeDiagram(parseDiagram(text)) === text, 'read back');
        const model = await roundTrip(diagram);
        const style = model.querySelector('[id="t"] mxCell')!.getAttribute('style')!;
        check(style.includes('shape=singleArrow;rotation=30;'), style);
        const geometry = model.querySelector('[id="t"] mxGeometry')!;
        check(geometry.getAttribute('width') === '160' && geometry.getAttribute('height') === '60', 'frame in draw.io');

        // A line that draw.io fixed to the tip of its own turned arrow stays on the tip.
        model.querySelector('[id="t"] mxCell')!.setAttribute('style', 'shape=singleArrow;rotation=90;arrowSize=0.5;');
        model.querySelector('[id="tip"]')!.setAttribute('style', 'exitX=1;exitY=0.5;entryX=0;entryY=0.5;');
        const drawn = importDrawio(model, IMPORT).diagram;
        const imported = getArrowFrame(drawn.nodes[0]);
        check(imported.rotation === 90 && Math.abs(imported.head - 80) < 0.01
            && Math.abs(imported.shaft - 18) < 0.01, 'draw.io shape');
        check(drawn.lines[0].start.side === 'bottom', 'draw.io tip ' + drawn.lines[0].start.side);

        // A handle of the turned frame moves its own side, and the opposite one stays.
        const tail = fromArrowOffset(getArrowFrame(get()), { x: -80, y: 0 });
        const end = fromArrowOffset(getArrowFrame(get()), { x: 80, y: 0 });
        setSelection({ nodeIds: ['t'], lineIds: [] });
        await settle();
        await drag(end, { x: end.x + 40 * Math.cos(Math.PI / 6), y: end.y + 20 });
        const longer = getArrowFrame(get());
        const newTail = fromArrowOffset(longer, { x: -longer.length / 2, y: 0 });
        check(longer.length === 200 && longer.breadth === 60, 'longer ' + show());
        check(Math.hypot(newTail.x - tail.x, newTail.y - tail.y) < 1, 'tail stays');

        // The panel sets the numbers.
        setArrowPart('head', 100);
        check(getArrowFrame(get()).head === 60, 'head ' + show());
        setArrowPart('shaft', 50);
        setArrowRotation(-45);
        check(getArrowFrame(get()).shaft === 30 && get().arrow!.rotation === 315, 'turned back past zero ' + show());
        resetArrowShapes();
        check(get().arrow!.head === undefined && get().arrow!.shaft === undefined, 'default shape');
        setArrowRotation(0);
        check(get().arrow === undefined && get().width === 200, 'plain again ' + show());
    } finally {
        container.remove();
    }

    // Files may name an angle alone, or the direction that arrows had before they turned freely.
    const node = { id: 'n', type: 'arrow', text: '', x: 0, y: 0, width: 120, height: 60 };
    const readArrow = (extra: object) => parseDiagram(JSON.stringify({
        format: 'twin-turbo-diagrams', version: 13, pages: [{ id: 'p', name: '', nodes: [{ ...node, ...extra }], lines: [] }],
    })).nodes[0];
    const slanted = getArrowFrame(readArrow({ arrow: { rotation: 20 } }));
    check(slanted.length === 120 && slanted.breadth === 60 && slanted.center.x === 60, 'angle alone');
    check(readArrow({ direction: 'up' }).arrow?.rotation === 270, 'earlier direction');
});

tests.set('A cell keeps its padding around its children until it is cleared', async () => {
    const world = { ...box('w', 100, 100, 'titled-box'), parentId: 'p', width: 200, height: 170 };
    const inside = (id: string, x: number, y: number): DiagramNode => {
        return { ...box(id, x, y), parentId: 'w', parentCell: { row: 1, column: 0 } };
    };
    const nodes = [
        { ...box('p', 80, 80), width: 240, height: 210 }, world, inside('a', 110, 140), inside('b', 130, 200),
    ];
    const get = (id: string) => useEditorStore.getState().diagram.nodes.find((node) => node.id === id)!;
    const show = (id: string) => `${get(id).x},${get(id).y} ${get(id).width}x${get(id).height}`;
    const { container, drag, settle, modifiers } = await openCanvas({ nodes, lines: [] });
    const select = async (id: string) => {
        setSelection({ nodeIds: [id], lineIds: [] });
        await settle();
    };

    try {
        // One direction alone fits the cell in that direction, and the title keeps its height.
        selectCells('w', { row: 1, column: 0 });
        setSelectedCellPadding({ paddingX: 30 });
        check(show('w') === '100,100 200x170' && show('a') === '130,140 120x40', 'left and right ' + show('w'));
        setSelectedCellPadding({ paddingY: 20 });
        check(show('w') === '100,100 200x170' && show('a') === '130,150 120x40' && show('b') === '150,210 120x40',
            'top and bottom ' + show('w') + ' ' + show('a'));
        setSelectedCellPadding({ paddingX: 10 });
        check(show('w') === '100,100 160x170' && get('w').rowLines[0] === 30, 'shrinks ' + show('w'));
        check(get('w').cells[0].paddingX === undefined, 'only the selected cell');

        const text = serializeDiagram(useEditorStore.getState().diagram);
        check(text.includes('"paddingY": 20') && text.includes('"paddingX": 10'), 'saved');
        check(serializeDiagram(parseDiagram(text)) === text, 'read back');
        await roundTrip(useEditorStore.getState().diagram);

        // A child that moves stays where it was put, and the edges follow it both ways.
        await select('b');
        await drag({ x: 180, y: 230 }, { x: 220, y: 260 });
        check(show('b') === '170,240 120x40' && show('a') === '110,150 120x40', 'moved ' + show('b'));
        check(show('w') === '100,100 200x200', 'follows out ' + show('w'));
        await drag({ x: 220, y: 260 }, { x: 160, y: 230 });
        check(show('b') === '110,210 120x40' && show('w') === '100,100 140x170', 'follows back ' + show('w'));
        undo();
        check(show('w') === '100,100 200x200', 'one step to undo');
        redo();

        // The topmost child takes the title along.
        await select('a');
        await drag({ x: 170, y: 170 }, { x: 170, y: 160 });
        check(show('a') === '110,140 120x40' && show('w') === '100,90 140x180', 'title follows ' + show('w'));
        await drag({ x: 170, y: 160 }, { x: 170, y: 170 });
        check(show('w') === '100,100 140x170', 'title back ' + show('w'));

        // Taking a child out with Ctrl shrinks the cell, and so does deleting one.
        await select('b');
        modifiers.ctrlKey = true;
        await drag({ x: 170, y: 230 }, { x: 500, y: 430 });
        modifiers.ctrlKey = false;
        check(get('b').parentId === null && show('w') === '100,100 140x110', 'left ' + show('w'));
        await drag({ x: get('b').x + 30, y: get('b').y + 20 }, { x: 105, y: 195 });
        check(get('b').parentId === 'w' && get('w').height >= 110, 'back in ' + show('w'));
        await select('b');
        deleteSelection();
        check(show('w') === '100,100 140x110', 'deleted ' + show('w'));

        // A handle of the box gives way to the padding.
        await select('w');
        await drag({ x: 240, y: 155 }, { x: 300, y: 155 });
        check(show('w') === '100,100 140x110', 'handle ' + show('w'));

        // Cleared, the box stays as it is and no longer follows.
        selectCells('w', { row: 1, column: 0 });
        setSelectedCellPadding({ paddingX: null, paddingY: null });
        check(show('w') === '100,100 140x110' && !('paddingX' in get('w').cells[1]), 'cleared');
        await select('w');
        await drag({ x: 240, y: 155 }, { x: 300, y: 155 });
        check(show('w') === '100,100 200x110', 'free again ' + show('w'));
    } finally {
        container.remove();
    }

    // The next column keeps its width, and an outer box with a padding follows an inner one.
    const grid = {
        ...box('w', 40, 40), parentId: 'o', width: 300, height: 100, columnLines: [150],
        cells: [createCell(0, 0), createCell(0, 1, 'Text')],
    };
    const child = { ...box('a', 50, 50), parentId: 'w', parentCell: { row: 0, column: 0 }, width: 60 };
    loadDocument(toDocument({ nodes: [{ ...box('o', 0, 0), width: 400, height: 200 }, grid, child], lines: [] }), null);
    setSelection({ nodeIds: ['o'], lineIds: [] });
    setSelectedCellPadding({ paddingX: 20, paddingY: 20 });
    check(get('o').width === 340 && get('o').height === 140, 'outer ' + show('o'));
    selectCells('w', { row: 0, column: 0 });
    setSelectedCellPadding({ paddingX: 50 });
    check(get('w').columnLines[0] === 160 && get('w').width === 310, 'next column ' + show('w'));
    check(get('o').width === 350, 'outer follows ' + show('o'));

    // A new column takes the padding of the one beside it.
    const divided = insertGridLine(useEditorStore.getState().diagram, 'w', 'column', 0);
    check(divided.nodes.find(({ id }) => id === 'w')!.cells[0].paddingX === 50, 'new cell');
});

tests.set('A marquee takes what lies whole inside it, and with Ctrl what it only reaches into', async () => {
    const free = (id: string, x1: number, y1: number, x2: number, y2: number) => {
        return { ...createLine({ nodeId: null, x: x1, y: y1 }, { nodeId: null, x: x2, y: y2 }, 'none'), id };
    };
    const slanted = parseDiagram(serializeDiagram({
        nodes: [{ ...figure('s', 'arrow', 300, 200), width: 200, height: 40, arrow: { rotation: 45 } }], lines: [],
    })).nodes[0];
    const nodes = [box('a', 100, 100), box('far', 400, 40), slanted];
    const lines = [free('through', 60, 80, 260, 80), free('apart', 60, 400, 260, 400)];
    const { container, drag, modifiers } = await openCanvas({ nodes, lines });
    const show = () => {
        const { nodeIds, lineIds } = useEditorStore.getState().selection;
        return [...nodeIds, ...lineIds].join();
    };

    try {
        await drag({ x: 70, y: 70 }, { x: 110, y: 110 });
        check(show() === '', 'touched only ' + show());
        modifiers.ctrlKey = true;
        await drag({ x: 70, y: 70 }, { x: 110, y: 110 });
        check(show() === 'a,through', 'reached ' + show());
        // An edge that only meets the marquee, and the empty corner around a slanted arrow, do not count.
        await drag({ x: 70, y: 90 }, { x: 100, y: 200 });
        check(show() === '', 'beside ' + show());
        const corner = { x: slanted.x + slanted.width - 5, y: slanted.y + 5 };
        await drag(corner, { x: corner.x - 40, y: corner.y + 30 });
        check(show() === '', 'empty corner ' + show());
        await drag(corner, { x: corner.x - 100, y: corner.y + 90 });
        check(show() === 's', 'slanted arrow ' + show());
        modifiers.shiftKey = true;
        await drag({ x: 70, y: 90 }, { x: 110, y: 200 });
        check(show() === 's,a', 'added ' + show());
        modifiers.ctrlKey = false;
        modifiers.shiftKey = false;
        await drag({ x: 50, y: 60 }, { x: 270, y: 180 });
        check(show() === 'a,through', 'whole ' + show());
    } finally {
        container.remove();
    }
});

tests.set('New boxes take the padding of the preferences, which the dialog changes', async () => {
    const get = useEditorStore.getState;
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
    const add = (item: 'box' | 'titled-box' | 'ellipse') => {
        insertPaletteItem(item, { x: 1000 + get().diagram.nodes.length * 400, y: 1000 });
        return get().diagram.nodes.at(-1)!;
    };
    const show = (node: DiagramNode) => {
        return node.cells.map(({ paddingX, paddingY }) => `${paddingY ?? '-'}/${paddingX ?? '-'}`).join();
    };

    try {
        setBoxPaddingPreference({ paddingX: 20, paddingY: 20 });
        loadDocument(createDocument(), null);
        check(show(add('box')) === '20/20' && show(add('titled-box')) === '-/-,20/20', 'two steps at first');
        check(show(add('ellipse')) === '-/-', 'boxes only');

        root.render(createElement(PreferencesDialog));
        await settle();
        const fields = [...container.querySelectorAll<HTMLInputElement>('.number-row input')];
        check(fields.map((field) => field.value).join() === '2,2', 'shown ' + fields.map((field) => field.value).join());
        const type = async (field: HTMLInputElement, text: string) => {
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, text);
            field.dispatchEvent(new Event('input', { bubbles: true }));
            await settle();
            // The hidden window has no focus to lose, so the event is sent by hand.
            field.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
            await settle();
        };
        await type(fields[0], '3');
        await type(fields[1], '');
        check(loadPreferences().boxPaddingY === 30 && loadPreferences().boxPaddingX === null, 'saved');
        check(show(add('box')) === '30/-' && show(get().diagram.nodes[0]) === '20/20', 'only new boxes');
        [...container.querySelectorAll('button')].find((button) => button.textContent === '처음 값으로 되돌리기')!.click();
        await settle();
        check(loadPreferences().boxPaddingY === 20 && loadPreferences().boxPaddingX === 20, 'restored');
        localStorage.setItem('twin-turbo-diagrams.preferences', JSON.stringify({ boxPaddingX: 'wide' }));
        check(loadPreferences().boxPaddingX === 20 && loadPreferences().boxPaddingY === 20, 'damaged or missing');
    } finally {
        setBoxPaddingPreference({ paddingX: 20, paddingY: 20 });
        root.unmount();
        container.remove();
    }
});

tests.set('A padded box stays in place when its own lines, size or cells change, and takes drops where they fall', async () => {
    const padding = { paddingX: 20, paddingY: 20 };
    const inside = (id: string, x: number, column = 0): DiagramNode => {
        return { ...box(id, x, 20), parentId: 'p', parentCell: { row: 0, column } };
    };
    const pair = {
        ...box('p', 0, 0), width: 320, height: 80, columnLines: [160],
        cells: [{ ...createCell(0, 0), ...padding }, { ...createCell(0, 1), ...padding }],
    };
    const single = { ...box('p', 0, 0), width: 160, height: 80, cells: [{ ...createCell(0, 0), ...padding }] };
    const base: Diagram = { nodes: [pair, inside('a', 20), inside('b', 180, 1)], lines: [] };
    const show = ({ nodes }: Diagram, id: string) => {
        const { x, y, width, height } = nodes.find((node) => node.id === id)!;
        return `${x},${y} ${width}x${height}`;
    };
    const reframed = { reframedIds: new Set(['p']) };

    for (const x of [210, 110]) {
        const moved = keepPadding(moveGridLine(base, 'p', 'column', 0, x), base, reframed);
        check(show(moved, 'p') === '0,0 320x80' && show(moved, 'b') === '180,20 120x40', `line to ${x} ` + show(moved, 'p'));
    }

    const mode = { symmetric: false, proportional: true };
    const wide = keepPadding(resizeBox(base, 'p', 'e', { x: 520, y: 40 }, mode), base, reframed);
    check(show(wide, 'p') === '0,0 320x80', 'scaled ' + show(wide, 'p'));
    const inserted = keepPadding(insertGridLine(base, 'p', 'column', 1), base);
    check(show(inserted, 'p').startsWith('0,0 ') && show(inserted, 'a') === '20,20 120x40', 'inserted ' + show(inserted, 'p'));

    // An empty cell beside a kept one loses nothing to a line that does not move.
    const beside: Diagram = { nodes: [{ ...pair, cells: [pair.cells[0], createCell(0, 1)] }, inside('a', 20)], lines: [] };
    const pulled = keepPadding(moveGridLine(beside, 'p', 'column', 0, 210), beside, reframed);
    check(show(pulled, 'p') === '0,0 320x80', 'empty neighbor ' + show(pulled, 'p'));

    // A fixed line end stays where it is while a handle is dragged in vain.
    const start: LineEnd = { nodeId: 'p', x: 40, y: 80, cell: { row: 0, column: 0 }, side: 'bottom', position: 40 };
    const line = { ...createLine(start, { nodeId: null, x: 40, y: 200 }, 'none'), id: 'l' };
    const held: Diagram = { nodes: [single, inside('a', 20)], lines: [line] };

    for (const x of [120, 60, -50]) {
        const mode = { symmetric: false, proportional: false };
        const back = keepPadding(resizeBox(held, 'p', 'w', { x, y: 40 }, mode), held, reframed);
        check(show(back, 'p') === '0,0 160x80' && back.lines[0].start.position === 40, `end at ${back.lines[0].start.position}`);
    }

    // A second child stays where it is dropped, from outside or with Ctrl within the box, and the box grows around it.
    const { container, drag, modifiers, settle } = await openCanvas({
        nodes: [{ ...single, x: 100, y: 100 }, { ...inside('a', 120), y: 120 }, box('b', 400, 300)], lines: [],
    });
    const get = () => useEditorStore.getState().diagram;

    try {
        setSelection({ nodeIds: ['b'], lineIds: [] });
        await settle();
        await drag({ x: 420, y: 320 }, { x: 250, y: 110 });
        check(get().nodes.find(({ id }) => id === 'b')!.parentId === 'p', 'entered');
        check(show(get(), 'b') === '230,90 120x40' && show(get(), 'a') === '120,120 120x40', 'dropped ' + show(get(), 'b'));
        check(show(get(), 'p') === '100,70 270x110', 'grown ' + show(get(), 'p'));
        modifiers.ctrlKey = true;
        await drag({ x: 290, y: 105 }, { x: 290, y: 155 });
        check(show(get(), 'b') === '230,140 120x40' && show(get(), 'a') === '120,120 120x40', 'within ' + show(get(), 'b'));
        check(show(get(), 'p') === '100,100 270x100', 'follows ' + show(get(), 'p'));
    } finally {
        container.remove();
    }
});

tests.set('Lines go around block arrows, and draw.io edits to them survive', async () => {
    const arrow = (width: number, height: number, rotation = 0) => {
        return withArrowFrame({ ...figure('t', 'arrow', 0, 0) }, { center: { x: 0, y: 0 }, length: width, breadth: height, rotation });
    };
    const route = (node: DiagramNode, side: LineSide | undefined, target: DiagramNode, straight = false) => {
        return routeLine({ ...link('l', 't', side, target.id, undefined), straight }, buildNodeMap({ nodes: [node, target], lines: [] }));
    };

    for (const rotation of [30, 45, 60, 300]) {
        for (const side of LINE_SIDES) {
            const node = arrow(120, 60, rotation);
            const path = route(node, side, { ...box('b', 200, -20), width: 80 });
            check(!crossesArrow(path, node), `${rotation} ${side} ${formatRoute(path)}`);
        }
    }

    const wide = arrow(200, 120);
    const below = route(wide, 'bottom', { ...box('b', 200, 20), width: 80 });
    check(!crossesArrow(below, wide), 'head ' + formatRoute(below));
    const [exit] = route(arrow(200, 60, 45), undefined, { ...box('b', 30, -95), width: 40, height: 20 }, true);
    check(Math.hypot(exit.x, exit.y) > 10, 'starts on the outline ' + formatRoute([exit]));

    // The handles that start lines stand clear of the ones that resize the arrow.
    const viewport = { x: 0, y: 0, zoom: 1 };
    const selected = { nodeIds: ['t'], lineIds: [] };

    for (const rotation of [0, 30, 90]) {
        const node = arrow(120, 60, rotation);
        const resize = getResizeHandles(node, selected, viewport).map(([, point]) => point);
        const near = getConnectionHandlePoints(node, viewport).some(({ point }) => {
            return resize.some((other) => Math.hypot(point.x - other.x, point.y - other.y) < 14);
        });
        check(!near, 'handles at ' + rotation);
    }

    // Turning an arrow of odd proportions there and back leaves it in place.
    loadDocument(toDocument({ nodes: [{ ...figure('t', 'arrow', 100, 100), width: 130, height: 60 }, box('far', 40, 40)], lines: [] }), null);
    const before = useEditorStore.getState().diagram.nodes[0];
    setSelection(selected);
    setArrowRotation(90);
    setArrowRotation(0);
    const after = useEditorStore.getState().diagram.nodes[0];
    check(after.x === before.x && after.y === before.y, `back at ${after.x},${after.y}`);

    // A line connected anew in draw.io loses the side that the export noted.
    const diagram: Diagram = {
        nodes: [figure('t', 'arrow', 300, 40), box('b', 40, 40)], lines: [link('l', 'b', 'right', 't', 'right')],
    };
    const model = await roundTrip(diagram);
    const edge = model.querySelector('[id="l"]')!;
    edge.setAttribute('style', edge.getAttribute('style')!.replace('entryX=1;', 'entryX=0;').replace('entryPerimeter=0;', ''));
    check(importDrawio(model, IMPORT).diagram.lines[0].end.side === 'left', 'connected anew');
    model.querySelector('[id="t"] mxCell')!.setAttribute('style', 'shape=singleArrow;flipH=1;');
    check(importDrawio(model, IMPORT).diagram.nodes[0].arrow?.rotation === 180, 'flipped');

    // Nearly level lines of arrows stay level, a broad arrow keeps its default head, and columns their own padding.
    const body = { ...box('g', 40, 200, 'titled-box'), width: 200, columnLines: [100] };
    body.cells = [
        { ...body.cells[0], columnSpan: 2 }, { ...body.cells[1], paddingX: 20, paddingY: 20 },
        { ...body.cells[1], column: 1, paddingX: 50 },
    ];
    await roundTrip({
        nodes: [{ ...figure('t', 'arrow', 0, 0) }, { ...box('b', 300, 20), height: 60 },
            { ...figure('u', 'arrow', 400, 400), width: 300, height: 40, arrow: { rotation: 90 } }, body],
        lines: [link('l', 't', undefined, 'b', undefined)],
    });
});

tests.set('Keys stay in an open dialog, and number fields take back what was typed', async () => {
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
    const changes: string[] = [];

    function Editor() {
        useShortcuts();
        return createElement('div', null, createElement(PreferencesDialog), createElement('section', null,
            createElement(NumberField, {
                label: 'n', unit: '', value: null, onChange: (value) => changes.push(String(value)),
                onClear: () => changes.push('clear'),
            })));
    }

    loadDocument(toDocument({ nodes: [box('a', 40, 40)], lines: [] }), null);
    setSelection({ nodeIds: ['a'], lineIds: [] });
    root.render(createElement(Editor));
    await settle();

    try {
        for (const key of ['Backspace', 'Delete'])
            document.body.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true }));

        check(useEditorStore.getState().diagram.nodes.length === 1, 'the box behind the dialog stays');
        const press = async (input: Element, key: string) => {
            input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
            await settle();
            return useEditorStore.getState();
        };
        const type = async (input: HTMLInputElement, text: string) => {
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
            input.dispatchEvent(new Event('input', { bubbles: true }));
            await settle();
        };
        const leave = async (input: Element) => {
            input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
            await settle();
        };
        const input = container.querySelector<HTMLInputElement>('section input')!;
        await type(input, '12');
        await press(input, 'Escape');
        await leave(input);
        check(changes.length === 0 && input.value === '', 'taken back ' + changes.join());
        await leave(input);
        check(changes.length === 0, 'an untouched field changes nothing');
        await press(input, 'Delete');
        await leave(input);
        check(changes.join() === 'clear', 'cleared ' + changes.join());
    } finally {
        root.unmount();
        container.remove();
    }
});

tests.set('Padded boxes resize with their children, leave their containers alone and let several nodes go', async () => {
    const padding = { paddingX: 20, paddingY: 20 };
    const cell = { ...createCell(0, 0), ...padding };
    const sized = (id: string, x: number, y: number, width: number, height: number, parentId: string | null = null) => {
        return { ...box(id, x, y), width, height, parentId };
    };
    const show = ({ nodes }: Diagram, id: string) => {
        const { x, y, width, height } = nodes.find((node) => node.id === id)!;
        return `${x},${y} ${width}x${height}`;
    };
    const plain = { symmetric: false, proportional: false };
    const scaled = { symmetric: false, proportional: true };
    const resize = (base: Diagram, handle: string, x: number, ids: string[], mode = plain) => {
        return keepPadding(resizeBox(base, 'p', handle, { x, y: 0 }, mode, ids), base, { reframedIds: new Set(ids) });
    };
    const start: LineEnd = { nodeId: 'p', x: 140, y: 180, cell: { row: 0, column: 0 }, side: 'bottom', position: 40 };
    const line = { ...createLine(start, { nodeId: null, x: 140, y: 400 }, 'none'), id: 'l' };
    const padded = { ...sized('p', 100, 100, 160, 80), cells: [cell] };
    const base: Diagram = { nodes: [padded, sized('c', 120, 120, 120, 40, 'p')], lines: [line] };

    const both = resize(base, 'w', 60, ['p', 'c']);
    check(show(both, 'p') === '60,100 200x80' && show(both, 'c') === '80,120 160x40', 'both ' + show(both, 'p'));

    for (const x of [60, 200]) {
        const back = resize(base, 'w', x, ['p'], scaled);
        check(show(back, 'p') === '100,100 160x80' && back.lines[0].start.position === 40, 'scaled back ' + show(back, 'p'));
    }

    // The container of a box whose handle is dragged in vain keeps its size, and so do the boxes beside it.
    const outer = { ...sized('o', 0, 0, 400, 200), columnLines: [280], cells: [createCell(0, 0), createCell(0, 1)] };
    const nested: Diagram = {
        nodes: [outer, { ...padded, parentId: 'o', parentCell: { row: 0, column: 0 } }, base.nodes[1],
            { ...sized('s', 300, 60, 60, 40, 'o'), parentCell: { row: 0, column: 1 } }],
        lines: [],
    };
    const vain = resize(nested, 'e', 600, ['p']);
    check(show(vain, 'o') === '0,0 400x200' && show(vain, 's') === '300,60 60x40', 'container ' + show(vain, 'o'));

    // Nodes of two levels that leave together neither stretch the outer box nor slip from the pointer.
    const levels: Diagram = {
        nodes: [sized('o', 0, 0, 600, 300), sized('x', 20, 20, 100, 40, 'o'),
            { ...sized('p', 200, 100, 160, 140), parentId: 'o', cells: [cell] },
            sized('y', 220, 120, 120, 40, 'p'), sized('z', 220, 180, 120, 40, 'p')],
        lines: [],
    };
    const leavingIds = new Set(['x', 'y']);
    const left = keepPadding(moveItems(levels, ['x', 'y'], [], 1000, 0), levels, { leavingIds });
    check(show(left, 'o') === '0,0 600x300' && show(left, 'p') === '200,160 160x80', 'left ' + show(left, 'o') + show(left, 'p'));
    check(show(left, 'x') === '1020,20 100x40' && show(left, 'y') === '1220,120 120x40', 'under the pointer');

    // A merged box stays around the children that it took over.
    const pair: Diagram = {
        nodes: [padded, base.nodes[1], { ...sized('r', 260, 100, 160, 80), cells: [cell] }], lines: [],
    };
    const merged = keepPadding(mergeBoxes(pair, 'r', 'p'), pair);
    check(show(merged, 'c') === '120,120 120x40' && merged.nodes.find(({ id }) => id === 'r')!.x === 100, 'merged');
});

tests.set('Arrow lines keep clear of the head, and their sides follow an arrow turned in draw.io', async () => {
    const wide = { ...figure('t', 'arrow', 0, 0), width: 200, height: 120 };

    for (const [arrow, y] of [[wide, -50], [wide, -60], [figure('t', 'arrow', 0, 0), -50]] as const) {
        const target = box('b', arrow.width + 10, y);
        const path = routeLine(link('l', 't', undefined, 'b', undefined), buildNodeMap({ nodes: [arrow, target], lines: [] }));
        check(!crossesArrow(path, arrow), 'around the head ' + formatRoute(path));
    }

    const typed = withArrowFrame(figure('t', 'arrow', 0, 0), { rotation: 12.1 }).arrow!.rotation;
    check(typed === 12.1, 'rotation ' + typed);

    for (const rotation of [0, 45]) {
        const arrow = withArrowFrame(figure('t', 'arrow', 300, 300), { rotation });
        const tipSide: LineSide = 'right';
        const model = await roundTrip({ nodes: [arrow, box('b', 40, 40)], lines: [link('l', 'b', 'right', 't', tipSide)] });
        const shape = model.querySelector('[id="t"] mxCell')!;
        const style = shape.getAttribute('style')!.replace(/rotation=[^;]*;/, '');

        for (const turn of [90, 180]) {
            shape.setAttribute('style', `${style}rotation=${rotation + turn};`);
            const { nodes, lines } = importDrawio(model, IMPORT).diagram;
            const frame = getArrowFrame(nodes.find(({ id }) => id === 't')!);
            const tip = fromArrowOffset(frame, { x: frame.length / 2, y: 0 });
            const end = routeLine(lines[0], buildNodeMap({ nodes, lines })).at(-1)!;
            check(Math.hypot(end.x - tip.x, end.y - tip.y) < 0.01, `tip at ${rotation + turn}: ${formatRoute([end, tip])}`);
        }
    }
});

tests.set('Random edits of nested padded boxes always leave every padding exact', async () => {
    // A fixed sequence of numbers, so that a failure comes back.
    let seed = 7;
    const random = (count: number): number => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return Math.floor(seed / 65536) % count;
    };
    const cell = (column = 0, paddingX?: number, paddingY?: number): GridCell => ({
        ...createCell(0, column), ...(paddingX === undefined ? {} : { paddingX }), ...(paddingY === undefined ? {} : { paddingY }),
    });
    const child = (id: string, parentId: string, x: number, y: number, width: number, height: number, column?: number) => ({
        ...box(id, x, y), parentId, width, height, ...(column === undefined ? {} : { parentCell: { row: 0, column } }),
    });
    const start: Diagram = {
        nodes: [
            { ...box('o', 0, 0), width: 620, height: 340, cells: [cell(0, 20, 30)] },
            { ...child('g', 'o', 20, 30, 400, 100), columnLines: [200], cells: [cell(0, 20, 20), cell(1)] },
            child('g1', 'g', 40, 50, 160, 60, 0), child('g2', 'g', 240, 50, 60, 40, 1),
            { ...child('q', 'o', 440, 150, 160, 160), cells: [cell(0, 10)] },
            child('q1', 'q', 450, 170, 140, 40), child('q2', 'q', 450, 230, 100, 40),
        ],
        lines: [],
    };
    let diagram = keepPadding(start, start);
    const handles = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];

    for (let step = 0; step < 600; step++) {
        const node = diagram.nodes[random(diagram.nodes.length)];
        const others = diagram.nodes.filter(() => random(4) === 0).map(({ id }) => id);
        const ids = [...new Set([node.id, ...others])];
        const point = { x: node.x + random(80) * 10 - 300, y: node.y + random(60) * 10 - 200 };
        const kind = random(3);
        let label = '';
        let next: Diagram;

        if (kind === 0) {
            const handle = handles[random(8)];
            const mode = { symmetric: random(3) === 0, proportional: random(3) === 0 };
            label = `${handle} of ${ids} to ${point.x},${point.y} ${JSON.stringify(mode)}`;
            next = keepPadding(resizeBox(diagram, node.id, handle, point, mode, ids), diagram, { reframedIds: new Set(ids) });
        } else if (kind === 1) {
            label = `line to ${point.x}`;
            next = keepPadding(moveGridLine(diagram, 'g', 'column', 0, point.x), diagram, { reframedIds: new Set(['g']) });
        } else {
            const [dx, dy] = [random(9) * 10 - 40, random(9) * 10 - 40];
            label = `${node.id} by ${dx},${dy}`;
            const moved = growContainers(moveItems(diagram, [node.id], [], dx, dy), [node.parentId], diagram);
            next = keepPadding(moved, diagram);

            // Without a container that it reaches past, a moved node is where it was put.
            const [put, now] = [moved, next].map(({ nodes }) => nodes.find(({ id }) => id === node.id)!);
            check(node.parentId !== null || (put.x === now.x && put.y === now.y), `step ${step}: ${label} slipped`);
        }

        check(keepPadding(next, next) === next, `step ${step}: ${label} does not settle`);

        for (const parent of next.nodes) {
            for (const [index, { paddingX, paddingY, column }] of parent.cells.entries()) {
                const members = next.nodes.filter((item) => item.parentId === parent.id
                    && (parent.cells.length === 1 || item.parentCell?.column === column));

                if (members.length === 0)
                    continue;

                const rect = getCellRect(parent, parent.cells[index]);
                const gaps = [
                    Math.min(...members.map(({ x }) => x)) - rect.x, getRight(rect) - Math.max(...members.map(getRight)),
                    Math.min(...members.map(({ y }) => y)) - rect.y, getBottom(rect) - Math.max(...members.map(getBottom)),
                ];
                const isKept = (gap: number, padding: number | undefined, canBeWider: boolean) => {
                    return padding === undefined || canBeWider ? gap >= (padding ?? CONTAINER_MARGIN) - 0.01
                        : Math.abs(gap - padding) < 0.01;
                };
                // The other cell of the row can need more height.
                const sharesRow = parent.cells.length > 1;
                check(isKept(gaps[0], paddingX, false) && isKept(gaps[1], paddingX, false)
                    && isKept(gaps[2], paddingY, false) && isKept(gaps[3], paddingY, sharesRow),
                    `step ${step}: ${label} leaves ${parent.id}[${index}] at ${gaps}`);
            }
        }

        // Start over before the boxes grow without end.
        diagram = step % 12 === 11 ? keepPadding(start, start) : next;
    }
});

async function run() {
    let passed = 0;
    // Tests that call the desktop API give their own.
    window.desktopApi = { isEmbedded: false } as DesktopApi;

    for (const [title, test] of tests) {
        try {
            await test();
            console.log('PASS ' + title);
            passed++;
        } catch (error) {
            console.error('FAIL ' + title + '\n' + (error instanceof Error ? error.stack : String(error)));
        }
    }

    console.log(`${passed}/${tests.size} passed`);
    return passed === tests.size;
}

Object.assign(window, { testResult: run() });
