import type { ExportFormat, ExportPage, ExportTarget, OpenedFile, OpenFileSource } from '../../../shared/desktopApi';
import { DRAWIO_EXTENSION, FILE_EXTENSION, hasDiagramExtension, hasDrawioExtension } from '../../../shared/diagramFile';
import { drawDiagram, toPdfSvg, toPng } from '../canvas/imageExport';
import { isTypingTarget } from '../dom';
import { getMessages } from '../i18n/messages';
import { exportDrawio } from '../model/drawio/exportDrawio';
import { readDrawioPages } from '../model/drawio/xml';
import { parseDocument, serializeDocument } from '../model/fileFormat';
import { createDocument } from '../model/pages';
import type { DiagramDocument, DiagramPage } from '../model/types';
import {
    alignPageOrigins,
    getActivePage,
    getDocument,
    getPages,
    isDirty,
    loadDocument,
    markSaved,
    movePictures,
    openExportDialog,
    openImportDialog,
    setFileNotice,
    setPathCopyNotice,
    useEditorStore,
    type ImportSource,
} from './editorStore';
import { settlePendingWork } from './pendingWork';
import { bringPictures, embedPictures } from './pictureFiles';

/** Pages that an image export takes: the active page, or every page with something on it. */
export type ExportScope = 'page' | 'all';

/** Format chosen in the last export, which the next save dialog selects at first. */
let lastExportFormat: ExportFormat = 'png';

let pendingSave: Promise<boolean> | null = null;

export function getDocumentName(filePath: string | null): string {
    if (filePath === null)
        return getMessages().document.untitled;

    const fileName = filePath.split(/[\\/]/).pop() ?? filePath;
    return hasDiagramExtension(fileName) ? fileName.slice(0, -FILE_EXTENSION.length) : fileName;
}

/** Puts the path of the open file on the clipboard. Returns `false` for a document that has no file yet. */
export function copyFilePath(): boolean {
    const { filePath } = useEditorStore.getState();

    if (filePath === null)
        return false;

    window.desktopApi.writeClipboardText(filePath);
    setPathCopyNotice({ path: filePath });
    return true;
}

/** Opens the folder of the open file with the file selected. Returns `false` for a document that has no file yet. */
export function showFileInFolder(): boolean {
    const { filePath } = useEditorStore.getState();

    if (filePath === null)
        return false;

    window.desktopApi.showInFolder(filePath);
    return true;
}

export async function newDocument(): Promise<void> {
    if (!(await settleUnsavedChanges()))
        return;

    loadDocument(createDocument(), null);
    window.desktopApi.closeFile();
}

/**
 * Opens a Twin Turbo document, or shows the import dialog for a draw.io file. Unsaved changes are settled once the
 * file is chosen and read, and for a draw.io file once its import is confirmed.
 */
export async function openDocument(source: OpenFileSource = 'dialog'): Promise<void> {
    await openFrom(() => window.desktopApi.openFile(source));
}

/**
 * Opens a file dropped on the window as a chosen file opens. Of several files the first Twin Turbo document or draw.io
 * file opens.
 */
export async function openDroppedFiles(files: readonly File[]): Promise<void> {
    const file = files.find((candidate) => hasDiagramExtension(candidate.name) || hasDrawioExtension(candidate.name));

    if (file === undefined) {
        const messages = getMessages();
        const reason = messages.document.onlyDiagramFiles(FILE_EXTENSION, DRAWIO_EXTENSION);
        await reportError(messages.common.cannotOpenFile, new Error(reason));
        return;
    }

    await openFrom(() => window.desktopApi.openDroppedFile(file));
}

async function openFrom(read: () => Promise<OpenedFile | null>): Promise<void> {
    commitActiveField();
    let isDrawio = false;

    try {
        const opened = await read();

        if (opened === null)
            return;

        isDrawio = hasDrawioExtension(opened.path);

        if (isDrawio) {
            openImportDialog({ mode: 'open', source: readImportSource(opened.path, opened.content) });
            return;
        }

        const document = parseDocument(opened.content);

        if (!(await settleUnsavedChanges()))
            return;

        loadDocument(document, opened.path);
        alignPageOrigins();
        window.desktopApi.confirmOpened(opened.path);
    } catch (error) {
        const messages = getMessages();
        await reportError(isDrawio ? messages.document.cannotOpenDrawio : messages.common.cannotOpenFile, error);
    }
}

export async function importDrawioDocument(document: DiagramDocument, sourcePath: string): Promise<boolean> {
    if (!(await settleUnsavedChanges()))
        return false;

    loadDocument(document, null, sourcePath.replace(/\.drawio$/i, FILE_EXTENSION));
    alignPageOrigins();
    window.desktopApi.closeFile();
    return true;
}

/**
 * Asks for a Twin Turbo document or a draw.io file and shows its pages in the import dialog, which brings one of them
 * into the document.
 */
export async function importFile(): Promise<void> {
    commitActiveField();

    try {
        const file = await window.desktopApi.chooseImportFile();

        if (file !== null)
            openImportDialog({ mode: 'import', source: readImportSource(file.path, file.content) });
    } catch (error) {
        await reportError(getMessages().document.cannotImport, error);
    }
}

function readImportSource(path: string, content: string): ImportSource {
    return hasDrawioExtension(path)
        ? { kind: 'drawio', path, pages: readDrawioPages(content) }
        : { kind: 'ttd', path, document: parseDocument(content) };
}

