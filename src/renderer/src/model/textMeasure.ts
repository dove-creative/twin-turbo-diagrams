import { FONT_FAMILY, FONT_SIZE, LINE_HEIGHT, MIN_NODE_SIZE, TEXT_PADDING } from './constants';
import { DEFAULT_LINE_SPACING, getTextRuns, PLAIN_STYLE, splitTextLines, type StyledText } from './richText';
import type { DiagramNode, GridCell, TextStyle } from './types';

let measureContext: CanvasRenderingContext2D | null = null;

type TextLayout = Pick<GridCell, 'fontSize' | 'lineSpacing'>;

/** Spaces, and the CJK characters that a line may break between, which split text into words that do not break. */
const WORD_BREAK_PATTERN = /[\s\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]+/;

function getCanvasFont(style: TextStyle, fontSize: number): string {
    return `${style.italic ? 'italic ' : ''}${style.bold ? 700 : 400} ${fontSize}px ${FONT_FAMILY}`;
}

/** Height of a line of a cell's text: the default line height scaled to the text's size, times its line spacing. */
export function getLineHeight(cell: TextLayout): number {
    return LINE_HEIGHT * cell.fontSize / FONT_SIZE * cell.lineSpacing / 100;
}

/** Height of a font above its baseline and in total. */
export interface FontMetrics {
    ascent: number;
    height: number;
}

const fontMetrics = new Map<number, FontMetrics>();

export function getFontMetrics(fontSize: number): FontMetrics {
    const known = fontMetrics.get(fontSize);

    if (known !== undefined)
        return known;

    const context = document.createElement('canvas').getContext('2d')!;
    context.font = getCanvasFont(PLAIN_STYLE, fontSize);
    const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = context.measureText('');
    const metrics = { ascent, height: ascent + descent };
    fontMetrics.set(fontSize, metrics);
    return metrics;
}

/** Size of text in one style that breaks only where its line breaks are. */
export function measurePlainText(
    text: string,
    fontSize: number,
): { width: number; height: number; lineHeight: number } {
    measureContext ??= document.createElement('canvas').getContext('2d')!;
    measureContext.font = getCanvasFont(PLAIN_STYLE, fontSize);

    const lines = text.split('\n');
    const lineHeight = getLineHeight({ fontSize, lineSpacing: DEFAULT_LINE_SPACING });
    const width = Math.max(...lines.map((line) => measureContext!.measureText(line).width));
    return { width, height: lines.length * lineHeight, lineHeight };
}

/** Width of a text node whose widest line has the given width. */
function toNodeWidth(textWidth: number): number {
    return Math.max(MIN_NODE_SIZE, Math.ceil(textWidth) + TEXT_PADDING * 2 + 2);
}

/** Size of a text node that fits the given text without wrapping. */
export function measureTextNode(text: StyledText & TextLayout): { width: number; height: number } {
    measureContext ??= document.createElement('canvas').getContext('2d');

    if (measureContext === null)
        return { width: MIN_NODE_SIZE * 3, height: Math.ceil(getLineHeight(text)) + TEXT_PADDING * 2 };

    const context = measureContext;
    const lines = splitTextLines(getTextRuns(text));
    const widest = Math.max(...lines.map((line) => line.reduce((width, run) => {
        context.font = getCanvasFont(run, text.fontSize);
        return width + context.measureText(run.text).width;
    }, 0)));
    return {
        width: toNodeWidth(widest),
        height: Math.ceil(lines.length * getLineHeight(text)) + TEXT_PADDING * 2,
    };
}

/** Height of a text node of the given width that holds every line of its text, which wraps as it does on the canvas. */
function measureWrappedHeight(text: StyledText & TextLayout, width: number): number {
    const lineHeight = getLineHeight(text);
    const label = document.createElement('div');
    label.style.cssText = 'position: fixed; visibility: hidden; white-space: pre-wrap; overflow-wrap: anywhere';
    label.style.width = `${width - TEXT_PADDING * 2 - 2}px`;
    label.style.fontFamily = FONT_FAMILY;
    label.style.fontSize = `${text.fontSize}px`;
    label.style.lineHeight = `${lineHeight}px`;

    for (const run of getTextRuns(text)) {
        const piece = document.createElement('span');
        piece.textContent = run.text;
        piece.style.fontWeight = run.bold ? '700' : '400';
        piece.style.fontStyle = run.italic ? 'italic' : 'normal';
        label.append(piece);
    }

    document.body.append(label);
    const lineCount = Math.max(1, Math.round(label.getBoundingClientRect().height / lineHeight));
    label.remove();
    return Math.ceil(lineCount * lineHeight) + TEXT_PADDING * 2;
}

/**
 * Height of a text node after its width or its text changed. A node just high enough for its lines follows them as
 * they become more or fewer, and a higher one grows only when they no longer fit. `least` is the height that the lines
 * need. A node that was already lower than its lines does not have to grow until there are more of them.
 */
export function fitTextHeight(before: DiagramNode, after: DiagramNode): { height: number; least: number } {
    const heightBefore = measureWrappedHeight(before.cells[0], before.width);
    const heightAfter = measureWrappedHeight(after.cells[0], after.width);
    const least = heightAfter === heightBefore ? Math.min(before.height, heightAfter) : heightAfter;
    return { height: before.height > heightBefore ? Math.max(before.height, least) : least, least };
}

/**
 * A text node at the size of its text, whose lines break only where the text does. The edge or the middle that the text
 * is aligned to stays in place, so a centered text widens on both sides and a right-aligned one to the left.
 */
export function fitToText(node: DiagramNode): DiagramNode {
    const { align } = node.cells[0];
    const size = measureTextNode(node.cells[0]);
    // Half widths are rounded one by one, so that a text that gets its width back also gets its place back.
    const getAnchor = (width: number): number => {
        return align === 'left' ? 0 : align === 'right' ? width : Math.floor(width / 2);
    };
    return { ...node, ...size, x: node.x + getAnchor(node.width) - getAnchor(size.width) };
}

/** Fits a text node to its changed text. A node whose size the user set keeps its width. */
export function fitTextNode(before: DiagramNode, after: DiagramNode): DiagramNode {
    return after.fixedSize
        ? { ...after, height: fitTextHeight(before, after).height }
        : fitToText(after);
}

/** Narrowest width of a text node that wraps the given text without breaking a word. */
export function measureWidestWord(text: StyledText & TextLayout): number {
    measureContext ??= document.createElement('canvas').getContext('2d');

    if (measureContext === null)
        return MIN_NODE_SIZE;

    let widest = 0;

    for (const run of getTextRuns(text)) {
        measureContext.font = getCanvasFont(run, text.fontSize);

        for (const word of run.text.split(WORD_BREAK_PATTERN))
            widest = Math.max(widest, measureContext.measureText(word).width);
    }

    return toNodeWidth(widest);
}
