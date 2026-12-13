import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { markdown, markdownKeymap, markdownLanguage } from '@codemirror/lang-markdown';
import { Annotation, EditorState, Transaction } from '@codemirror/state';
import { EditorView, keymap, placeholder } from '@codemirror/view';
import { useEffect, useRef } from 'react';
import { joinClassNames } from '../dom';
import { updateNode } from '../model/diagram';
import type { DiagramNode } from '../model/types';
import {
    beginGesture,
    commitDiagram,
    endGesture,
    openLinkTarget,
    setMemoHeight,
    useEditorStore,
} from '../store/editorStore';
import { MEMO_HEIGHT } from '../store/preferences';
import { livePreview } from './livePreview';
import { ResizeHandle } from './ResizeHandle';

// Memo of a box, edited in a live preview of its Markdown as in Obsidian. Typing with the focus in the memo is one
// step to undo when the focus leaves it, as in the other fields. A change made without the focus, such as a click on
// a checkbox, is a step of its own.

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

const leaveOnEscape = keymap.of([{
    key: 'Escape',
    run: (view) => {
        view.contentDOM.blur();
        return true;
    },
}]);

interface MemoFieldProps {
    node: DiagramNode;
    editLive: (patch: Partial<DiagramNode>) => void;
}

/** Give each node its own field, with `key`, so that undo inside the editor never crosses to another node. */
export function MemoField({ node, editLive }: MemoFieldProps) {
    const hostRef = useRef<HTMLDivElement>(null);
    const viewRef = useRef<EditorView | null>(null);
    const memoHeight = useEditorStore((state) => state.memoHeight);
    const isEditingRef = useRef(false);
    const latest = useRef({ node, editLive });
    latest.current = { node, editLive };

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
                doc: latest.current.node.memo,
                extensions: [
                    history(),
                    leaveOnEscape,
                    keymap.of([...markdownKeymap, ...defaultKeymap, ...historyKeymap]),
                    markdown({ base: markdownLanguage }),
                    EditorView.lineWrapping,
                    placeholder('이 상자에 대한 설명을 적습니다. 마크다운을 쓸 수 있습니다.'),
                    livePreview((href) => void openLinkTarget(href)),
                    memoTheme,
                    EditorView.contentAttributes.of({ 'aria-labelledby': 'node-memo-label' }),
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

                        const memo = update.state.doc.toString();

                        if (isEditingRef.current) {
                            latest.current.editLive({ memo });
                            return;
                        }

                        const { diagram } = useEditorStore.getState();
                        commitDiagram(updateNode(diagram, latest.current.node.id, { memo }));
                    }),
                ],
            }),
        });

        // Show a memo that changed outside the editor, such as by undo. The store tells of every change, even one that
        // React renders together with the change it takes back. Undo inside the editor does not go back past it.
        const stopFollowing = useEditorStore.subscribe((state) => {
            const memo = state.diagram.nodes.find((candidate) => candidate.id === latest.current.node.id)?.memo;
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

    return (
        <section className="panel-section">
            <label id="node-memo-label" className="field-label" onClick={() => viewRef.current?.focus()}>
                메모
            </label>
            <div className="memo-frame">
                <div
                    ref={hostRef}
                    className={joinClassNames('memo-editor', memoHeight !== null && 'is-sized')}
                    style={memoHeight === null ? undefined : { height: memoHeight }}
                />
                <ResizeHandle
                    dimension="height"
                    label="메모 높이"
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
