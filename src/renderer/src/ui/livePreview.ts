import { getMessages } from '../i18n/messages';
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { StateField, type EditorState, type Extension, type Range } from '@codemirror/state';
import {
    Decoration,
    EditorView,
    ViewPlugin,
    WidgetType,
    type DecorationSet,
    type ViewUpdate,
} from '@codemirror/view';
import type { SyntaxNode } from '@lezer/common';

// Live preview of Markdown in the style of Obsidian: the text gets its formatting as it is written, and the marks that
// make it, such as "##" or "**", show only where the cursor is. An editor without the focus shows no marks at all.

/** Longest time to wait for the parser when a memo opens. Memos are short, so this is rarely reached. */
const PARSE_TIMEOUT_MS = 50;

const TASK_MARKER_PATTERN = /^\[([ xX])\]$/;

/** Classes of inline formatting, by the name of its node. */
const INLINE_CLASSES: Record<string, string> = {
    StrongEmphasis: 'cm-md-strong',
    Emphasis: 'cm-md-em',
    Strikethrough: 'cm-md-strike',
};

const hidden = Decoration.replace({});
const lineClasses = new Map<string, Decoration>();
const markClasses = new Map<string, Decoration>();

function lineClass(name: string): Decoration {
    let decoration = lineClasses.get(name);

    if (decoration === undefined) {
        decoration = Decoration.line({ class: name });
        lineClasses.set(name, decoration);
    }

    return decoration;
}

function markClass(name: string): Decoration {
    let decoration = markClasses.get(name);

    if (decoration === undefined) {
        decoration = Decoration.mark({ class: name });
        markClasses.set(name, decoration);
    }

    return decoration;
}

class BulletWidget extends WidgetType {
    eq(): boolean {
        return true;
    }

    toDOM(): HTMLElement {
        const bullet = document.createElement('span');
        bullet.className = 'cm-md-bullet';
        bullet.textContent = '•';
        return bullet;
    }
}

class RuleWidget extends WidgetType {
    eq(): boolean {
        return true;
    }

    toDOM(): HTMLElement {
        const rule = document.createElement('span');
        rule.className = 'cm-md-rule';
        return rule;
    }
}

/**
 * Checkbox of a task. A click checks or clears the task in the text, which then redraws the checkbox. A file shown
 * only to read keeps its tasks as they are.
 */
class CheckboxWidget extends WidgetType {
    private readonly isChecked: boolean;
    private readonly isReadOnly: boolean;

    constructor(isChecked: boolean, isReadOnly: boolean) {
        super();
        this.isChecked = isChecked;
        this.isReadOnly = isReadOnly;
    }

    eq(other: CheckboxWidget): boolean {
        return other.isChecked === this.isChecked && other.isReadOnly === this.isReadOnly;
    }

    toDOM(view: EditorView): HTMLElement {
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.className = 'cm-md-checkbox';
        box.checked = this.isChecked;
        box.disabled = this.isReadOnly;
        const { memo } = getMessages();
        box.setAttribute('aria-label', this.isChecked ? memo.doneTask : memo.task);
        // The cursor stays where it was.
        box.addEventListener('mousedown', (event) => event.preventDefault());
        box.addEventListener('click', (event) => {
            event.preventDefault();
            toggleTaskAt(view, view.posAtDOM(box));
        });
        return box;
    }
}

const bullet = Decoration.replace({ widget: new BulletWidget() });
const rule = Decoration.replace({ widget: new RuleWidget() });
/** Checkboxes by whether the text is only read, each pair unchecked and checked. */
const checkboxes = [false, true].map((isReadOnly) => [false, true].map((isChecked) => {
    return Decoration.replace({ widget: new CheckboxWidget(isChecked, isReadOnly) });
}));

/** Checks or clears the task whose marker starts at `position`. */
export function toggleTaskAt(view: EditorView, position: number): boolean {
    if (view.state.readOnly)
        return false;

    const match = TASK_MARKER_PATTERN.exec(view.state.sliceDoc(position, position + 3));

    if (match === null)
        return false;

    view.dispatch({ changes: { from: position + 1, to: position + 2, insert: match[1] === ' ' ? 'x' : ' ' } });
    return true;
}

