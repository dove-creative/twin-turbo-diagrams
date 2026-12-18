import { useMessages } from '../i18n/useMessages';
import { useEffect, useRef, useState } from 'react';
import { describeNode } from '../model/selectionReference';
import type { DiagramNode } from '../model/types';
import { cancelBoxMerge, mergeBoxesKeeping, useEditorStore } from '../store/editorStore';
import { IconButton } from './IconButton';
import { CloseIcon } from './icons';

/** First line of a memo with text, shortened to fit a line of the dialog. */
function getMemoPreview(node: DiagramNode): string {
    const text = [node.summary, node.detail].find((memo) => memo.trim() !== '') ?? '';
    const line = text.trim().split('\n')[0].trim();
    return line.length > 60 ? `${line.slice(0, 60)}…` : line;
}

/** Asks which memo stays when two boxes that were selected together, both with memos, merge. */
export function MergeMemoDialog({ firstId, secondId }: { firstId: string; secondId: string }) {
    const messages = useMessages();
    const diagram = useEditorStore((state) => state.diagram);
    const ref = useRef<HTMLDialogElement>(null);
    const [keptId, setKeptId] = useState(firstId);
    const nodes = [firstId, secondId]
        .map((id) => diagram.nodes.find((node) => node.id === id))
        .filter((node) => node !== undefined);

    useEffect(() => {
        const dialog = ref.current!;
        dialog.showModal();
        // Enter merges at once.
        dialog.querySelector<HTMLButtonElement>('.primary')?.focus();
        return () => dialog.close();
    }, []);

    return (
        <dialog
            ref={ref}
            className="dialog file-dialog"
            aria-labelledby="merge-memo-title"
            onKeyDown={(event) => event.stopPropagation()}
            onCancel={(event) => {
                event.preventDefault();
                cancelBoxMerge();
            }}
        >
            <div className="panel-header">
                <h2 id="merge-memo-title">{messages.mergeMemo.title}</h2>
                <IconButton label={messages.common.close} onClick={cancelBoxMerge}>
                    <CloseIcon size={16} />
                </IconButton>
            </div>
            <div className="dialog-body">
                <p className="hint">{messages.mergeMemo.hint}</p>
                <div role="radiogroup" aria-label={messages.mergeMemo.kept}>
                    {nodes.map((node) => (
                        <label key={node.id} className="checkbox-row merge-memo-option">
                            <input
                                type="radio"
                                name="kept-memo"
                                checked={keptId === node.id}
                                onChange={() => setKeptId(node.id)}
                            />
                            <span>
                                <span className="merge-memo-name">{describeNode(node)}</span>
                                <span className="merge-memo-preview">{getMemoPreview(node)}</span>
                            </span>
                        </label>
                    ))}
                </div>
                <p className="hint">{messages.mergeMemo.warning}</p>
            </div>
            <div className="button-row">
                <button className="button" onClick={cancelBoxMerge}>{messages.common.cancel}</button>
                <button className="button primary" onClick={() => mergeBoxesKeeping(keptId)}>
                    {messages.mergeMemo.merge}
                </button>
            </div>
        </dialog>
    );
}
