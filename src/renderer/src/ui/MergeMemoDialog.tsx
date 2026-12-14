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
                <h2 id="merge-memo-title">상자 합치기</h2>
                <IconButton label="닫기 (Esc)" onClick={cancelBoxMerge}>
                    <CloseIcon size={16} />
                </IconButton>
            </div>
            <div className="dialog-body">
                <p className="hint">두 상자에 모두 메모가 있습니다. 합친 상자에 남길 메모를 고르세요.</p>
                <div role="radiogroup" aria-label="남길 메모">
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
                <p className="hint">고르지 않은 상자의 메모는 사라집니다. 합친 뒤 Ctrl+Z로 되돌릴 수 있습니다.</p>
            </div>
            <div className="button-row">
                <button className="button" onClick={cancelBoxMerge}>취소</button>
                <button className="button primary" onClick={() => mergeBoxesKeeping(keptId)}>합치기</button>
            </div>
        </dialog>
    );
}