/** Decorations that show the Markdown of `state` formatted. Marks show only where a selection touches them. */
export function buildPreviewDecorations(state: EditorState, isFocused: boolean): DecorationSet {
    const tree = ensureSyntaxTree(state, state.doc.length, PARSE_TIMEOUT_MS) ?? syntaxTree(state);
    const decorations: Range<Decoration>[] = [];
    const { doc } = state;

    const touches = (from: number, to: number): boolean => isFocused
        && state.selection.ranges.some((range) => range.from <= to && range.to >= from);
    const add = (decoration: Decoration, from: number, to: number): void => {
        if (from < to)
            decorations.push(decoration.range(from, to));
    };
    const addLines = (name: string, from: number, to: number): void => {
        for (let position = from; position <= to;) {
            const line = doc.lineAt(position);
            decorations.push(lineClass(name).range(line.from));
            position = line.to + 1;
        }
    };
    /** Hides a mark, or dims it while it shows. */
    const hideMarks = (marks: SyntaxNode[], isShown: boolean, withSpace = false): void => {
        for (const mark of marks) {
            const end = withSpace && doc.sliceString(mark.to, mark.to + 1) === ' ' ? mark.to + 1 : mark.to;
            add(isShown ? markClass('cm-md-mark') : hidden, mark.from, end);
        }
    };
    const children = (node: SyntaxNode, name: string): SyntaxNode[] => node.getChildren(name);

    tree.iterate({
        enter: (ref) => {
            const node = ref.node;
            const heading = /^ATXHeading(\d)$/.exec(node.name);

            if (heading !== null) {
                const line = doc.lineAt(node.from);
                decorations.push(lineClass(`cm-md-h${heading[1]}`).range(line.from));
                hideMarks(children(node, 'HeaderMark'), touches(line.from, line.to), true);
                return;
            }

            switch (node.name) {
                case 'SetextHeading1':
                case 'SetextHeading2': {
                    const mark = node.getChild('HeaderMark');
                    addLines(`cm-md-h${node.name.slice(-1)}`, node.from, mark === null ? node.to : mark.from - 1);

                    if (mark !== null)
                        add(markClass('cm-md-mark'), mark.from, mark.to);

                    return;
                }
                case 'StrongEmphasis':
                case 'Emphasis':
                case 'Strikethrough': {
                    const markName = node.name === 'Strikethrough' ? 'StrikethroughMark' : 'EmphasisMark';
                    add(markClass(INLINE_CLASSES[node.name]), node.from, node.to);
                    hideMarks(children(node, markName), touches(node.from, node.to));
                    return;
                }
                case 'InlineCode':
                    add(markClass('cm-md-code'), node.from, node.to);
                    hideMarks(children(node, 'CodeMark'), touches(node.from, node.to));
                    return false;
                case 'Link':
                case 'Image': {
                    const marks = children(node, 'LinkMark');

                    // A reference link, such as [text][label], has no address to open, so it stays as written.
                    if (marks.length < 2 || node.getChild('URL') === null)
                        return;

                    const isShown = touches(node.from, node.to);
                    const textFrom = marks[0].to;
                    const textTo = marks[1].from;
                    const name = node.name === 'Image' ? 'cm-md-link cm-md-image' : 'cm-md-link';
                    add(markClass(name), textFrom, textTo);
                    add(isShown ? markClass('cm-md-mark') : hidden, node.from, textFrom);
                    add(isShown ? markClass('cm-md-mark') : hidden, textTo, node.to);
                    return false;
                }
                case 'Autolink': {
                    const url = node.getChild('URL');

                    if (url !== null)
                        add(markClass('cm-md-link'), url.from, url.to);

                    hideMarks(children(node, 'LinkMark'), touches(node.from, node.to));
                    return false;
                }
                case 'URL':
                    // A bare address. Addresses inside links are handled with their links.
                    add(markClass('cm-md-link'), node.from, node.to);
                    return;
                case 'ListItem':
                    addListItem(node);
                    return;
                case 'Task': {
                    const marker = node.getChild('TaskMarker');

                    if (marker !== null && /[xX]/.test(doc.sliceString(marker.from, marker.to)))
                        add(markClass('cm-md-done'), marker.to, node.to);

                    return;
                }
                case 'Blockquote':
                    addLines('cm-md-quote', node.from, node.to);
                    return;
                case 'QuoteMark': {
                    // Each line of a quote shows its marks while the cursor is on it.
                    const line = doc.lineAt(node.from);
                    hideMarks([node], touches(line.from, line.to), true);
                    return;
                }
                case 'FencedCode':
                case 'CodeBlock':
                    addLines('cm-md-codeblock', node.from, node.to);

                    for (const mark of [...children(node, 'CodeMark'), ...children(node, 'CodeInfo')])
                        add(markClass('cm-md-mark'), mark.from, mark.to);

                    return false;
                case 'HorizontalRule':
                    add(touches(node.from, node.to) ? markClass('cm-md-mark') : rule, node.from, node.to);
                    return false;
                case 'Table':
                    addLines('cm-md-table', node.from, node.to);
                    return;
                case 'TableDelimiter':
                    add(markClass('cm-md-mark'), node.from, node.to);
                    return;
            }
        },
    });

    function addListItem(node: SyntaxNode): void {
        const mark = node.getChild('ListMark');

        if (mark === null)
            return;

        const task = node.getChild('Task');
        const marker = task?.getChild('TaskMarker') ?? null;

        // A task shows its checkbox in place of the bullet, as Obsidian does.
        if (marker !== null) {
            const isShown = touches(mark.from, marker.to);
            const isChecked = /[xX]/.test(doc.sliceString(marker.from, marker.to));
            const checkbox = checkboxes[state.readOnly ? 1 : 0][isChecked ? 1 : 0];
            add(isShown ? markClass('cm-md-mark') : hidden, mark.from, marker.from);
            add(isShown ? markClass('cm-md-mark') : checkbox, marker.from, marker.to);
            return;
        }

        // Numbers of an ordered list stay as written.
        if (node.parent?.name === 'BulletList' && !touches(mark.from, mark.to))
            add(bullet, mark.from, mark.to);
    }

    return Decoration.set(decorations, true);
}

