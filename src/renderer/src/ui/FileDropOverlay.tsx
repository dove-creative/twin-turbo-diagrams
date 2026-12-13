import { useEffect, useState, type DragEvent as ReactDragEvent } from 'react';
import { useEditorStore, type EditorState } from '../store/editorStore';
import { openDroppedFiles } from '../store/fileActions';

/** Whether a drag carries files from outside the window. Shapes dragged from the shape panel carry none. */
function hasFiles(event: DragEvent | ReactDragEvent): boolean {
    return event.dataTransfer?.types.includes('Files') ?? false;
}

/** A dialog in the window takes no dropped file. */
function isDialogOpen(state: EditorState): boolean {
    return state.helpTopic !== null || state.importRequest !== null || state.exportTarget !== null;
}

/**
 * Opens a file dragged onto the window, as 파일 → 열기 opens a chosen one. While files are dragged over the window an
 * overlay covers it and takes the drop, so no part of the editor reacts to them.
 */
export function FileDropOverlay() {
    const [isShown, setIsShown] = useState(false);

    useEffect(() => {
        const handleDrag = (event: DragEvent): void => {
            if (!hasFiles(event))
                return;

            // Without this the drop is refused everywhere outside the overlay.
            event.preventDefault();

            if (isDialogOpen(useEditorStore.getState()))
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
                <strong>놓으면 파일을 엽니다</strong>
                <span>.ttd 또는 .drawio 파일</span>
            </div>
        </div>
    );
}
