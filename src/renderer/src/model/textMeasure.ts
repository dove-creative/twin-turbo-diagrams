import { FONT_FAMILY, FONT_SIZE, LINE_HEIGHT, MIN_NODE_SIZE, TEXT_PADDING } from './constants';
import { getTextRuns, splitTextLines, type StyledText } from './richText';
import type { GridCell, TextStyle } from './types';

let measureContext: CanvasRenderingContext2D | null = null;

function getCanvasFont(style: TextStyle): string {
    return `${style.italic ? 'italic ' : ''}${style.bold ? 700 : 400} ${FONT_SIZE}px ${FONT_FAMILY}`;
}

/** Size of a text node that fits the given text without wrapping. */
export function measureTextNode(text: StyledText & Pick<GridCell, 'lineSpacing'>): { width: number; height: number } {
    measureContext ??= document.createElement('canvas').getContext('2d');

    if (measureContext === null)
        return { width: MIN_NODE_SIZE * 3, height: Math.ceil(LINE_HEIGHT * text.lineSpacing / 100) + TEXT_PADDING * 2 };

    const context = measureContext;
    const lines = splitTextLines(getTextRuns(text));
    const widest = Math.max(...lines.map((line) => line.reduce((width, run) => {
        context.font = getCanvasFont(run);
        return width + context.measureText(run.text).width;
    }, 0)));
    return {
        width: Math.max(MIN_NODE_SIZE, Math.ceil(widest) + TEXT_PADDING * 2 + 2),
        height: Math.ceil(lines.length * LINE_HEIGHT * text.lineSpacing / 100) + TEXT_PADDING * 2,
    };
}