/** Address of the link at `position`, or `null` when there is none. */
export function findLinkAt(state: EditorState, position: number): { href: string; from: number; to: number } | null {
    for (let node: SyntaxNode | null = syntaxTree(state).resolveInner(position, 1); node !== null; node = node.parent) {
        if (node.name === 'Link' || node.name === 'Image' || node.name === 'Autolink') {
            const url = node.getChild('URL');
            return url === null ? null : { href: state.sliceDoc(url.from, url.to), from: node.from, to: node.to };
        }

        if (node.name === 'URL')
            return { href: state.sliceDoc(node.from, node.to), from: node.from, to: node.to };
    }

    return null;
}

/**
 * The live preview. A click on a formatted link opens it with `openLink`, and so does a click with Ctrl on a link
 * whose marks show.
 */
export function livePreview(openLink: (href: string) => void): Extension {
    const plugin = ViewPlugin.fromClass(
        class {
            decorations: DecorationSet;

            constructor(view: EditorView) {
                this.decorations = buildPreviewDecorations(view.state, view.hasFocus);
            }

            update(update: ViewUpdate): void {
                const isTreeChanged = syntaxTree(update.startState) !== syntaxTree(update.state);

                if (update.docChanged || update.selectionSet || update.focusChanged || isTreeChanged)
                    this.decorations = buildPreviewDecorations(update.state, update.view.hasFocus);
            }
        },
        { decorations: (value) => value.decorations },
    );

    const linkClicks = EditorView.domEventHandlers({
        mousedown: (event, view) => {
            if (event.button !== 0)
                return false;

            const position = view.posAtCoords({ x: event.clientX, y: event.clientY });
            const link = position === null ? null : findLinkAt(view.state, position);

            if (link === null)
                return false;

            const isShown = view.hasFocus
                && view.state.selection.ranges.some((range) => range.from <= link.to && range.to >= link.from);

            if (isShown && !event.ctrlKey)
                return false;

            event.preventDefault();
            openLink(link.href);
            return true;
        },
    });

    return [plugin, linkClicks];
}

/** Text of a table cell: plain text, or an element that formats more of it. */
type InlineContent = string | { tag: string; className?: string; children: InlineContent[] };

type ColumnAlignment = 'left' | 'center' | 'right' | null;

interface TableModel {
    header: InlineContent[][];
    rows: InlineContent[][][];
    alignments: ColumnAlignment[];
}

/** Elements of the inline formatting in a table cell, by the name of its node. */
const INLINE_ELEMENTS: Record<string, { tag: string; className?: string }> = {
    InlineCode: { tag: 'code', className: 'cm-md-code' },
    StrongEmphasis: { tag: 'strong' },
    Emphasis: { tag: 'em' },
    Strikethrough: { tag: 'del' },
    Link: { tag: 'span', className: 'cm-md-link' },
};

/** Nodes in a table cell that make the formatting rather than show text. */
const FORMATTING_NODE_PATTERN = /Mark$|^(?:URL|LinkTitle|LinkLabel)$/;

/** Text between `from` and `to` inside `node`, with the formatting that its child nodes give it. */
function readInline(state: EditorState, node: SyntaxNode, from: number, to: number): InlineContent[] {
    const content: InlineContent[] = [];
    let position = from;

    for (let child = node.firstChild; child !== null; child = child.nextSibling) {
        if (child.from > position)
            content.push(state.sliceDoc(position, child.from));

        const element = INLINE_ELEMENTS[child.name];

        if (child.name === 'Escape')
            content.push(state.sliceDoc(child.from + 1, child.to));
        else if (element !== undefined)
            content.push({ ...element, children: readInline(state, child, child.from, child.to) });
        else if (!FORMATTING_NODE_PATTERN.test(child.name))
            content.push(state.sliceDoc(child.from, child.to));

        position = Math.max(position, child.to);
    }

    if (to > position)
        content.push(state.sliceDoc(position, to));

    return content;
}

