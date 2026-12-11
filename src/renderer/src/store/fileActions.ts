import { isTypingTarget } from '../dom';
import { createEmptyDiagram } from '../model/diagram';
import { FILE_EXTENSION, parseDiagram, serializeDiagram } from '../model/fileFormat';
import { isDirty, loadDocument, markSaved, useEditorStore } from './editorStore';

export const UNTITLED_DOCUMENT_NAME = '제목 없는 다이어그램';

export function getDocumentName(filePath: string | null): string {
    if (filePath === null)
        return UNTITLED_DOCUMENT_NAME;

    const fileName = filePath.split(/[\\/]/).pop() ?? filePath;
    return fileName.toLowerCase().endsWith(FILE_EXTENSION)
        ? fileName.slice(0, -FILE_EXTENSION.length)
        : fileName.replace(/\.json$/i, '');
}

export async function newDocument(): Promise<void> {
    if (await confirmDiscardChanges())
        loadDocument(createEmptyDiagram(), null);
}

export async function openDocument(): Promise<void> {
    if (!(await confirmDiscardChanges()))
        return;

    try {
        const opened = await window.desktopApi.openFile();

        if (opened !== null)
            loadDocument(parseDiagram(opened.content), opened.path);
    } catch (error) {
        await reportError('파일을 열 수 없습니다.', error);
    }
}

export async function saveDocument(asNewFile = false): Promise<void> {
    // Apply the text field being edited so the saved file includes it.
    const active = document.activeElement;

    if (active instanceof HTMLElement && isTypingTarget(active))
        active.blur();

    const { diagram, filePath } = useEditorStore.getState();

    try {
        const savedPath = await window.desktopApi.saveFile({
            path: asNewFile ? null : filePath,
            content: serializeDiagram(diagram),
            suggestedPath: filePath ?? `${UNTITLED_DOCUMENT_NAME}${FILE_EXTENSION}`,
        });

        if (savedPath !== null)
            markSaved(diagram, savedPath);
    } catch (error) {
        await reportError('파일을 저장할 수 없습니다.', error);
    }
}

async function confirmDiscardChanges(): Promise<boolean> {
    return !isDirty(useEditorStore.getState()) || await window.desktopApi.confirmDiscard();
}

async function reportError(message: string, error: unknown): Promise<void> {
    const detail = error instanceof Error ? error.message : String(error);
    await window.desktopApi.showError(`${message}\n${detail}`);
}
