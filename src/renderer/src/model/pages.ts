import { getMessages } from '../i18n/messages';
import { createEmptyDiagram, createId } from './diagram';
import type { Diagram, DiagramDocument, DiagramPage, Memo } from './types';

// Pages of a document. Each page is a canvas of its own, and the pages share nothing but the file and its memo.

export const EMPTY_MEMO: Memo = { summary: '', detail: '' };

export function pickMemo({ summary, detail }: Memo): Memo {
    return { summary, detail };
}

export function hasMemo(memo: Memo): boolean {
    return memo.summary.trim() !== '' || memo.detail.trim() !== '';
}

export function hasSameMemo(a: Memo, b: Memo): boolean {
    return a.summary === b.summary && a.detail === b.detail;
}

export function createPage(name: string, diagram: Diagram = createEmptyDiagram()): DiagramPage {
    return { id: createId(), name, diagram };
}

/** A document of one page. */
export function createDocument(diagram: Diagram = createEmptyDiagram()): DiagramDocument {
    return { ...EMPTY_MEMO, pages: [createPage(getMessages().pages.defaultName(1), diagram)] };
}

/** Name of a new page: the first default name, such as `Page N`, that is free, counting on from the number of pages. */
export function getNewPageName(pages: readonly DiagramPage[]): string {
    const { defaultName } = getMessages().pages;
    const names = new Set(pages.map((page) => page.name));
    let number = pages.length + 1;

    while (names.has(defaultName(number)))
        number++;

    return defaultName(number);
}

export function isEmptyDiagram(diagram: Diagram): boolean {
    return diagram.nodes.length === 0 && diagram.lines.length === 0;
}
