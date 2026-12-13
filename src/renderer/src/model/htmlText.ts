import type { TextRun, TextStyle } from './types';

// Styled text as HTML, as the inline text editor and draw.io labels hold it. Only line breaks, the bold, italic and
// underline styles and the text color are read; every other part of the HTML is left out. The size of the text is
// read on its own, since a cell has one size.

const BLOCK_TAGS = new Set([
    'ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'DD', 'DIV', 'DL', 'DT', 'FIGURE', 'FOOTER', 'H1', 'H2', 'H3', 'H4',
    'H5', 'H6', 'HEADER', 'HR', 'LI', 'MAIN', 'OL', 'P', 'PRE', 'SECTION', 'TABLE', 'TR', 'UL',
]);
const SKIPPED_TAGS = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'TITLE']);
const HEADING_TAG_PATTERN = /^H[1-6]$/;
/** Sizes of headings relative to the text around them, as browsers draw them. */
const HEADING_SCALES: Record<string, number> = { H1: 2, H2: 1.5, H3: 1.17, H4: 1, H5: 0.83, H6: 0.67 };
/** Sizes of `<font size="1">` to `<font size="7">`, in pixels. */
const FONT_TAG_SIZES = [10, 13, 16, 18, 24, 32, 48];
const CSS_FONT_SIZE_PATTERN = /^(\d+(?:\.\d+)?)(px|pt|em|rem|%)$/;

type Token =
    | { kind: 'text'; text: string; style: TextStyle }
    | { kind: 'break'; style: TextStyle }
    /** Start or end of a block, which puts the content after it on a new line. */
    | { kind: 'block' };

let colorContext: CanvasRenderingContext2D | null = null;

