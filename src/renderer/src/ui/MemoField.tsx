import type { Messages } from '../i18n/messages';
import { useMessages } from '../i18n/useMessages';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { markdown, markdownKeymap, markdownLanguage } from '@codemirror/lang-markdown';
import { Annotation, Compartment, EditorState, Prec, Transaction, type Extension } from '@codemirror/state';
import { EditorView, keymap, placeholder } from '@codemirror/view';
import { useEffect, useRef } from 'react';
import { joinClassNames } from '../dom';
import type { Memo } from '../model/types';
import {
    beginGesture,
    commitMemo,
    endGesture,
    getMemo,
    openLinkTarget,
    setMemoHeight,
    updateMemo,
    useEditorStore,
} from '../store/editorStore';
import { MEMO_HEIGHT } from '../store/preferences';
import { livePreview } from './livePreview';
import { ResizeHandle } from './ResizeHandle';

// Memo of a box or of the whole file. Each part, the summary or the detail, is edited in a live preview of its Markdown
// as in Obsidian.
// Typing with the focus in the memo is one step to undo when the focus leaves it, as in the other fields. A change
// made without the focus, such as a click on a checkbox, is a step of its own.

/** Part of a memo: a short summary, and the detail that explains the box or file at length. */
export type MemoPart = keyof Memo;

/** Name and placeholder of a part of a memo in the editor's language. */
function getPartTexts(part: MemoPart, isFile: boolean, messages: Messages): { label: string; placeholder: string } {
    const { memo } = messages;
    return part === 'summary'
        ? { label: memo.summary, placeholder: isFile ? memo.fileSummaryPlaceholder : memo.summaryPlaceholder }
        : { label: memo.detail, placeholder: isFile ? memo.fileDetailPlaceholder : memo.detailPlaceholder };
}

/** Marks a transaction that brings in a memo changed outside the editor, such as by undo or by another program. */
const outsideChange = Annotation.define<boolean>();

const memoTheme = EditorView.theme({
    '&': { maxHeight: '480px', fontSize: '13px' },
    '&.cm-focused': { outline: 'none' },
    '.cm-scroller': { fontFamily: 'inherit', lineHeight: '1.55', overflow: 'auto' },
    '.cm-content': { minHeight: '164px', padding: '8px 0' },
    '.cm-line': { padding: '0 10px' },
    // CodeMirror sets the placeholder inline-block, so a placeholder that wraps makes the first line, and the caret on
    // it, as tall as all of its lines. Plain inline text keeps the caret one line tall.
    '.cm-placeholder': { color: '#9ca3af', display: 'inline' },
});

/** A summary is short, so its box starts at three lines and grows less far, in place of the memo's sizes. */
const summaryTheme = Prec.high(EditorView.theme({
    '&': { maxHeight: '240px' },
    '.cm-content': { minHeight: '78px' },
}));

const leaveOnEscape = keymap.of([{
    key: 'Escape',
    run: (view) => {
        view.contentDOM.blur();
        return true;
    },
}]);

interface MemoProps {
    /** Node that the memo belongs to, or `null` for the memo of the whole file. */
    nodeId: string | null;
    /**
     * Fills its share of the bottom panel without a label, in place of a section of the property panel. The user
     * sizes the detail box of the property panel.
     */
    fillsPanel?: boolean;
}

/**
 * Both parts of a memo, the summary ahead of the detail. Each node, and each file that opens, has fields of its own, so
 * that undo inside the editor never crosses to another memo.
 */
export function MemoFields({ nodeId, fillsPanel }: MemoProps) {
    const loadCount = useEditorStore((state) => state.loadCount);
    const owner = nodeId === null ? `file-${loadCount}` : `node-${nodeId}`;
    return (
        <>
            <MemoField key={`${owner}-summary`} nodeId={nodeId} part="summary" fillsPanel={fillsPanel} />
            <MemoField key={`${owner}-detail`} nodeId={nodeId} part="detail" fillsPanel={fillsPanel} />
        </>
    );
}

interface MemoFieldProps extends MemoProps {
    part: MemoPart;
}

