import resources from '../guidelines/blackthunder-conventions/conventions/resources/resources.drawio?raw';
import classSample from '../samples/class.ttd?raw';
import ttcSample from '../samples/ttc.ttd?raw';
import { LINE_MARKERS, LINE_SIDES } from '../src/renderer/src/model/constants';
import {
    buildNodeMap, createEmptyDiagram, createLine, createNode, createTitledBox, insertFragment, moveItems, removeItems,
} from '../src/renderer/src/model/diagram';
import { exportDrawio } from '../src/renderer/src/model/drawio/exportDrawio';
import { importDrawio } from '../src/renderer/src/model/drawio/importDrawio';
import { readDrawioPages, readPageModel } from '../src/renderer/src/model/drawio/xml';
import { parseDiagram, serializeDiagram } from '../src/renderer/src/model/fileFormat';
import { growContainers } from '../src/renderer/src/model/containment';
import {
    createCell, getBorderSegments, getColumnCount, getNodeName, getRowCount,
} from '../src/renderer/src/model/grid';
import {
    insertGridLine, mergeGridCells, moveGridLine, removeGridLines, resizeBox, splitGridCells, updateCells,
    type GridAxis, type ResizeMode,
} from '../src/renderer/src/model/gridEditing';
import { getSideAnchor, moveSegment, routeLine, SIDE_DIRECTIONS } from '../src/renderer/src/model/routing';
import type { Diagram, DiagramLine, DiagramNode, LineSide, NodeType, Point } from '../src/renderer/src/model/types';
import {
    commitDiagram, deleteSelection, isDirty, loadDocument, mergeSelectedCells, redo, selectCells, setNodeFill,
    toggleStyle, undo, useEditorStore,
} from '../src/renderer/src/store/editorStore';
import {
    autoSaveDocument, exportDrawioDocument, importDrawioDocument, saveDocument,
} from '../src/renderer/src/store/fileActions';

const tests = new Map<string, () => Promise<void>>();
const IMPORT = { mergeTouching: true, recoverTtc: false };
const TTC_IMPORT = { mergeTouching: true, recoverTtc: true };

function check(ok: unknown, message: string): asserts ok {
    if (!ok)
        throw new Error(message);
}

async function read(text: string, index = 0) {
    return readPageModel(readDrawioPages(text)[index]);
}