/** A CSS color as `#rrggbb`, or `null` for a color that is not valid or not opaque. */
export function normalizeColor(value: string): string | null {
    const color = value.trim().toLowerCase();

    if (/^#[0-9a-f]{6}$/.test(color))
        return color;

    colorContext ??= document.createElement('canvas').getContext('2d');

    if (colorContext === null || color === '')
        return null;

    // An invalid color leaves the previous value, so a marker value tells the two apart.
    colorContext.fillStyle = '#010203';
    colorContext.fillStyle = color;
    const result = String(colorContext.fillStyle);

    if (result === '#010203' && color !== '#010203' && color !== 'rgb(1, 2, 3)')
        return null;

    return /^#[0-9a-f]{6}$/.test(result) ? result : null;
}

/** Styles of an element's content, from its tag and its inline style. */
function getElementStyle(element: Element, outer: TextStyle): TextStyle {
    const style = { ...outer };
    const tag = element.tagName;

    if (tag === 'B' || tag === 'STRONG' || HEADING_TAG_PATTERN.test(tag))
        style.bold = true;

    if (tag === 'I' || tag === 'EM')
        style.italic = true;

    if (tag === 'U' || tag === 'INS')
        style.underline = true;

    const fontColor = tag === 'FONT' ? normalizeColor(element.getAttribute('color') ?? '') : null;

    if (fontColor !== null)
        style.color = fontColor;

    if (!(element instanceof HTMLElement))
        return style;

    const { fontWeight, fontStyle, textDecoration, textDecorationLine, color } = element.style;
    const textColor = normalizeColor(color);

    if (textColor !== null)
        style.color = textColor;

    if (fontWeight !== '')
        style.bold = fontWeight === 'bold' || fontWeight === 'bolder' || Number(fontWeight) >= 600;

    if (fontStyle !== '')
        style.italic = fontStyle === 'italic' || fontStyle.startsWith('oblique');

    // A descendant cannot take away the underline of an ancestor.
    if (`${textDecoration} ${textDecorationLine}`.includes('underline'))
        style.underline = true;

    return style;
}

/** Size of an element's text in pixels, from its tag and its inline style, inside text of the given size. */
function getElementFontSize(element: Element, outer: number, base: number): number {
    let size = outer * (HEADING_SCALES[element.tagName] ?? 1);
    const tagSize = element.tagName === 'FONT' ? Number(element.getAttribute('size')) : NaN;

    if (Number.isInteger(tagSize) && tagSize >= 1 && tagSize <= FONT_TAG_SIZES.length)
        size = FONT_TAG_SIZES[tagSize - 1];

    const match = element instanceof HTMLElement ? CSS_FONT_SIZE_PATTERN.exec(element.style.fontSize) : null;

    if (match !== null) {
        const value = Number(match[1]);
        const scales: Record<string, number> = { px: 1, pt: 4 / 3, em: outer, rem: base, '%': outer / 100 };
        size = value * scales[match[2]];
    }

    return size;
}

/**
 * Size of the text of HTML content in pixels, with `base` as the size around it. Text in several sizes gives the size
 * of most of its characters, and `sizeCount` tells how many sizes there were.
 */
export function readHtmlFontSize(root: Node, base: number): { size: number; sizeCount: number } {
    const lengths = new Map<number, number>();
    const visit = (node: Node, size: number): void => {
        for (const child of node.childNodes) {
            if (child.nodeType === Node.TEXT_NODE) {
                const length = (child.textContent ?? '').replace(/\s/g, '').length;

                if (length > 0)
                    lengths.set(size, (lengths.get(size) ?? 0) + length);
            } else if (child instanceof Element && !SKIPPED_TAGS.has(child.tagName)) {
                visit(child, Math.round(getElementFontSize(child, size, base) * 10) / 10);
            }
        }
    };

    visit(root, base);
    let size = base;
    let longest = 0;

    for (const [item, length] of lengths) {
        if (length > longest) {
            size = item;
            longest = length;
        }
    }

    return { size, sizeCount: lengths.size };
}

/**
 * Styled text of HTML content, laid out as a browser shows it. A `<br>` breaks the line, a block starts a new line,
 * and a `<br>` that ends a block only keeps an empty line open, as browsers place one there.
 */
export function readHtmlRuns(root: Node, base: TextStyle): TextRun[] {
    const tokens: Token[] = [];
    const visit = (node: Node, style: TextStyle): void => {
        for (const child of node.childNodes) {
            if (child.nodeType === Node.TEXT_NODE) {
                tokens.push({ kind: 'text', text: (child.textContent ?? '').replaceAll(' ', ' '), style });
                continue;
            }

            if (!(child instanceof Element) || SKIPPED_TAGS.has(child.tagName))
                continue;

            if (child.tagName === 'BR') {
                tokens.push({ kind: 'break', style });
                continue;
            }

            const isBlock = BLOCK_TAGS.has(child.tagName);

            if (isBlock)
                tokens.push({ kind: 'block' });

            visit(child, getElementStyle(child, style));

            if (isBlock)
                tokens.push({ kind: 'block' });
        }
    };

    visit(root, base);

    const runs: TextRun[] = [];
    // Whether the current line has started, and whether the next content goes on a new line.
    let isLineOpen = false;
    let isBreakPending = false;
    const startContent = (style: TextStyle): void => {
        if (isBreakPending)
            runs.push({ text: '\n', ...style });

        isBreakPending = false;
        isLineOpen = true;
    };

    tokens.forEach((token, index) => {
        if (token.kind === 'block') {
            isBreakPending ||= isLineOpen;
            isLineOpen = false;
            return;
        }

        if (token.kind === 'text') {
            if (token.text !== '') {
                startContent(token.style);
                runs.push({ text: token.text, ...token.style });
            }

            return;
        }

        const next = tokens.slice(index + 1).find((item) => item.kind !== 'text' || item.text !== '');
        startContent(token.style);

        // A break before the end of a block or of the content only holds its line open.
        if (next !== undefined && next.kind !== 'block') {
            runs.push({ text: '\n', ...token.style });
            isLineOpen = false;
        }
    });

    return runs;
}

function escapeHtml(text: string): string {
    return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

/** HTML of styled text. Styles in `base` hold for the whole text, so they get no tags. */
export function writeHtmlRuns(runs: readonly TextRun[], base: TextStyle): string {
    return runs.map((run) => {
        let html = escapeHtml(run.text).replaceAll('\n', '<br>');

        if (run.underline && !base.underline)
            html = `<u>${html}</u>`;

        if (run.italic && !base.italic)
            html = `<i>${html}</i>`;

        if (run.bold && !base.bold)
            html = `<b>${html}</b>`;

        if (run.color !== base.color)
            html = `<span style="color: ${run.color}">${html}</span>`;

        return html;
    }).join('');
}
