import { DEFAULT_NODE_SIZES, MIN_NODE_SIZE } from './constants';
import { createNode, updateNode } from './diagram';
import { growContainers } from './containment';
import { isFigureType } from './figures';
import { getBottom, getRight } from './geometry';
import type { Diagram, DiagramDocument, DiagramNode, Picture, Point } from './types';

// Pictures on the canvas and in the cells of boxes. The document holds only the paths of their files, so these
// functions never read a picture.

export interface PictureSize {
    width: number;
    height: number;
}

/** A picture to write into an exported file, as a data address. */
export interface EmbeddedPicture {
    address: string;
    size: PictureSize;
}

/** Pictures by path that an export writes into its file, so that the file shows them wherever it goes. */
export type EmbeddedPictures = ReadonlyMap<string, EmbeddedPicture>;

/** Longest side of an image when it is added. A larger picture starts smaller, and a smaller one keeps its size. */
const MAX_NEW_IMAGE_SIDE = 480;

/** Whether a node has text, cells and a background to edit, which images and marks lack. */
export function holdsText({ type }: Pick<DiagramNode, 'type'>): boolean {
    return type === 'box' || type === 'text' || isFigureType(type);
}

/** Name of a picture's file. */
export function getPictureName({ path }: Picture): string {
    return path.split('/').pop()!;
}

/** An image of a picture, no larger than a new image may be. */
export function createImage(path: string, size: PictureSize, position: Point): DiagramNode {
    const isKnown = size.width > 0 && size.height > 0;
    const { width, height } = isKnown ? size : DEFAULT_NODE_SIZES.image;
    const scale = Math.min(1, MAX_NEW_IMAGE_SIDE / Math.max(width, height));
    const node = createNode('image', position, null);
    return {
        ...node,
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
        cells: node.cells.map((cell) => ({ ...cell, picture: { path, fit: 'contain' } })),
    };
}

/**
 * Resizes an image by dragging one of its corners to a canvas point, and grows its containers to hold it. The image
 * keeps the proportions of its picture, or its own while the size of the picture is unknown, and follows the side that
 * the pointer takes further. With `symmetric` it keeps its center instead of the opposite corner.
 */
export function resizeImage(
    diagram: Diagram,
    nodeId: string,
    handle: string,
    point: Point,
    symmetric: boolean,
    size: PictureSize | null,
): Diagram {
    const node = diagram.nodes.find((candidate) => candidate.id === nodeId);

    if (node === undefined)
        return diagram;

    const ratio = size === null || size.width === 0 || size.height === 0
        ? node.width / node.height
        : size.width / size.height;
    const isLeft = handle.includes('w');
    const isTop = handle.includes('n');
    const reach = symmetric ? 2 : 1;
    const draggedWidth = node.width + (isLeft ? node.x - point.x : point.x - getRight(node)) * reach;
    const draggedHeight = node.height + (isTop ? node.y - point.y : point.y - getBottom(node)) * reach;

    // The shorter side stops at the smallest size, unless the image is already smaller.
    const least = Math.min(MIN_NODE_SIZE, node.width, node.height) * Math.max(1, ratio);
    const exactWidth = Math.max(draggedWidth, draggedHeight * ratio, least);
    const width = Math.round(exactWidth);
    const height = Math.max(1, Math.round(exactWidth / ratio));
    const left = symmetric ? (node.width - width) / 2 : isLeft ? node.width - width : 0;
    const top = symmetric ? (node.height - height) / 2 : isTop ? node.height - height : 0;
    const resized = updateNode(diagram, nodeId, {
        x: Math.round(node.x + left),
        y: Math.round(node.y + top),
        width,
        height,
    });
    return growContainers(resized, [node.parentId], diagram);
}

/** Paths of the pictures that nodes show, each once. */
export function getPicturePaths(nodes: Iterable<DiagramNode>): string[] {
    const paths = new Set<string>();

    for (const node of nodes) {
        for (const { picture } of node.cells) {
            if (picture !== undefined)
                paths.add(picture.path);
        }
    }

    return [...paths];
}

/** Changes nodes, diagrams and documents to the new paths of picture files that went to another place. */
export interface PictureMove {
    moveNodes(nodes: DiagramNode[]): DiagramNode[];
    moveDiagram(diagram: Diagram): Diagram;
    moveDocument(document: DiagramDocument): DiagramDocument;
}

/**
 * A change of picture paths, from the old path to the new one. The same diagram always becomes the same diagram, and
 * one without a moved picture stays itself, so that the saved document and the history still tell what changed.
 */
export function createPictureMove(paths: ReadonlyMap<string, string>): PictureMove {
    const moved = new Map<Diagram, Diagram>();

    const moveNodes = (nodes: DiagramNode[]): DiagramNode[] => {
        const isMoving = (node: DiagramNode): boolean => {
            return node.cells.some(({ picture }) => picture !== undefined && paths.has(picture.path));
        };

        if (!nodes.some(isMoving))
            return nodes;

        return nodes.map((node) => !isMoving(node) ? node : {
            ...node,
            cells: node.cells.map((cell) => {
                const path = cell.picture === undefined ? undefined : paths.get(cell.picture.path);
                return path === undefined ? cell : { ...cell, picture: { ...cell.picture!, path } };
            }),
        });
    };

    const moveDiagram = (diagram: Diagram): Diagram => {
        let next = moved.get(diagram);

        if (next === undefined) {
            const nodes = moveNodes(diagram.nodes);
            next = nodes === diagram.nodes ? diagram : { ...diagram, nodes };
            moved.set(diagram, next);
        }

        return next;
    };

    const moveDocument = (document: DiagramDocument): DiagramDocument => ({
        ...document,
        pages: document.pages.map((page) => {
            const diagram = moveDiagram(page.diagram);
            return diagram === page.diagram ? page : { ...page, diagram };
        }),
    });

    return { moveNodes, moveDiagram, moveDocument };
}
