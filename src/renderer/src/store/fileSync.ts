import { parseDocument, serializeDocument } from '../model/fileFormat';
import type { OpenedFile } from '../../../shared/desktopApi';
import {
    getDocument,
    isDirty,
    isEditingText,
    markSaved,
    reloadDocument,
    setFileNotice,
    useEditorStore,
    type EditorState,
} from './editorStore';
import { autoSaveDocument, getErrorMessage, isSaveInProgress, settleUnsavedChanges } from './fileActions';
import { refreshPictures } from './pictureFiles';

// Keeps the editor and its file in step, as an editor with auto save does: changes are saved a moment after the last
// edit, and changes that another program makes to the file show up at once.

const AUTO_SAVE_DELAY_MS = 1000;

/** Starts auto save, reloading on changes on disk, and saving before the window closes. Returns a stop function. */
export function startFileSync(): () => void {
    let timer: ReturnType<typeof setTimeout> | null = null;

    const schedule = (): void => {
        if (timer !== null)
            clearTimeout(timer);

        timer = canAutoSave(useEditorStore.getState()) ? setTimeout(runAutoSave, AUTO_SAVE_DELAY_MS) : null;
    };

    const runAutoSave = (): void => {
        timer = null;

        // A save in progress changes the state when it ends, which schedules the next one.
        if (!isSaveInProgress() && canAutoSave(useEditorStore.getState()))
            void autoSaveDocument();
    };

    const unsubscribe = useEditorStore.subscribe((state, previous) => {
        const isEdited = state.diagram !== previous.diagram
            || state.pages !== previous.pages
            || state.documentMemo !== previous.documentMemo;

        // A new edit tries again after a failed save.
        if (isEdited && state.fileNotice?.kind === 'save-failed') {
            setFileNotice(null);
            return;
        }

        const isRelevant = isEdited
            || state.savedDocument !== previous.savedDocument
            || state.gestureBase !== previous.gestureBase
            || isEditingText(state) !== isEditingText(previous)
            || state.filePath !== previous.filePath
            || state.fileNotice !== previous.fileNotice;

        if (isRelevant)
            schedule();
    });
    // The file given at launch may have opened, and its origin moved, before this subscription.
    schedule();
    const stopFileChanges = window.desktopApi.onFileChanged(handleFileChanged);
    const stopCloseRequests = window.desktopApi.onCloseRequested(() => void closeWindow());
    // Files of pictures are not followed one by one, so the editor looks at them when the user comes back to it.
    const refresh = (): void => void refreshPictures();
    window.addEventListener('focus', refresh);

    return () => {
        unsubscribe();
        stopFileChanges();
        stopCloseRequests();
        window.removeEventListener('focus', refresh);

        if (timer !== null)
            clearTimeout(timer);
    };
}

/** Shows the file's text after another program changed it. Resolves to whether the editor could read it. */
export function reloadFromDisk(content: string): boolean {
    let document;

    try {
        document = parseDocument(content);
    } catch (error) {
        setFileNotice({ kind: 'unreadable', message: getErrorMessage(error) });
        return false;
    }

    reloadDocument(document);
    window.desktopApi.acceptFileChange(content);
    // A program that changes the file may have changed or added pictures with it.
    void refreshPictures();
    return true;
}

function canAutoSave(state: EditorState): boolean {
    const notice = state.fileNotice?.kind;
    return state.filePath !== null
        && isDirty(state)
        && state.gestureBase === null
        && !isEditingText(state)
        && notice !== 'conflict'
        && notice !== 'save-failed';
}

function handleFileChanged({ path, content }: OpenedFile): void {
    const state = useEditorStore.getState();

    if (state.filePath !== path)
        return;

    // A file that holds what the editor shows changes nothing, so the editor only takes it as saved. Another window
    // that made the same edit, such as aligning the origin of the same file, saves such a file.
    if (state.gestureBase === null && !isSaveInProgress() && holdsDocument(state, content)) {
        markSaved(getDocument(state), path);
        window.desktopApi.acceptFileChange(content);
        return;
    }

    // Unsaved work in the editor is never replaced without asking.
    const hasOwnWork = isDirty(state)
        || state.gestureBase !== null
        || isEditingText(state)
        || isSaveInProgress();

    if (hasOwnWork)
        setFileNotice({ kind: 'conflict', content });
    else
        reloadFromDisk(content);
}

/** Whether a file's text holds the document that the editor shows, however the text is laid out. */
function holdsDocument(state: EditorState, content: string): boolean {
    try {
        return serializeDocument(parseDocument(content)) === serializeDocument(getDocument(state));
    } catch {
        return false;
    }
}

async function closeWindow(): Promise<void> {
    if (await settleUnsavedChanges())
        window.desktopApi.closeWindow();
}
