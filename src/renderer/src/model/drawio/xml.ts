import { getMessages } from '../../i18n/messages';
import { MARKER_DIMENSIONS, RELATIONSHIP_MARKERS } from '../constants';
import type { LineMarker, Paper } from '../types';

export interface DrawioPage {
    name: string;
    source: Element;
}

export const A4: Paper = { width: 827, height: 1169, scale: 1, visible: true };

/** Marker size that draw.io uses when a style sets none. */
export const DRAWIO_MARKER_SIZE = 6;

/**
 * How long the part of a marker that both programs draw alike is in the editor at 100%, and how much longer than its
 * size draw.io draws it. draw.io draws an arrow as long as its size and the 1 pixel stroke together, and the crow's
 * foot of a relationship marker, which the bars and circles follow, a pixel longer.
 */
function getMarkerScale(marker: LineMarker): { length: number; extra: number } {
    return RELATIONSHIP_MARKERS.includes(marker)
        ? { length: MARKER_DIMENSIONS.many.length, extra: 2 }
        : { length: MARKER_DIMENSIONS.arrow.length, extra: 1 };
}

/** Marker size in the editor's percent for a draw.io marker size. */
export function fromDrawioMarkerSize(size: number, marker: LineMarker): number {
    const { length, extra } = getMarkerScale(marker);
    return Math.round((size + extra) * 100 / length);
}

/** draw.io marker size for a marker size in the editor's percent. */
export function toDrawioMarkerSize(percent: number, marker: LineMarker): number {
    const { length, extra } = getMarkerScale(marker);
    return Math.max(1, percent * length / 100 - extra);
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
