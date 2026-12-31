import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { joinClassNames } from '../dom';
import { TEXT_PADDING } from '../model/constants';
import { getAttachNode } from '../model/blockArrow';
import { findCellIndex, getCellRect, hasGrid } from '../model/grid';
import { normalizeColor, readHtmlRuns, writeHtmlRuns } from '../model/htmlText';
import { DEFAULT_TEXT_COLOR, getTextRuns, PLAIN_STYLE, TEXT_STYLE_NAMES, type TextStyleName } from '../model/richText';
import { getLineHeight } from '../model/textMeasure';
import type { CellRef, DiagramNode, TextStyle } from '../model/types';
import { commitNodeText, connectTextEditor, setTextEditorStyle, type Viewport } from '../store/editorStore';

interface TextEditorProps {
    node: DiagramNode;
    cellRef: CellRef;
    viewport: Viewport;
}

/** Keys that toggle a style of the selected text with Ctrl. They are codes, so a Korean input mode keeps them. */
const STYLE_KEYS: Partial<Record<string, TextStyleName>> = { KeyB: 'bold', KeyI: 'italic', KeyU: 'underline' };

/** Styles of the selected text, or of the text typed next at the caret, as the browser's editing engine sees them. */
function queryTextStyle(): TextStyle {
    return {
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
        color: normalizeColor(document.queryCommandValue('foreColor')) ?? DEFAULT_TEXT_COLOR,
    };
}

/** Flex alignment that places the text block at the cell's vertical alignment. */
const VERTICAL_PLACEMENT = { top: 'flex-start', middle: 'center', bottom: 'flex-end' } as const;

/** Part of its width that the editor of a widening text moves left by, so that it widens away from its alignment. */
const WIDENING_SHIFT = { left: 0, center: 0.5, right: 1 } as const;

/**
 * Inline editor placed over a cell's label. Text styles apply to the selected text, from the keyboard or from the
 * property panel. Escape, Ctrl+Enter or a click elsewhere applies the text.
 */
