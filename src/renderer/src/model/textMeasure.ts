import { FONT_FAMILY, FONT_SIZE, LINE_HEIGHT, MIN_NODE_SIZE, TEXT_PADDING } from './constants';

let measureContext: CanvasRenderingContext2D | null = null;

/** Size of a text node that fits the given text without wrapping. */
export function measureTextNode(text: string, bold: boolean): { width: number; height: number } {
    measureContext ??= document.createElement('canvas').getContext('2d');

    if (measureContext === null)
        return { width: MIN_NODE_SIZE * 3, height: LINE_HEIGHT + TEXT_PADDING * 2 };

    measureContext.font = `${bold ? 700 : 400} ${FONT_SIZE}px ${FONT_FAMILY}`;

    const lines = text.split('\n');
    const widest = Math.max(...lines.map((line) => measureContext!.measureText(line).width));
    return {
        width: Math.max(MIN_NODE_SIZE, Math.ceil(widest) + TEXT_PADDING * 2 + 2),
        height: lines.length * LINE_HEIGHT + TEXT_PADDING * 2,
    };
}