async function roundTrip(diagram: Diagram) {
    const model = await read(exportDrawio(diagram, '한글 & <테스트>'));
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
        check(same(point, getSideAnchor(node, end.side)), `${label}: anchor`);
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
    </root></mxGraphModel>`);
    const { diagram, changes } = importDrawio(model, IMPORT);
    const sides = diagram.lines.map((line) => `${line.start.side ?? '-'}/${line.end.side ?? '-'}`);
    check(sides.join(' ') === 'bottom/left top/- -/- -/-', 'sides ' + sides.join(' '));
    check(changes.get('변 위의 연결점을 변의 가운데로 옮깁니다.') === 1, 'moved point');
    check(changes.get('변 위에 있지 않은 연결점을 자동 연결로 바꿉니다.') === 1, 'corner point');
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
    check(changes.get('곡선 또는 수동 경로를 편집기의 자동 경로로 변환합니다.') === 1, 'reported diagonal');
});

tests.set('Page-free TTD samples, fitted size, origin and complete model round trip', async () => {
    for (const [source, width, height] of [[classSample, 760, 560], [ttcSample, 1260, 1000]] as const) {
        const diagram = parseDiagram(source);
        const model = await roundTrip(diagram);
        check(model.getAttribute('pageWidth') === String(width), 'width');
        check(model.getAttribute('pageHeight') === String(height), 'height');
        check(!diagram.page && !serializeDiagram(diagram).includes('"page"'), 'paper added to TTD');
    }

    const model = await roundTrip(createEmptyDiagram());
    check(model.getAttribute('pageWidth') === '827' && model.getAttribute('pageHeight') === '1169', 'A4');
});

tests.set('Page selection, Rack and TTC defaults, optional TTC restoration, labels and warnings', async () => {
    const pages = readDrawioPages(resources);
    check(pages.map((page) => page.name).join(',') === 'Rack,TTC', 'page names');
    const rack = importDrawio(await readPageModel(pages[0]), IMPORT).diagram;
    check(rack.nodes.length === 3 && rack.lines.length === 2, 'Rack content');
    check(rack.page?.width === 500 && rack.page.height === 300, 'Rack size');
    await roundTrip(rack);
    const model = await readPageModel(pages[1]);
    const { diagram, changes } = importDrawio(model, IMPORT);
    check(diagram.page?.width === 1000 && diagram.page.height === 2000, 'TTC size');
    const flat = importDrawio(model, { mergeTouching: false, recoverTtc: false }).diagram;
    check(flat.nodes.length === 100 && flat.nodes.every((node) => node.parentId === null), 'flat cells');
    check(diagram.nodes.length === 69 && changes.get('붙어 있는 상자를 한 상자의 칸으로 합칩니다.') === 31, 'merged');
    const names = (node: DiagramNode) => node.cells.map((cell) => cell.text).filter(Boolean).join(' / ');
    check(diagram.nodes.filter((node) => names(node) === 'ICold Weapon / Bow').length === 2, 'attached cards');
    const allCells = diagram.nodes.flatMap((node) => node.cells);
    check(allCells.some((cell) => cell.text === 'Melee\nRanged\nMagic'), 'line breaks');
    check(allCells.some((cell) => cell.text === 'String' && !cell.bold), 'HTML override');
    check(allCells.some((cell) => cell.text === 'GameManager' && cell.underline), 'underline');
    check(diagram.lines.length === 20 && changes.size > 0, 'self loop report');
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

tests.set('Negative coordinates, free ends, all markers, Unicode, multiline memo, links and styles', async () => {
    const title = { ...createCell(0, 0, '<T> & "이름"\n다음', '#123456'), columnSpan: 2, bold: true, underline: true };
    const node: DiagramNode = {
        ...createTitledBox({ x: -140.5, y: -91 }, null),
        id: '0', memo: '메모\n**글자** & <a>', link: '../a.md',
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
    diagram.page = { width: 100, height: 200, scale: 0.5, visible: false };
    const moved = moveItems(diagram, ['request'], [], -800, 2000);
    const inserted = insertFragment(moved, { nodes: [moved.nodes[0]], lines: [] }, { x: 5, y: 5 });
    const removed = removeItems(inserted.diagram, inserted.nodeIds, []);
    check(removed.page === diagram.page, 'metadata lost during edit');
    loadDocument(diagram, 'sample.ttd');
    commitDiagram(removed);
    undo();
    check(useEditorStore.getState().diagram === diagram, 'undo');
    redo();
    const saved = parseDiagram(serializeDiagram(useEditorStore.getState().diagram));
    check(saved.page?.scale === 0.5 && !saved.page.visible, 'scale and visibility');
    const model = await roundTrip(saved);
    check(model.getAttribute('pageWidth') === '100', 'size changed');
    check(model.querySelector('[id="request"] mxGeometry')?.getAttribute('x') === '-760', 'position changed');
});

tests.set('Compressed page and draw.io edits to geometry, text, hierarchy and connections', async () => {
    const model = await read(exportDrawio(parseDiagram(ttcSample), 'test'));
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
    check(changed.nodes.some((item) => getNodeName(item) === '수정' && item.x === 75), 'label and position');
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
    check(childLabel.text === '<ok>\n한글' && child.memo === '설명', 'label and tooltip');
    check(child.link === '#hidden' && [...changes.keys()].some((message) => message.includes('링크')), 'broken link');
    const line = diagram.lines[0];
    check(line.start.nodeId === child.id && line.endMarker === 'hollow-diamond', 'half-attached edge');
    check(line.end.nodeId === null && line.end.x === -30 && line.end.y === 55, 'nested free end');
    check(![...changes.keys()].some((message) => message.includes('레이어를 한 캔버스')), 'hidden layer merged');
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
    check([...changes.keys()].some((message) => message.includes('레이어를 한 캔버스')), 'visible layers');
    check(changes.get('낮은 제목 영역을 30px로 늘리고 내부 도형을 그만큼 내립니다.') === 2, 'low header report');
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
    check(changes.get('붙어 있는 상자를 한 상자의 칸으로 합칩니다.') === 2, 'merge report');
    check(changes.get('TTC 카드의 본문에 그린 도형을 카드에 넣습니다.') === 2, 'restore report');
    await roundTrip(diagram);
});

tests.set('Page settings explicitly edited in draw.io survive a TTD save', async () => {
    const model = await read(exportDrawio(parseDiagram(classSample), 'changed paper'));
    model.setAttribute('pageWidth', '1250');
    model.setAttribute('pageHeight', '625');
    model.setAttribute('pageScale', '2');
    model.setAttribute('page', '0');
    const saved = parseDiagram(serializeDiagram(importDrawio(model, IMPORT).diagram));
    check(saved.page?.width === 1250 && saved.page.height === 625, 'edited paper');
    check(saved.page.scale === 2 && !saved.page.visible, 'edited scale');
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

    const xml = wrap('<mxCell id="1" parent="0"/><mxCell id="2" vertex="1" parent="1" style="ellipse;"/>');
    const result = importDrawio(await read(xml), IMPORT);
    check(result.changes.size && result.diagram.nodes[0].type === 'box', 'ellipse conversion');
    check(!result.diagram.page, 'unspecified paper');
});

tests.set('Import cancellation, dirty state, standalone export, no autosave and first TTD save', async () => {
    let closed = false;
    let saved = '';
    let exported = '';
    let discard = false;
    window.desktopApi = {
        askUnsavedChanges: async () => discard ? 'discard' : 'cancel',
        closeFile: () => { closed = true; },
        exportDrawioFile: async (text) => { exported = text; },
        saveFile: async ({ suggestedPath }) => {
            saved = suggestedPath;
            return { status: 'saved', path: saved };
        },
    } as Partial<Window['desktopApi']> as Window['desktopApi'];

    const before = createEmptyDiagram();
    loadDocument(before, null);
    commitDiagram(parseDiagram(classSample));
    const get = useEditorStore.getState;
    const current = get();
    const next = parseDiagram(ttcSample);
    check(!await importDrawioDocument(next, 'drawing.drawio') && get() === current && !closed, 'cancel');
    discard = true;
    check(await importDrawioDocument(next, 'drawing.drawio') && closed, 'import');
    check(!get().filePath && isDirty(get()) && !get().past.length, 'new unsaved file');
    check(!await autoSaveDocument() && !saved, 'auto save');
    const imported = get();
    await exportDrawioDocument();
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
    check(text.includes('"version": 3') && !text.includes('titled-box'), 'saved as version 3');
    check(text.includes('"columns": [100, 100]') && text.includes('"rows": [30, 90]'), 'sizes');
    check(text.includes('"cell": [1, 1]') && text.includes('"text": "Bare"'), 'cells of children and plain text');
    check(serializeDiagram(parseDiagram(text)) === text, 'version 3 round trip');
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

    // A child that moves inside its cell pushes the line between the cells, and the line stops at the child.
    const before = diagram;
    diagram = growContainers(moveItems(diagram, ['c'], [], 50, 0), ['t'], before);
    check(node('t').columnLines.join() === '130' && node('t').width === 200, 'pushed line');
    diagram = moveGridLine(diagram, 't', 'column', 0, 100);
    check(node('t').columnLines.join() === '130', 'line stops at the child');
    diagram = moveGridLine(diagram, 't', 'column', 0, 160);
    check(node('t').columnLines.join() === '160', 'line moves away from the child');

    // Removing the child's column moves it into the neighboring cell, which grows to hold it.
    diagram = removeGridLines(diagram, 't', 'column', 0, 1);
    check(formatCells(node('t')) === '0,0,1,1:제목 1,0,1,1:', 'one column left');
    check(node('c').x === 10 && node('t').width === 80, 'child settled in the remaining column');

    // Adding a row to a plain box adds a cell instead of stretching the first one.
    let plain: Diagram = { nodes: [{ ...createNode('box', { x: 0, y: 0 }, null), id: 'p' }], lines: [] };
    plain = insertGridLine(insertGridLine(plain, 'p', 'column', 1), 'p', 'row', 1);
    const grid = plain.nodes[0];
    check(grid.width === 120 && grid.height === 40, 'outline kept');
    check(grid.columnLines.join() === '60' && grid.rowLines.join() === '20', 'halves');
    check(formatCells(grid) === '0,0,1,1:상자 0,1,1,1: 1,0,1,1: 1,1,1,1:', 'two by two');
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

tests.set('Merged cells join their text and split back into single cells', async () => {
    let diagram: Diagram = { nodes: [{ ...createNode('box', { x: 0, y: 0 }, null), id: 'g' }], lines: [] };
    diagram = insertGridLine(insertGridLine(diagram, 'g', 'column', 1), 'g', 'row', 1);
    diagram = updateCells(diagram, ['g'], { text: 'B' }, { row: 0, column: 1, rowEnd: 1, columnEnd: 2 });
    diagram = mergeGridCells(diagram, 'g', { row: 0, column: 0, rowEnd: 1, columnEnd: 2 });
    check(formatCells(diagram.nodes[0]) === '0,0,1,2:상자\nB 1,0,1,1: 1,1,1,1:', 'merged top row');
    diagram = splitGridCells(diagram, 'g', { row: 0, column: 0, rowEnd: 1, columnEnd: 2 });
    check(formatCells(diagram.nodes[0]) === '0,0,1,1:상자\nB 0,1,1,1: 1,0,1,1: 1,1,1,1:', 'split top row');

    // Merging every cell leaves a box with one cell.
    const merged = mergeGridCells(diagram, 'g', { row: 0, column: 0, rowEnd: 2, columnEnd: 2 }).nodes[0];
    check(merged.cells.length === 1 && !merged.columnLines.length && !merged.rowLines.length, 'no grid left');
});

tests.set('Selected cells take styles, fills, deletion and merging', async () => {
    let diagram: Diagram = { nodes: [{ ...createNode('box', { x: 0, y: 0 }, null), id: 'g' }], lines: [] };
    diagram = insertGridLine(insertGridLine(diagram, 'g', 'column', 1), 'g', 'row', 1);
    diagram = updateCells(diagram, ['g'], { text: 'x' }, { row: 1, column: 0, rowEnd: 2, columnEnd: 2 });
    loadDocument(diagram, null);
    selectCells('g', { row: 1, column: 0 }, { row: 1, column: 1 });
    toggleStyle('bold');
    const range = { row: 1, column: 0, rowEnd: 2, columnEnd: 2 };
    setNodeFill(['g'], '#dae8fc', range);
    const styled = useEditorStore.getState().diagram.nodes[0];
    check(styled.cells.map((cell) => Number(cell.bold)).join('') === '0011', 'bold bottom row');
    check(styled.cells.map((cell) => cell.fill === '#dae8fc' ? 1 : 0).join('') === '0011', 'filled bottom row');
    deleteSelection();
    const cleared = useEditorStore.getState().diagram.nodes;
    check(cleared.length === 1 && cleared[0].cells.every((cell) => cell.row === 0 || cell.text === ''), 'cleared');
    mergeSelectedCells();
    const state = useEditorStore.getState();
    check(formatCells(state.diagram.nodes[0]) === '0,0,1,1:상자 0,1,1,1: 1,0,1,2:', 'merged bottom row');
    check(state.selection.cells?.anchor.row === 1 && state.selection.cells.anchor.column === 0, 'merged selected');
    undo();
    check(useEditorStore.getState().diagram.nodes[0].cells.length === 4, 'undo merge');
});

tests.set('Grids survive TTD saves and draw.io round trips', async () => {
    let diagram: Diagram = {
        nodes: [
            { ...createNode('box', { x: 0, y: 0 }, null), id: 'g', memo: '표', width: 360, height: 120 },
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
    check(side.memo === '**L**\n왼쪽\n\n**R**\n오른쪽' && side.link === '#base', 'memo and remapped link');
    check(node('apart') !== undefined && node('linked-b') !== undefined, 'gaps and linked boxes stay apart');
    check(changes.get('붙어 있는 상자를 한 상자의 칸으로 합칩니다.') === 2, 'merge report');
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
    check(changes.has('UML 클래스의 구획을 칸으로 가져옵니다.') && changes.has('표를 칸으로 가져옵니다.'), 'reports');
    check(![...changes.keys()].some((message) => message.includes('숨겨진')), 'covered table cells are no layer');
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

async function run() {
    let passed = 0;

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
