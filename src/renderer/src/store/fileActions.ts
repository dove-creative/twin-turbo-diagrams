import { isTypingTarget } from '../dom';
import { createEmptyDiagram } from '../model/diagram';
import { FILE_EXTENSION, parseDiagram, serializeDiagram } from '../model/fileFormat';
import { isDirty, loadDocument, markSaved, setFileNotice, useEditorStore } from './editorStore';

export const UNTITLED_DOCUMENT_NAME = '제목 없는 다이어그램';

let isSaving = false;

export function getDocumentName(filePath: string | null): string {
    if (filePath === null)
        return UNTITLED_DOCUMENT_NAME;

    const fileName = filePath.split(/[\\/]/).pop() ?? filePath;
    return fileName.toLowerCase().endsWith(FILE_EXTENSION)
        ? fileName.slice(0, -FILE_EXTENSION.length)
        : fileName.replace(/\.json$/i, '');
}

export async function newDocument(): Promise<void> {
    if (!(await settleUnsavedChanges()))
        return;

    loadDocument(createEmptyDiagram(), null);
    window.desktopApi.closeFile();
}

export async function openDocument(recentId?: string): Promise<void> {
    if (!(await settleUnsavedChanges()))
        return;

    try {
        const opened = await window.desktopApi.openFile(recentId);

        if (opened !== null) {
            loadDocument(parseDiagram(opened.content), opened.path);
            window.desktopApi.confirmOpened(opened.path);
        }
    } catch (error) {
        await reportError('파일을 열 수 없습니다.', error);
    }
}

/** Saves the document, asking for a path when it has none or when `asNewFile` is set. */
export function saveDocument(asNewFile = false): Promise<boolean> {
    commitActiveField();
    return writeDocument({ asNewFile, overwrite: false, isAuto: false });
}

/** Saves the document to its file without asking anything, unless another program changed the file meanwhile. */
export function autoSaveDocument(): Promise<boolean> {
    return writeDocument({ asNewFile: false, overwrite: false, isAuto: true });
}

/** Saves the editor's version over a file that another program changed. */
export function overwriteDocument(): Promise<boolean> {
    commitActiveField();
    return writeDocument({ asNewFile: false, overwrite: true, isAuto: false });
}

export function isSaveInProgress(): boolean {
    return isSaving;
}

/**
 * Saves or gives up unsaved changes before the document is replaced or closed. A document with a file is saved
 * without asking. Resolves to whether to go on.
 */
export async function settleUnsavedChanges(): Promise<boolean> {
    commitActiveField();

    const state = useEditorStore.getState();

    if (!isDirty(state))
        return true;

    if (state.filePath !== null && state.fileNotice?.kind !== 'conflict' && await autoSaveDocument())
        return true;

    const choice = await window.desktopApi.askUnsavedChanges(useEditorStore.getState().fileNotice?.kind === 'conflict');

    if (choice === 'discard')
        return true;

    return choice === 'save' && await writeDocument({ asNewFile: false, overwrite: true, isAuto: false });
}

export function getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

interface WriteOptions {
    asNewFile: boolean;
    overwrite: boolean;
    /** An automatic save neither asks for a path nor shows errors in a dialog. */
    isAuto: boolean;
}

async function writeDocument({ asNewFile, overwrite, isAuto }: WriteOptions): Promise<boolean> {
    const { diagram, filePath } = useEditorStore.getState();

    if (isAuto && filePath === null)
        return false;

    isSaving = true;

    try {
        const result = await window.desktopApi.saveFile({
            path: asNewFile ? null : filePath,
            content: serializeDiagram(diagram),
            suggestedPath: filePath ?? `${UNTITLED_DOCUMENT_NAME}${FILE_EXTENSION}`,
            overwrite,
        });

        switch (result.status) {
            case 'saved':
                markSaved(diagram, result.path);
                return true;

            case 'conflict':
                setFileNotice({ kind: 'conflict', content: result.content });
                return false;

            case 'canceled':
                return false;
        }
    } catch (error) {
        if (isAuto)
            setFileNotice({ kind: 'save-failed', message: getErrorMessage(error) });
        else
            await reportError('파일을 저장할 수 없습니다.', error);

        return false;
    } finally {
        isSaving = false;
    }
}

/** Applies the text field being edited, so that a save includes it. */
function commitActiveField(): void {
    const active = document.activeElement;

    if (active instanceof HTMLElement && isTypingTarget(active))
        active.blur();
}

async function reportError(message: string, error: unknown): Promise<void> {
    await window.desktopApi.showError(`${message}\n${getErrorMessage(error)}`);
}
