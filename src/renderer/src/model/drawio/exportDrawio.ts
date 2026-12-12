import { FONT_SIZE, GRID_SIZE, TITLE_HEIGHT } from '../constants';
import { getRenderOrder, measureDiagram } from '../diagram';
import type { Diagram, DiagramNode, LineMarker, Point } from '../types';
import { A4 } from './xml';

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
};

type Attributes = Record<string, string | number | undefined>;

export function exportDrawio(diagram: Diagram, name: string): string {
    const xml = document.implementation.createDocument(null, 'mxfile');

    const append = (parent: Element, tag: string, attributes: Attributes = {}): Element => {
        const element = xml.createElement(tag);

        for (const [key, value] of Object.entries(attributes)) {
            if (value !== undefined)
                element.setAttribute(key, String(value));
        }

        parent.appendChild(element);
        return element;
    };

    // Fit the copy without changing canvas coordinates in the original document.
    const { nodes, routes, bounds } = measureDiagram(diagram);
    const page = diagram.page ?? (bounds === null ? A4 : {
        width: Math.ceil(bounds.width) + MARGIN * 2,
        height: Math.ceil(bounds.height) + MARGIN * 2,
        visible: true,
        scale: 1,
    });
    const origin = diagram.page || !bounds ? { x: 0, y: 0 } : { x: bounds.x - MARGIN, y: bounds.y - MARGIN };
    const sheet = append(xml.documentElement, 'diagram', { id: 'page-1', name });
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

    if (diagram.page) {
        append(root, 'mxCell', { id: rootId });
    } else {
        const data = append(root, 'UserObject', {
            id: rootId, label: '', ttdOriginX: origin.x, ttdOriginY: origin.y,
            ttdFitWidth: page.width, ttdFitHeight: page.height,
        });
        append(data, 'mxCell');
    }

    append(root, 'mxCell', { id: layer, parent: rootId });

    // Child coordinates in draw.io are relative to the top left of their container.
    const containers = new Set(diagram.nodes.map((node) => node.parentId));

    for (const node of getRenderOrder(diagram)) {
        const parent = node.parentId === null ? undefined : nodes.get(node.parentId);
        const link = node.link;
        const isUrl = /^(https?:|mailto:|obsidian:)/i.test(link);
        const data = append(root, 'UserObject', {
            id: node.id,
            label: node.text,
            ttdMemo: node.memo || undefined,
            link: isUrl ? link : undefined,
            ttdLink: !isUrl && link ? link : undefined,
        });
        const cell = append(data, 'mxCell', {
            vertex: 1, parent: parent?.id ?? layer, style: nodeStyle(node, containers.has(node.id)),
        });
        append(cell, 'mxGeometry', {
            x: node.x - (parent ?? origin).x, y: node.y - (parent ?? origin).y,
            width: node.width, height: node.height, as: 'geometry',
        });

        if (node.type === 'titled-box' && node.dividerOffset !== null) {
            const divider = append(root, 'UserObject', {
                id: reserve(node.id + '-divider'), label: '', ttdDivider: 1,
            });
            const edge = append(divider, 'mxCell', {
                edge: 1, parent: node.id, connectable: 0, style: 'endArrow=none;startArrow=none;strokeColor=#111111;',
            });
            const geometry = append(edge, 'mxGeometry', { relative: 1, as: 'geometry' });
            append(geometry, 'mxPoint', { x: node.dividerOffset, y: TITLE_HEIGHT, as: 'sourcePoint' });
            append(geometry, 'mxPoint', { x: node.dividerOffset, y: node.height, as: 'targetPoint' });
        }
    }

    for (const [index, line] of diagram.lines.entries()) {
        const points = routes[index];
        const start = line.start.nodeId === null ? undefined : nodes.get(line.start.nodeId);
        const end = line.end.nodeId === null ? undefined : nodes.get(line.end.nodeId);
        const first = points[0];
        const last = points[points.length - 1];
        const style = 'rounded=0;strokeColor=#111111;edgeStyle=none;' + (line.dashed ? 'dashed=1;' : '')
            + markerStyle('start', line.startMarker, line.markerSize)
            + markerStyle('end', line.endMarker, line.markerSize)
            + anchorStyle('exit', start, first, line.start.side !== undefined)
            + anchorStyle('entry', end, last, line.end.side !== undefined);
        const edge = append(root, 'mxCell', {
            id: line.id, parent: layer, edge: 1, source: start?.id, target: end?.id, style,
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
    }

    return new XMLSerializer().serializeToString(xml) + '\n';
}

function nodeStyle(node: DiagramNode, hasChildren: boolean): string {
    const fontStyle = Number(node.bold) + (node.underline ? 4 : 0);
    const common = `html=0;whiteSpace=wrap;rounded=0;fontSize=${FONT_SIZE};fontStyle=${fontStyle};`
        + `align=center;verticalAlign=middle;dashed=${Number(node.dashed)};`;
    const border = node.type === 'text' && !node.dashed ? 'none' : '#111111';

    if (node.type === 'titled-box') {
        return `swimlane;startSize=${TITLE_HEIGHT};horizontal=1;collapsible=0;strokeColor=${border};`
            + `fillColor=${node.titleFill};swimlaneFillColor=${node.fill};` + common;
    }

    const shape = node.type === 'text' ? 'text;' : hasChildren ? 'container=1;collapsible=0;' : '';
    return shape + `strokeColor=${border};fillColor=${node.fill};` + common;
}

function markerStyle(side: 'start' | 'end', marker: LineMarker, size: number): string {
    const fill = marker === 'arrow' || marker.startsWith('hollow-') ? 0 : 1;
    return `${side}Arrow=${ARROWS[marker]};${side}Fill=${fill};${side}Size=${size / 10};`;
}

/**
 * A connection point on the outline keeps a fixed side in draw.io as well. Turning the perimeter off marks an
 * automatic end, so draw.io draws the editor's route exactly and the end stays automatic when imported again.
 */
function anchorStyle(prefix: 'entry' | 'exit', node: DiagramNode | undefined, point: Point, isFixed: boolean): string {
    if (!node || !node.width || !node.height)
        return '';

    const x = (point.x - node.x) / node.width;
    const y = (point.y - node.y) / node.height;
    return `${prefix}X=${x};${prefix}Y=${y};` + (isFixed ? '' : `${prefix}Perimeter=0;`);
}
