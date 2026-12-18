import { useMessages } from '../i18n/useMessages';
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
    const messages = useMessages();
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
            <p>{messages.originNotice.undone}</p>
            <button type="button" className="button" onClick={redo}>
                {messages.originNotice.alignAgain}
            </button>
            <IconButton label={messages.originNotice.close} onClick={() => setClosedEntry(entry)}>
                <CloseIcon size={16} />
            </IconButton>
        </div>
    );
}
