import type { DiagramNode, DiagramPage } from './types';

/** A box or text that a search found, by its page and its id. */
export interface BoxSearchResult {
    pageId: string;
    nodeId: string;
}

/** Text in lower case with each run of white space made one space, so that a line break matches a space. */
function normalizeText(text: string): string {
    return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

function matchesQuery(node: DiagramNode, query: string): boolean {
    return node.id.toLowerCase().startsWith(query) || node.cells.some((cell) => {
        return normalizeText(cell.text).includes(query);
    });
}

/**
 * Boxes and texts that have the query in the text of a cell, or whose id starts with it, regardless of case and line
 * breaks. They come page by page in tab order, and on each page from top to bottom, then from left to right. An empty
 * query finds nothing.
 */
export function searchBoxes(pages: DiagramPage[], query: string): BoxSearchResult[] {
    const normalized = normalizeText(query);

    if (normalized === '')
        return [];

    return pages.flatMap((page) => {
        return page.diagram.nodes
            .filter((node) => matchesQuery(node, normalized))
            .sort((first, second) => first.y - second.y || first.x - second.x)
            .map((node) => ({ pageId: page.id, nodeId: node.id }));
    });
}