/** Cells of a table row in order, where `null` stands for an empty cell. Pipes separate the cells. */
function getRowCells(row: SyntaxNode): (SyntaxNode | null)[] {
    const cells: (SyntaxNode | null)[] = [];
    let cell: SyntaxNode | null = null;
    let isStarted = false;

    for (let child = row.firstChild; child !== null; child = child.nextSibling) {
        if (child.name === 'TableDelimiter') {
            if (isStarted)
                cells.push(cell);

            cell = null;
            isStarted = true;
        } else if (child.name === 'TableCell') {
            cell = child;
            isStarted = true;
        }
    }

    if (cell !== null)
        cells.push(cell);

    return cells;
}

/** Alignment of each column from the line of dashes under the header, as in `| :--- | :---: | ---: |`. */
function readAlignments(line: string): ColumnAlignment[] {
    return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((part) => {
        const dashes = part.trim();
        const isLeft = dashes.startsWith(':');
        const isRight = dashes.endsWith(':');

        if (isLeft && isRight)
            return 'center';

        return isRight ? 'right' : isLeft ? 'left' : null;
    });
}

function readTable(state: EditorState, table: SyntaxNode): TableModel {
    const model: TableModel = { header: [], rows: [], alignments: [] };
    const readCells = (row: SyntaxNode): InlineContent[][] => getRowCells(row).map((cell) => {
        return cell === null ? [] : readInline(state, cell, cell.from, cell.to);
    });

    for (let child = table.firstChild; child !== null; child = child.nextSibling) {
        if (child.name === 'TableHeader')
            model.header = readCells(child);
        else if (child.name === 'TableRow')
            model.rows.push(readCells(child));
        else if (child.name === 'TableDelimiter')
            model.alignments = readAlignments(state.sliceDoc(child.from, child.to));
    }

    return model;
}

function appendInline(parent: HTMLElement, content: InlineContent[]): void {
    for (const part of content) {
        if (typeof part === 'string') {
            parent.append(part);
            continue;
        }

        const element = document.createElement(part.tag);

        if (part.className !== undefined)
            element.className = part.className;

        appendInline(element, part.children);
        parent.append(element);
    }
}

/** Table drawn in place of its Markdown. The header gives the number of columns, as in GitHub. */
class TableWidget extends WidgetType {
    private readonly table: TableModel;
    private readonly source: string;

    constructor(table: TableModel, source: string) {
        super();
        this.table = table;
        this.source = source;
    }

    eq(other: TableWidget): boolean {
        return other.source === this.source;
    }

    toDOM(): HTMLElement {
        const { header, rows, alignments } = this.table;
        const block = document.createElement('div');
        block.className = 'cm-md-table-block';
        const table = document.createElement('table');

        const addRow = (parent: HTMLElement, cells: InlineContent[][], tag: 'th' | 'td'): void => {
            const row = document.createElement('tr');

            for (let column = 0; column < header.length; column++) {
                const cell = document.createElement(tag);
                const alignment = alignments[column] ?? null;

                if (alignment !== null)
                    cell.style.textAlign = alignment;

                appendInline(cell, cells[column] ?? []);
                row.append(cell);
            }

            parent.append(row);
        };

        const head = document.createElement('thead');
        addRow(head, header, 'th');
        const body = document.createElement('tbody');
        rows.forEach((cells) => addRow(body, cells, 'td'));
        table.append(head, body);
        block.append(table);
        return block;
    }
}

function buildTableBlocks(state: EditorState): DecorationSet {
    const tree = ensureSyntaxTree(state, state.doc.length, PARSE_TIMEOUT_MS) ?? syntaxTree(state);
    const blocks: Range<Decoration>[] = [];

    tree.iterate({
        enter: (node) => {
            if (node.name !== 'Table')
                return true;

            // A block takes whole lines, so a table inside a quote or a list keeps its Markdown.
            if (state.doc.lineAt(node.from).from === node.from && state.doc.lineAt(node.to).to === node.to) {
                const widget = new TableWidget(readTable(state, node.node), state.sliceDoc(node.from, node.to));
                blocks.push(Decoration.replace({ widget, block: true }).range(node.from, node.to));
            }

            return false;
        },
    });

    return Decoration.set(blocks);
}

/**
 * Draws the tables of a text that is only read as tables, in place of their Markdown. A memo keeps its tables as
 * text, so that they can be edited.
 */
export const tableBlocks: Extension = StateField.define<DecorationSet>({
    create: buildTableBlocks,
    update: (blocks, transaction) => {
        const isTreeChanged = syntaxTree(transaction.startState) !== syntaxTree(transaction.state);
        return transaction.docChanged || isTreeChanged ? buildTableBlocks(transaction.state) : blocks;
    },
    provide: (field) => EditorView.decorations.from(field),
});
