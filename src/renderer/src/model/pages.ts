import { createEmptyDiagram, createId } from './diagram';
import type { Diagram, DiagramDocument, DiagramPage } from './types';

// Pages of a document. Each page is a canvas of its own, and the pages share nothing but the file.

export const PAGE_NAME_PREFIX = '페이지';

export function createPage(name: string, diagram: Diagram = createEmptyDiagram()): DiagramPage {
    return { id: createId(), name, diagram };
}

/** A document of one page. */
export function createDocument(diagram: Diagram = createEmptyDiagram()): DiagramDocument {
    return { pages: [createPage(`${PAGE_NAME_PREFIX} 1`, diagram)] };
}

/** Name of a new page: the first `페이지 N` that is free, counting on from the number of pages. */
export function getNewPageName(pages: readonly DiagramPage[]): string {
    const names = new Set(pages.map((page) => page.name));
    let number = pages.length + 1;

    while (names.has(`${PAGE_NAME_PREFIX} ${number}`))
        number++;

    return `${PAGE_NAME_PREFIX} ${number}`;
}

export function isEmptyDiagram(diagram: Diagram): boolean {
    return diagram.nodes.length === 0 && diagram.lines.length === 0;
}
