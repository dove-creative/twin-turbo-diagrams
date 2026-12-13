import resources from '../guidelines/blackthunder-conventions/conventions/resources/resources.drawio?raw';
import classSample from '../samples/class.ttd?raw';
import ttcSample from '../samples/ttc.ttd?raw';
import { LINE_MARKERS, LINE_SIDES } from '../src/renderer/src/model/constants';
import {
    buildNodeMap, createEmptyDiagram, createLine, createNode, insertFragment, moveItems, removeItems,
} from '../src/renderer/src/model/diagram';
import { exportDrawio } from '../src/renderer/src/model/drawio/exportDrawio';
import { importDrawio } from '../src/renderer/src/model/drawio/importDrawio';
import { readDrawioPages, readPageModel } from '../src/renderer/src/model/drawio/xml';
import { parseDiagram, serializeDiagram } from '../src/renderer/src/model/fileFormat';
import { getSideAnchor, moveSegment, routeLine, SIDE_DIRECTIONS } from '../src/renderer/src/model/routing';
import type { Diagram, DiagramLine, DiagramNode, LineSide, Point } from '../src/renderer/src/model/types';
import {
    commitDiagram, isDirty, loadDocument, redo, undo, useEditorStore,
} from '../src/renderer/src/store/editorStore';
import {
    autoSaveDocument, exportDrawioDocument, importDrawioDocument, saveDocument,
} from '../src/renderer/src/store/fileActions';

const tests = new Map<string, () => Promise<void>>();

function check(ok: unknown, message: string): asserts ok {
    if (!ok)
        throw new Error(message);
}

async function read(text: string, index = 0) {
    return readPageModel(readDrawioPages(text)[index]);
}

async function roundTrip(diagram: Diagram) {
    const model = await read(exportDrawio(diagram, '한글 & <테스트>'));
    const result = importDrawio(model, false);
    const expected = serializeDiagram(diagram);
    const actual = serializeDiagram(result.diagram);

    if (actual !== expected) {
        const lines = actual.split('\n');
        const reference = expected.split('\n');
        const index = lines.findIndex((line, i) => line !== reference[i]);
        throw new Error(`Line ${index}: ${lines[index]} vs ${reference[index]}`);
    }

    check(!result.changes.size, [...result.changes.keys()].join(', '));
    return model;
}

function box(id: string, x: number, y: number, type: DiagramNode['type'] = 'box'): DiagramNode {
    return { ...createNode(type, { x, y }, null), id, x, y, width: 120, height: type === 'titled-box' ? 100 : 40 };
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
    const { diagram, changes } = importDrawio(model, false);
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
    const { diagram, changes } = importDrawio(model, false);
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
    const rack = importDrawio(await readPageModel(pages[0]), false).diagram;
    check(rack.nodes.length === 3 && rack.lines.length === 2, 'Rack content');
    check(rack.page?.width === 500 && rack.page.height === 300, 'Rack size');
    await roundTrip(rack);
    const model = await readPageModel(pages[1]);
    const { diagram, changes } = importDrawio(model, false);
    check(diagram.page?.width === 1000 && diagram.page.height === 2000, 'TTC size');
    check(diagram.nodes.length === 100 && diagram.nodes.every((node) => node.parentId === null), 'flat cells');
    check(diagram.nodes.some((node) => node.text === 'Melee\nRanged\nMagic'), 'line breaks');
    check(diagram.nodes.some((node) => node.text === 'String' && !node.bold), 'HTML override');
    check(diagram.nodes.some((node) => node.text === 'GameManager' && node.underline), 'underline');
    check(diagram.lines.length === 20 && changes.size > 0, 'self loop report');
    await roundTrip(diagram);
    const restored = importDrawio(model, true).diagram;
    const player = restored.nodes.find((node) => node.text === 'Player' && node.y === 120);
    check(player?.type === 'titled-box' && player.dividerOffset === 170, 'two-part body');
    check(restored.nodes.filter((node) => node.parentId === player.id).length === 4, 'four children');
    check(restored.nodes.some((node) => node.text === 'Bow' && node.type === 'titled-box'), 'single body');
    await roundTrip(restored);
});

tests.set('Negative coordinates, free ends, all markers, Unicode, multiline memo, links and styles', async () => {
    const node = {
        ...createNode('titled-box', { x: -140.5, y: -91 }, null),
        id: '0', text: '<T> & "이름"\n다음', memo: '메모\n**글자** & <a>', link: '../a.md',
        dividerOffset: 65, fill: 'none', titleFill: '#123456', bold: true, underline: true, dashed: true,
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
    const changed = importDrawio(await read(xml, 1), false).diagram;
    check(changed.nodes.some((item) => item.text === '수정' && item.x === 75), 'label and position');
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
    const { diagram, changes } = importDrawio(model, false);
    const child = diagram.nodes[1];
    check(diagram.nodes.length === 2 && child.parentId === 'group', 'hierarchy');
    check(child.x === 70 && child.y === 105 && child.bold && child.underline, 'relative position and flags');
    check(child.text === '<ok>\n한글' && child.memo === '설명', 'label and tooltip');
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
    const { diagram, changes } = importDrawio(model, false);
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
    const { diagram, changes } = importDrawio(model, true);
    const node = (id: string) => diagram.nodes.find((item) => item.id === id);
    check(diagram.nodes.length === 4 && !node('outer-body') && !node('inner-body'), 'bodies merged');
    check(node('outer')?.type === 'titled-box' && node('outer')?.height === 230, 'outer box');
    const inner = node('inner');
    check(inner?.type === 'titled-box' && inner.parentId === 'outer', 'inner box nested');
    check(inner.y === 50 && inner.height === 130, 'inner box moved below the outer title');
    check(node('leaf')?.parentId === 'inner' && node('leaf')?.y === 100, 'leaf moved by both titles');
    check(node('side')?.parentId === 'outer' && node('side')?.y === 50, 'sibling of the inner box');
    check(diagram.lines[0].start.nodeId === 'inner', 'line remapped to the merged box');
    check(changes.get('제목과 본문을 제목 상자로 합치고 내부 도형을 연결합니다.') === 2, 'merge report');
    await roundTrip(diagram);
});

tests.set('Page settings explicitly edited in draw.io survive a TTD save', async () => {
    const model = await read(exportDrawio(parseDiagram(classSample), 'changed paper'));
    model.setAttribute('pageWidth', '1250');
    model.setAttribute('pageHeight', '625');
    model.setAttribute('pageScale', '2');
    model.setAttribute('page', '0');
    const saved = parseDiagram(serializeDiagram(importDrawio(model, false).diagram));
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
            importDrawio(await read(text), false);
        } catch {
            failed = true;
        }

        check(failed, 'invalid input accepted');
    }

    const xml = wrap('<mxCell id="1" parent="0"/><mxCell id="2" vertex="1" parent="1" style="ellipse;"/>');
    const result = importDrawio(await read(xml), false);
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