export function TextEditor({ node, cellRef, viewport }: TextEditorProps) {
    const cell = node.cells[Math.max(0, findCellIndex(node, cellRef))];
    const contentRef = useRef<HTMLDivElement>(null);
    const isCommittedRef = useRef(false);
    /** Selected text kept while a color picker of the property panel has the focus. */
    const keptRangeRef = useRef<Range | null>(null);

    /** Puts the focus and the kept selection back after a color picker took them. */
    const restoreFocus = (): void => {
        const content = contentRef.current!;

        if (document.activeElement === content)
            return;

        content.focus();

        if (keptRangeRef.current !== null) {
            window.getSelection()?.removeAllRanges();
            window.getSelection()?.addRange(keptRangeRef.current);
        }
    };

    // The editor reads the cell's text only when it opens.
    useLayoutEffect(() => {
        const content = contentRef.current!;
        // A last empty line needs a break of its own to show, as browsers ignore a break that ends a block.
        content.innerHTML = writeHtmlRuns(getTextRuns(cell), PLAIN_STYLE) + (cell.text.endsWith('\n') ? '<br>' : '');
        content.focus();

        const range = document.createRange();
        range.selectNodeContents(content);
        window.getSelection()?.removeAllRanges();
        window.getSelection()?.addRange(range);

        // Text typed into an empty cell takes the cell's styles.
        if (cell.text === '') {
            for (const name of TEXT_STYLE_NAMES) {
                if (cell[name])
                    document.execCommand(name);
            }

            if (cell.color !== DEFAULT_TEXT_COLOR)
                document.execCommand('foreColor', false, cell.color);
        }
    }, []);

    useEffect(() => {
        const content = contentRef.current!;
        const reportStyle = (): void => {
            const selection = window.getSelection();

            if (selection !== null && selection.rangeCount > 0 && content.contains(selection.anchorNode))
                setTextEditorStyle(queryTextStyle());
        };

        connectTextEditor({
            applyStyle: (style, isEnabled) => {
                if (queryTextStyle()[style] !== isEnabled)
                    document.execCommand(style);

                reportStyle();
            },
            applyColor: (color) => {
                restoreFocus();
                document.execCommand('foreColor', false, color);
                reportStyle();
            },
        });
        document.addEventListener('selectionchange', reportStyle);
        reportStyle();

        return () => {
            document.removeEventListener('selectionchange', reportStyle);
            connectTextEditor(null);
        };
    }, []);

    const commit = (): void => {
        if (isCommittedRef.current)
            return;

        isCommittedRef.current = true;
        commitNodeText(node.id, cellRef, readHtmlRuns(contentRef.current!, PLAIN_STYLE));
    };

    const { zoom } = viewport;
    const isText = node.type === 'text';
    // A text whose size the user set wraps in its width, and the others widen as their text grows.
    const widens = isText && !node.fixedSize;
    const shift = widens ? WIDENING_SHIFT[cell.align] : 0;
    // The text of an arrow stays within its shaft.
    const area = hasGrid(node) ? getCellRect(node, cell) : getAttachNode(node);
    const lineHeight = getLineHeight(cell) * zoom;
    const areaHeight = area.height * zoom;
    // A line higher than its cell reaches past the cell's edges evenly, as it does outside the editor.
    const height = isText ? areaHeight : Math.max(areaHeight, lineHeight);
    const style: CSSProperties = {
        left: (area.x + area.width * shift) * zoom + viewport.x,
        top: area.y * zoom + viewport.y - (height - areaHeight) / 2,
        transform: shift === 0 ? undefined : `translateX(${-shift * 100}%)`,
        width: widens ? undefined : area.width * zoom,
        height: isText ? undefined : height,
        minWidth: widens ? Math.max(area.width, 48) * zoom : undefined,
        minHeight: isText ? height : undefined,
        padding: `${(isText ? TEXT_PADDING : 0) * zoom}px ${TEXT_PADDING * zoom}px`,
        fontSize: cell.fontSize * zoom,
        lineHeight: `${lineHeight}px`,
        alignItems: VERTICAL_PLACEMENT[cell.verticalAlign],
    };

    return (
        <div
            className={joinClassNames('text-editor', widens && 'is-text')}
            style={style}
            // A press on the padding keeps the text and its selection.
            onMouseDown={(event) => {
                if (event.target === event.currentTarget)
                    event.preventDefault();
            }}
        >
            <div
                ref={contentRef}
                className="text-editor-content"
                style={{ minHeight: lineHeight, textAlign: cell.align }}
                contentEditable
                suppressContentEditableWarning
                spellCheck={false}
                role="textbox"
                aria-multiline="true"
                onBlur={(event) => {
                    const target = event.relatedTarget;

                    // A color picker that colors this text keeps the editor open until it lets go of the focus.
                    if (target instanceof HTMLElement && target.closest('[data-keeps-text-editor]') !== null) {
                        const selection = window.getSelection();
                        keptRangeRef.current = selection !== null && selection.rangeCount > 0
                            ? selection.getRangeAt(0).cloneRange()
                            : null;
                        target.addEventListener('blur', (blur) => {
                            if (blur.relatedTarget !== contentRef.current)
                                commit();
                        }, { once: true });
                        return;
                    }

                    commit();
                }}
                onPaste={(event) => {
                    // Pasted text takes the style at the caret instead of the styles of its source.
                    event.preventDefault();
                    document.execCommand('insertText', false, event.clipboardData.getData('text/plain'));
                }}
                onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing)
                        return;

                    const hasModifier = event.ctrlKey || event.metaKey;

                    if (event.key === 'Escape' || (event.key === 'Enter' && hasModifier)) {
                        event.preventDefault();
                        commit();
                        return;
                    }

                    // A line break, rather than a new paragraph, keeps the text in one block.
                    if (event.key === 'Enter') {
                        event.preventDefault();
                        document.execCommand('insertLineBreak');
                        return;
                    }

                    const textStyle = hasModifier && !event.altKey && !event.shiftKey
                        ? STYLE_KEYS[event.code]
                        : undefined;

                    if (textStyle !== undefined) {
                        event.preventDefault();
                        document.execCommand(textStyle);
                        setTextEditorStyle(queryTextStyle());
                    }
                }}
            />
        </div>
    );
}