/**
 * Writes a copy of the document in another format, chosen by the file type in the save dialog. The document keeps its
 * file and its unsaved state. A draw.io file takes every page. An image of a document with several pages then asks
 * whether to take the active page or all.
 */
export async function exportDocument(): Promise<void> {
    commitActiveField();
    const { filePath, suggestedPath, pages } = useEditorStore.getState();
    const path = filePath ?? suggestedPath;
    const format = lastExportFormat;
    const base = path !== null && hasDiagramExtension(path)
        ? path.slice(0, -FILE_EXTENSION.length)
        : getDocumentName(path);
    // A draw.io copy of an imported draw.io file must not replace that file.
    const isCopy = format === 'drawio' && filePath === null && suggestedPath !== null;
    const name = isCopy ? getMessages().document.copyName(base) : base;
    let target: ExportTarget | null;

    try {
        target = await window.desktopApi.chooseExportFile(`${name}.${format}`, format);
    } catch (error) {
        await reportError(getMessages().document.cannotExport, error);
        return;
    }

    if (target === null)
        return;

    lastExportFormat = target.format;

    if (target.format !== 'drawio' && pages.length > 1)
        openExportDialog(target);
    else
        await writeExport(target.format, 'page');
}

/** Writes the export to the file chosen in the save dialog. */
export async function writeExport(format: ExportFormat, scope: ExportScope): Promise<void> {
    const state = useEditorStore.getState();
    const pages = format === 'drawio' || scope === 'all' ? getPages(state) : [getActivePage(state)];

    try {
        await window.desktopApi.exportFile({ format, pages: await createExport(format, pages) });
    } catch (error) {
        await reportError(getMessages().document.cannotExport, error);
    }
}

async function createExport(format: ExportFormat, pages: DiagramPage[]): Promise<ExportPage[]> {
    const pictures = await embedPictures(pages.flatMap((page) => page.diagram.nodes));

    if (format === 'drawio')
        return [{ name: '', content: exportDrawio(pages, pictures) }];

    const images = pages.flatMap((page) => {
        const image = drawDiagram(page.diagram, pictures);
        return image === null ? [] : [{ name: page.name, image }];
    });

    if (images.length === 0) {
        const messages = getMessages().document;
        throw new Error(pages.length > 1 ? messages.noShapesOnAnyPage : messages.noShapes);
    }

    return Promise.all(images.map(async ({ name, image }) => {
        switch (format) {
            case 'png':
                return { name, content: await toPng(image) };

            case 'pdf':
                return { name, content: toPdfSvg(image) };

            case 'svg':
                return { name, content: image.toSvg() };
        }
    }));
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

/**
 * File of the document, which a document without one asks for, because the pictures that are coming into it go beside
 * its file. Resolves to `null` when the user gives none.
 */
export async function requireDocumentFile(): Promise<string | null> {
    if (useEditorStore.getState().filePath === null)
        await writeDocument({ asNewFile: false, overwrite: false, isAuto: false, isForPicture: true });

    return useEditorStore.getState().filePath;
}

export function isSaveInProgress(): boolean {
    return pendingSave !== null;
}

/**
 * Saves or gives up unsaved changes before the document is replaced or closed. A document with a file is saved
 * without asking, and so is the work beside it. Resolves to whether to go on.
 */
export async function settleUnsavedChanges(): Promise<boolean> {
    commitActiveField();

    if (!(await settlePendingWork()))
        return false;

    while (pendingSave)
        await pendingSave;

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
    /** The document needs a file before it takes a picture, which the dialog that asks for a path tells. */
    isForPicture?: boolean;
}

async function writeDocument(options: WriteOptions): Promise<boolean> {
    while (pendingSave)
        await pendingSave;

    pendingSave = saveSnapshot(options).finally(() => { pendingSave = null; });
    return pendingSave;
}

async function saveSnapshot({ asNewFile, overwrite, isAuto, isForPicture = false }: WriteOptions): Promise<boolean> {
    const state = useEditorStore.getState();
    const { filePath, suggestedPath } = state;
    const document = getDocument(state);

    if (isAuto && filePath === null)
        return false;

    try {
        const defaultPath = filePath ?? suggestedPath ?? `${getMessages().document.untitled}${FILE_EXTENSION}`;
        const path = asNewFile || filePath === null
            ? await window.desktopApi.chooseSaveFile(defaultPath, isForPicture)
            : filePath;

        if (path === null)
            return false;

        // A copy in another folder takes the pictures along, and its paths follow them once it is saved.
        const nodes = document.pages.flatMap((page) => page.diagram.nodes);
        const move = await bringPictures(nodes, filePath, path);
        const saved = move === null ? document : move.moveDocument(document);
        const result = await window.desktopApi.saveFile({ path, content: serializeDocument(saved), overwrite });

        switch (result.status) {
            case 'saved':
                if (move !== null)
                    movePictures(move);

                markSaved(saved, result.path);
                return true;

            case 'conflict':
                setFileNotice({ kind: 'conflict', content: result.content });
                return false;
        }
    } catch (error) {
        if (isAuto)
            setFileNotice({ kind: 'save-failed', message: getErrorMessage(error) });
        else
            await reportError(getMessages().document.cannotSave, error);

        return false;
    }
}

/** Applies the text field being edited, so that a save includes it. */
export function commitActiveField(): void {
    const active = document.activeElement;

    if (active instanceof HTMLElement && isTypingTarget(active))
        active.blur();
}

export async function reportError(message: string, error: unknown): Promise<void> {
    await window.desktopApi.showError(`${message}\n${getErrorMessage(error)}`);
}
