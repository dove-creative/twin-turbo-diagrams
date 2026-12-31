import type { GridCell, NodeType, TextAlign, TextRun, TextStyle, VerticalAlign } from './types';

// Text of a cell in several styles. A cell keeps its plain text, the styles that hold for all of it, and the styled
// pieces only while the styles vary within the text.

/** Styles that are on or off. */
export const TEXT_STYLE_NAMES = ['bold', 'italic', 'underline'] as const;
export type TextStyleName = typeof TEXT_STYLE_NAMES[number];

export const DEFAULT_TEXT_COLOR = '#111111';

export const TEXT_ALIGNS: readonly TextAlign[] = ['left', 'center', 'right'];
/** A box and a figure center their text, and a text node starts its lines at the left. */
export const DEFAULT_TEXT_ALIGNS: Record<NodeType, TextAlign> = {
    box: 'center',
    ellipse: 'center',
    diamond: 'center',
    arrow: 'center',
    text: 'left',
    image: 'center',
    start: 'center',
    end: 'center',
    choice: 'center',
};

export const VERTICAL_ALIGNS: readonly VerticalAlign[] = ['top', 'middle', 'bottom'];
export const DEFAULT_VERTICAL_ALIGN: VerticalAlign = 'middle';

export const DEFAULT_LINE_SPACING = 100;
export const LINE_SPACINGS: readonly number[] = [80, 90, 100, 120, 150, 200];

/** Text sizes to choose from, in pixels. A cell may keep another size, such as one read from draw.io. */
export const FONT_SIZES: readonly number[] = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 72];

/** The listed size next above or below a size, which may itself be unlisted. A size past the list's end stays. */
export function getNextFontSize(size: number, direction: 1 | -1): number {
    const next = direction > 0
        ? FONT_SIZES.find((item) => item > size)
        : [...FONT_SIZES].reverse().find((item) => item < size);
    return next ?? size;
}

/** The text of a cell and its styles. */
export type StyledText = Pick<GridCell, 'text' | 'runs' | keyof TextStyle>;

export const PLAIN_STYLE: TextStyle = { bold: false, italic: false, underline: false, color: DEFAULT_TEXT_COLOR };

export function getTextStyle(source: TextStyle): TextStyle {
    return { bold: source.bold, italic: source.italic, underline: source.underline, color: source.color };
}

export function hasSameStyle(a: TextStyle, b: TextStyle): boolean {
    return TEXT_STYLE_NAMES.every((name) => a[name] === b[name]) && a.color === b.color;
}

/** Pieces of a cell's text in order. Text without pieces is one piece in the cell's styles. */
export function getTextRuns(cell: StyledText): TextRun[] {
    return cell.runs ?? [{ text: cell.text, ...getTextStyle(cell) }];
}

/**
 * Text and styles made of styled pieces. Empty pieces drop and adjacent pieces in one style join, and text in a
 * single style keeps no pieces. Each style of the result holds for the whole text. Empty text takes the styles of
 * `fallback`, which then apply to text typed later.
 */
export function joinTextRuns(runs: readonly TextRun[], fallback: TextStyle): StyledText {
    const joined: TextRun[] = [];

    for (const run of hideInvisibleStyles(runs)) {
        if (run.text === '')
            continue;

        const last = joined[joined.length - 1];

        if (last !== undefined && hasSameStyle(last, run))
            joined[joined.length - 1] = { ...last, text: last.text + run.text };
        else
            joined.push({ text: run.text, ...getTextStyle(run) });
    }

    const text = joined.map((run) => run.text).join('');

    if (joined.length <= 1)
        return { text, ...getTextStyle(joined[0] ?? fallback) };

    // A color holds for the whole text only when every piece has it; otherwise the pieces give their colors.
    return {
        text,
        runs: joined,
        bold: joined.every((run) => run.bold),
        italic: joined.every((run) => run.italic),
        underline: joined.every((run) => run.underline),
        color: joined.every((run) => run.color === joined[0].color) ? joined[0].color : DEFAULT_TEXT_COLOR,
    };
}

/**
 * Pieces whose styles cannot show take the styles around them, so that a bold name stays bold as a whole. Line breaks
 * show no style, and spaces show only an underline and its color. A space keeps its own style when the text on its
 * two sides differs.
 */
function hideInvisibleStyles(runs: readonly TextRun[]): TextRun[] {
    const isVisible = (run: TextRun): boolean => /\S/.test(run.text);
    // Breaks become pieces of their own, so that a break follows the same rule wherever it is.
    const pieces = runs.flatMap((run) => {
        return run.text.split(/(\n+)/).filter((part) => part !== '').map((part) => ({ ...run, text: part }));
    });

    return pieces.map((run, index) => {
        if (isVisible(run))
            return run;

        const before = pieces.slice(0, index).reverse().find(isVisible);
        const after = pieces.slice(index + 1).find(isVisible);
        const isBreak = /^\n+$/.test(run.text);
        const names: (keyof TextStyle)[] = isBreak ? [...TEXT_STYLE_NAMES, 'color'] : ['bold', 'italic'];

        if (!isBreak && !run.underline)
            names.push('color');

        const hidden: TextRun = { ...run };

        // A break ends the line before it, so it takes the style there when the text around it differs.
        for (const name of names) {
            if (isBreak || before === undefined || after === undefined || before[name] === after[name])
                Object.assign(hidden, { [name]: (before ?? after ?? run)[name] });
        }

        return hidden;
    });
}

/** A cell with new styled text. Empty text keeps the cell's styles. */
export function withTextRuns(cell: GridCell, runs: readonly TextRun[]): GridCell {
    const styled = joinTextRuns(runs, cell);
    const next: GridCell = { ...cell, ...styled };

    if (styled.runs === undefined)
        delete next.runs;

    return next;
}

/** Pieces of several texts joined by line breaks, such as the texts of merged cells. */
export function joinTextLines(texts: readonly StyledText[]): TextRun[] {
    const runs: TextRun[] = [];

    for (const text of texts) {
        // A break ends the line before it, so it takes the style there.
        if (runs.length > 0)
            runs.push({ ...runs[runs.length - 1], text: '\n' });

        runs.push(...getTextRuns(text));
    }

    return runs;
}

/** Pieces of each line of a text. A line without text has no pieces. */
export function splitTextLines(runs: readonly TextRun[]): TextRun[][] {
    const lines: TextRun[][] = [[]];

    for (const run of runs) {
        run.text.split('\n').forEach((part, index) => {
            if (index > 0)
                lines.push([]);

            if (part !== '')
                lines[lines.length - 1].push({ ...run, text: part });
        });
    }

    return lines;
}

/** Whether two cells show the same text in the same styles. */
export function hasSameText(a: StyledText, b: StyledText): boolean {
    const left = getTextRuns(a);
    const right = getTextRuns(b);
    return a.text === b.text && hasSameStyle(a, b) && left.length === right.length
        && left.every((run, index) => run.text === right[index].text && hasSameStyle(run, right[index]));
}
