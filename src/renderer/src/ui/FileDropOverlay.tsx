import { useMessages } from '../i18n/useMessages';
import { useEffect, useState, type DragEvent as ReactDragEvent } from 'react';
import { useEditorStore, type EditorState } from '../store/editorStore';
import { openDroppedFiles } from '../store/fileActions';
import { countPictures } from '../store/pictureActions';

/** Whether a drag carries files from outside the window. Shapes dragged from the shape panel carry none. */
function hasFiles(event: DragEvent | ReactDragEvent): boolean {
    return event.dataTransfer?.types.includes('Files') ?? false;
}

/** A dialog in the window takes no dropped file. */
function isDialogOpen(state: EditorState): boolean {
    return state.helpTopic !== null || state.importRequest !== null || state.exportTarget !== null
        || state.isPreferencesOpen;
}

/**
 * Opens a file dragged onto the window, as Open in the File menu opens a chosen one. While files are dragged over the
 * window an overlay covers it and takes the drop, so no part of the editor reacts to them. Pictures go to the canvas
 * instead. An embedded editor opens no dropped file, because the app around it does.
 */
export function FileDropOverlay() {
    const messages = useMessages();
    const [isShown, setIsShown] = useState(false);

    useEffect(() => {
        const handleDrag = (event: DragEvent): void => {
            // The canvas has already taken a picture over it, and nothing else in the window does.
            if (!hasFiles(event) || event.defaultPrevented)
                return;

            // Without this the drop is refused everywhere outside the overlay.
            event.preventDefault();

            const isRefused = window.desktopApi.isEmbedded
                || isDialogOpen(useEditorStore.getState())
                || countPictures(event.dataTransfer) > 0;

            if (isRefused)
                event.dataTransfer!.dropEffect = 'none';
            else
                setIsShown(true);
        };
        const handleDrop = (event: DragEvent): void => {
            if (hasFiles(event))
                event.preventDefault();
        };

        window.addEventListener('dragenter', handleDrag);
        window.addEventListener('dragover', handleDrag);
        window.addEventListener('drop', handleDrop);
        return () => {
            window.removeEventListener('dragenter', handleDrag);
            window.removeEventListener('dragover', handleDrag);
            window.removeEventListener('drop', handleDrop);
        };
    }, []);

    if (!isShown)
        return null;

    // The overlay has no part that takes pointer events, so leaving it means leaving the window.
    return (
        <div
            className="file-drop-overlay"
            onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'copy';
            }}
            onDragLeave={(event) => {
                if (event.target === event.currentTarget)
                    setIsShown(false);
            }}
            onDrop={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setIsShown(false);

                if (hasFiles(event))
                    void openDroppedFiles(Array.from(event.dataTransfer.files));
            }}
        >
            <div className="file-drop-message">
                <strong>{messages.fileDrop.title}</strong>
                <span>{messages.fileDrop.types}</span>
            </div>
        </div>
    );
}