/** A field stays with the memo that it was made for. */
export function MemoField({ nodeId, part, fillsPanel = false }: MemoFieldProps) {
    const messages = useMessages();
    const hostRef = useRef<HTMLDivElement>(null);
    const viewRef = useRef<EditorView | null>(null);
    const memoHeight = useEditorStore((state) => state.memoHeight);
    const isEditingRef = useRef(false);
    const { label, placeholder: placeholderText } = getPartTexts(part, nodeId === null, messages);
    const labelId = `memo-${part}-label`;
    // The placeholder and the name of the editor follow the language, which may change while it is open.
    const textCompartment = useRef(new Compartment()).current;
    const textExtensions: Extension = [
        placeholder(placeholderText),
        // The bottom panel shows no labels, so the editor carries its name.
        EditorView.contentAttributes.of(fillsPanel ? { 'aria-label': label } : { 'aria-labelledby': labelId }),
    ];

    useEffect(() => {
        const finishEditing = (): void => {
            if (!isEditingRef.current)
                return;

            isEditingRef.current = false;
            endGesture();
        };

        const view = new EditorView({
            parent: hostRef.current!,
            state: EditorState.create({
                doc: getMemo(useEditorStore.getState(), nodeId)?.[part] ?? '',
                extensions: [
                    history(),
                    leaveOnEscape,
                    keymap.of([...markdownKeymap, ...defaultKeymap, ...historyKeymap]),
                    markdown({ base: markdownLanguage }),
                    EditorView.lineWrapping,
                    textCompartment.of(textExtensions),
                    livePreview((href) => void openLinkTarget(href)),
                    memoTheme,
                    part === 'summary' ? summaryTheme : [],
                    EditorView.domEventHandlers({
                        focus: () => {
                            if (!isEditingRef.current) {
                                isEditingRef.current = true;
                                beginGesture();
                            }
                        },
                        blur: finishEditing,
                    }),
                    EditorView.updateListener.of((update) => {
                        if (!update.docChanged || update.transactions.some((tr) => tr.annotation(outsideChange)))
                            return;

                        const patch = { [part]: update.state.doc.toString() };

                        if (isEditingRef.current)
                            updateMemo(nodeId, patch);
                        else
                            commitMemo(nodeId, patch);
                    }),
                ],
            }),
        });

        // Show a memo that changed outside the editor, such as by undo. The store tells of every change, even one that
        // React renders together with the change it takes back. Undo inside the editor does not go back past it.
        const stopFollowing = useEditorStore.subscribe((state) => {
            const memo = getMemo(state, nodeId)?.[part];
            const text = view.state.doc.toString();

            if (memo === undefined || memo === text)
                return;

            view.dispatch({
                changes: { from: 0, to: text.length, insert: memo },
                annotations: [outsideChange.of(true), Transaction.addToHistory.of(false)],
            });
        });

        viewRef.current = view;
        return () => {
            stopFollowing();
            finishEditing();
            view.destroy();
            viewRef.current = null;
        };
    }, []);

    useEffect(() => {
        viewRef.current?.dispatch({ effects: textCompartment.reconfigure(textExtensions) });
    }, [label, placeholderText]);

    if (fillsPanel)
        return <div ref={hostRef} className={`memo-editor is-filling memo-${part}`} />;

    const labelElement = (
        <label id={labelId} className="field-label" onClick={() => viewRef.current?.focus()}>
            {label}
        </label>
    );

    // The summary grows with its text, and the user sizes the detail under it.
    if (part === 'summary') {
        return (
            <section className="panel-section">
                {labelElement}
                <div ref={hostRef} className="memo-editor memo-summary" />
            </section>
        );
    }

    return (
        <section className="panel-section">
            {labelElement}
            <div className="memo-frame">
                <div
                    ref={hostRef}
                    className={joinClassNames('memo-editor', memoHeight !== null && 'is-sized')}
                    style={memoHeight === null ? undefined : { height: memoHeight }}
                />
                <ResizeHandle
                    dimension="height"
                    label={messages.memo.detailHeight}
                    className="memo-resize-handle"
                    getSize={() => hostRef.current?.getBoundingClientRect().height ?? MEMO_HEIGHT.min}
                    getMaxSize={() => MEMO_HEIGHT.max}
                    minSize={MEMO_HEIGHT.min}
                    onResize={setMemoHeight}
                    onReset={() => setMemoHeight(null, true)}
                />
            </div>
        </section>
    );
}
