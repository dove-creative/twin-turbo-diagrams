import { getMessages } from '../../i18n/messages';
import type { Paper } from '../types';

export interface DrawioPage {
    name: string;
    source: Element;
}

export const A4: Paper = { width: 827, height: 1169, scale: 1, visible: true };

/** Marker size that draw.io uses when a style sets none. */
export const DRAWIO_MARKER_SIZE = 6;

/**
 * Marker size in the editor's percent for a draw.io marker size. draw.io draws a marker of size `size` as long as the
 * size and the 1 pixel stroke together, and an editor marker is 20 pixels long at 100%.
 */
export function fromDrawioMarkerSize(size: number): number {
    return Math.round((size + 1) * 5);
}

/** draw.io marker size for a marker size in the editor's percent. */
export function toDrawioMarkerSize(percent: number): number {
    return Math.max(1, percent / 5 - 1);
}
const MAX_PAGE_BYTES = 64 * 1024 * 1024;

export function readDrawioPages(content: string): DrawioPage[] {
    const root = parseXml(content);

    if (root.tagName === 'mxGraphModel')
        return [{ name: 'Page-1', source: root }];

    const pages = Array.from(root.children).filter((child) => child.tagName === 'diagram');

    if (root.tagName !== 'mxfile' || pages.length === 0)
        throw new Error(getMessages().drawio.noPage);

    return pages.map((source, index) => ({
        name: source.getAttribute('name') || `Page-${index + 1}`,
        source,
    }));
}

/** Decode only the selected page. A damaged page must not prevent reading the others. */
export async function readPageModel({ source }: DrawioPage): Promise<Element> {
    let model = source.tagName === 'mxGraphModel' ? source : source.firstElementChild;

    if (model === null) {
        const text = source.textContent.trim();

        if (!text)
            throw new Error(getMessages().drawio.noDiagram);

        model = parseXml(text.startsWith('<') ? text : await inflatePage(text));
    }

    if (model.tagName !== 'mxGraphModel' || !model.querySelector(':scope > root'))
        throw new Error(getMessages().drawio.invalidPage);

    return model;
}

function parseXml(text: string): Element {
    if (/<!DOCTYPE/i.test(text))
        throw new Error(getMessages().drawio.doctype);

    const xml = new DOMParser().parseFromString(text, 'application/xml');

    if (xml.querySelector('parsererror'))
        throw new Error(getMessages().drawio.invalidXml);

    return xml.documentElement;
}

async function inflatePage(text: string): Promise<string> {
    try {
        const bytes = Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        const reader = stream.getReader();
        const decoder = new TextDecoder();
        let length = 0;
        let result = '';

        while (true) {
            const { done, value } = await reader.read();

            if (done)
                break;

            length += value.byteLength;

            if (length > MAX_PAGE_BYTES) {
                await reader.cancel();
                throw new Error();
            }

            result += decoder.decode(value, { stream: true });
        }

        return decodeURIComponent(result + decoder.decode());
    } catch {
        throw new Error(getMessages().drawio.cannotInflate(MAX_PAGE_BYTES / 1024 / 1024));
    }
}

export function numberAttribute(element: Element | null, key: string, fallback = 0): number {
    const text = element?.getAttribute(key);

    if (!text)
        return fallback;

    const value = Number(text);

    if (!Number.isFinite(value))
        throw new Error(getMessages().drawio.invalidNumber(key));

    return value;
}
