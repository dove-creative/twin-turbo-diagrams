import { useEffect, useState } from 'react';
import { hasUndoneOriginAlignment, redo, useEditorStore, type HistoryEntry } from '../store/editorStore';
import { IconButton } from './IconButton';
import { CloseIcon } from './icons';
import { useBottomPanelLift } from './BottomPanel';

/** How long the notice stays, in milliseconds. */
const NOTICE_DURATION = 10000;

/**
 * Tells, at the bottom of the canvas, that undo took back the alignment of the file's origin, which moves the whole
 * drawing on the screen. The notice offers to align the origin again, and goes with the next step.
 */
export function OriginNotice() {
    const entry = useEditorStore((state) => hasUndoneOriginAlignment(state) ? state.future[0] : null);
    const [closedEntry, setClosedEntry] = useState<HistoryEntry | null>(null);
    const liftStyle = useBottomPanelLift();

    useEffect(() => {
        if (entry === null)
            return undefined;

        const timer = window.setTimeout(() => setClosedEntry(entry), NOTICE_DURATION);
        return () => window.clearTimeout(timer);
    }, [entry]);

    if (entry === null || entry === closedEntry)
        return null;

    return (
        <div className="canvas-notice" role="status" style={liftStyle}>
            <p>원점 맞추기를 취소했습니다. 파일을 열 때의 좌표로 돌아가 그림이 그만큼 옮겨졌습니다.</p>
            <button type="button" className="button" onClick={redo}>
                다시 맞추기
            </button>
            <IconButton label="알림 닫기" onClick={() => setClosedEntry(entry)}>
                <CloseIcon size={16} />
            </IconButton>
        </div>
    );
}
