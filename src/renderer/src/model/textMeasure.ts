import { FONT_FAMILY, FONT_SIZE, LINE_HEIGHT, MIN_NODE_SIZE, TEXT_PADDING } from './constants';
import { getTextRuns, splitTextLines, type StyledText } from './richText';
import type { GridCell, TextStyle } from './types';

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
