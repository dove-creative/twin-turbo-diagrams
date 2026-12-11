import { TITLE_HEIGHT } from './constants';
import { containsPoint, getBottom, getCenter, getRight } from './geometry';
import type { DiagramLine, DiagramNode, Point } from './types';

// Orthogonal routes for lines. Routes are derived data: they are recomputed whenever nodes move.

export function routeLine(line: DiagramLine, nodeMap: ReadonlyMap<string, DiagramNode>): Point[] {
    const startNode = line.start.nodeId === null ? undefined : nodeMap.get(line.start.nodeId);
    const endNode = line.end.nodeId === null ? undefined : nodeMap.get(line.end.nodeId);
    const startPoint = { x: line.start.x, y: line.start.y };
    const endPoint = { x: line.end.x, y: line.end.y };

    if (startNode && endNode)
        return routeBetweenNodes(startNode, endNode);

    if (startNode)
        return routeNodeToPoint(startNode, endPoint);

    if (endNode)
        return routeNodeToPoint(endNode, startPoint).reverse();

    return [startPoint, endPoint];
}

/** Vertical range used for side connections. A titled box connects at its title row. */
function getSideBand(node: DiagramNode): [number, number] {
    if (node.type === 'titled-box')
        return [node.y, node.y + Math.min(TITLE_HEIGHT, node.height)];

    return [node.y, getBottom(node)];
}

function getSideAnchorY(node: DiagramNode): number {
    const [top, bottom] = getSideBand(node);
    return (top + bottom) / 2;
}

function routeBetweenNodes(source: DiagramNode, target: DiagramNode): Point[] {
    if (source.id === target.id)
        return [getCenter(source), getCenter(source)];

    const gapX = Math.max(target.x - getRight(source), source.x - getRight(target));
    const gapY = Math.max(target.y - getBottom(source), source.y - getBottom(target));

    // Overlapping nodes, such as a node and its container.
    if (gapX <= 0 && gapY <= 0)
        return [getCenter(source), getCenter(target)];

    const isVertical = gapY > 0 && (gapX <= 0 || gapY > gapX);

    if (isVertical) {
        const isDownward = target.y >= getBottom(source);
        const startY = isDownward ? getBottom(source) : source.y;
        const endY = isDownward ? target.y : getBottom(target);

        if (gapX <= 0) {
            const x = (Math.max(source.x, target.x) + Math.min(getRight(source), getRight(target))) / 2;
            return [{ x, y: startY }, { x, y: endY }];
        }

        const startX = getCenter(source).x;
        const endX = getCenter(target).x;
        const middleY = (startY + endY) / 2;
        return [{ x: startX, y: startY }, { x: startX, y: middleY }, { x: endX, y: middleY }, { x: endX, y: endY }];
    }

    const isRightward = target.x >= getRight(source);
    const startX = isRightward ? getRight(source) : source.x;
    const endX = isRightward ? target.x : getRight(target);

    if (gapY <= 0) {
        const [sourceTop, sourceBottom] = getSideBand(source);
        const [targetTop, targetBottom] = getSideBand(target);
        let top = Math.max(sourceTop, targetTop);
        let bottom = Math.min(sourceBottom, targetBottom);

        if (bottom < top) {
            top = Math.max(source.y, target.y);
            bottom = Math.min(getBottom(source), getBottom(target));
        }

        const y = (top + bottom) / 2;
        return [{ x: startX, y }, { x: endX, y }];
    }

    const startY = getSideAnchorY(source);
    const endY = getSideAnchorY(target);
    const middleX = (startX + endX) / 2;
    return [{ x: startX, y: startY }, { x: middleX, y: startY }, { x: middleX, y: endY }, { x: endX, y: endY }];
}

function routeNodeToPoint(node: DiagramNode, point: Point): Point[] {
    if (containsPoint(node, point))
        return [getCenter(node), point];

    const isWithinX = point.x >= node.x && point.x <= getRight(node);
    const isWithinY = point.y >= node.y && point.y <= getBottom(node);

    if (isWithinX)
        return [{ x: point.x, y: point.y > getBottom(node) ? getBottom(node) : node.y }, point];

    if (isWithinY)
        return [{ x: point.x > getRight(node) ? getRight(node) : node.x, y: point.y }, point];

    const distanceX = point.x < node.x ? node.x - point.x : point.x - getRight(node);
    const distanceY = point.y < node.y ? node.y - point.y : point.y - getBottom(node);

    if (distanceY >= distanceX) {
        const x = getCenter(node).x;
        const y = point.y > getBottom(node) ? getBottom(node) : node.y;
        return [{ x, y }, { x, y: point.y }, point];
    }

    const x = point.x > getRight(node) ? getRight(node) : node.x;
    const y = getSideAnchorY(node);
    return [{ x, y }, { x: point.x, y }, point];
}

/** Position of a side connection handle. Side handles follow the same anchor as routes. */
export function getConnectionAnchors(node: DiagramNode): Point[] {
    const center = getCenter(node);
    const sideY = getSideAnchorY(node);
    return [
        { x: center.x, y: node.y },
        { x: getRight(node), y: sideY },
        { x: center.x, y: getBottom(node) },
        { x: node.x, y: sideY },
    ];
}
