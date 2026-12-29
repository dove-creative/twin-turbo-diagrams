import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, extname, isAbsolute, relative } from 'node:path';
import * as electron from 'electron';
import { FileSystemAdapter, normalizePath, Notice, TFile, type App } from 'obsidian';
import { DocumentFile, type WriteResult } from '../main/documentFile';
import { writeExportPages } from '../main/exportFile';
import { getExportFilters, getExportFormat, getOpenFilters } from '../main/fileTypes';
import { resolveLink } from '../main/links';
import { getMessages, setLanguage } from '../main/messages';
import { addPicture, copyPictures, readPicture } from '../main/pictures';
import type {
    DesktopApi,
    ExportFormat,
    ExportRequest,
    ExportTarget,
    OpenedFile,
    PictureResult,
    SaveRequest,
    SaveResult,
} from '../shared/desktopApi';
import { DRAWIO_EXTENSION, FILE_EXTENSION, hasDiagramExtension, hasDrawioExtension } from '../shared/diagramFile';
import type { Language } from '../shared/language';
import { getPictureType } from '../shared/pictures';
import { getPluginMessages } from './messages';

/** Modules of Electron's main process, which Obsidian gives its plugins. */
const { remote } = electron as unknown as {
    remote: Pick<typeof electron, 'dialog' | 'shell'> & {
        /** The Electron of an Obsidian installer may be older than that of the editor and list formats instead. */
        clipboard: electron.Clipboard & { availableFormats?(): string[] };
        getCurrentWindow(): electron.BrowserWindow;
    };
};

/** Formats that the editor exports to. A PDF needs a window of the desktop editor to print it. */
const EXPORT_FORMATS: readonly ExportFormat[] = ['png', 'svg', 'drawio'];

/** Files besides diagrams and pictures that open in a tab of Obsidian. Others open in the program of the system. */
const TAB_EXTENSIONS = new Set(['.md', '.canvas', '.base', '.pdf']);

/** Time that an error stays on the screen. */
const ERROR_NOTICE_MS = 10000;

const ignore = (): void => {};

/** Stands for what only the editor's own window asks for. */
async function refuse(): Promise<never> {
    throw new Error('The editor does not do this inside Obsidian.');
}

export function getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

/**
 * Does for the page of one tab what the main process does for the window of the desktop editor. It works on the files
 * themselves, as the desktop editor does, so that both notice each other's changes to a file, and Obsidian sees the
 * changes as those of any other program.
 */
export class EditorHost implements DesktopApi {
    readonly isEmbedded = true;

    private readonly documentFile = new DocumentFile((path, content) => {
        this.changeListeners.forEach((listener) => listener({ path, content }));
    });
    private readonly changeListeners = new Set<(file: OpenedFile) => void>();
    private exportTarget: ExportTarget | null = null;
    private lastWrite: Promise<unknown> = Promise.resolve();
    private isClosed = false;

    constructor(private readonly app: App, private readonly file: TFile) {}

    /** Path of the file on the disk, which follows the file as Obsidian moves it. */
    get path(): string {
        return this.adapter.getFullPath(this.file.path);
    }

    private get adapter(): FileSystemAdapter {
        const { adapter } = this.app.vault;

        if (!(adapter instanceof FileSystemAdapter))
            throw new Error('The vault is not a folder on the disk.');

        return adapter;
    }

    // Document

    /** Reads the document and follows its file from then on. */
    async readDocument(): Promise<string> {
        const { path } = this;
        const content = await readFile(path, 'utf8');
        this.documentFile.follow(path, content);
        return content;
    }

    async saveFile({ content, overwrite }: SaveRequest): Promise<SaveResult> {
        // The page may still run for a moment after its tab closed, which has saved the document by then.
        if (this.isClosed)
            return { status: 'saved', path: this.path };

        // The file may have moved since the page learned its path.
        const result = await this.write(content, overwrite);
        return result.status === 'conflict' ? result : { status: 'saved', path: this.path };
    }

    acceptFileChange(content: string): void {
        this.documentFile.acceptChange(content);
    }

    onFileChanged(listener: (file: OpenedFile) => void): () => void {
        this.changeListeners.add(listener);
        return () => this.changeListeners.delete(listener);
    }

    /** Goes on with the file after Obsidian moved it. */
    followFile(): void {
        this.documentFile.move(this.path);
    }

    /**
     * Saves the last changes of the page, given as the text of the document, and stops following the file. Changes
     * that would undo those of another program go to a new file instead, because the tab can no longer ask.
     */
    async close(unsavedText: string | null): Promise<void> {
        if (this.isClosed)
            return;

        this.isClosed = true;

        try {
            // A deleted file stays deleted.
            if (unsavedText !== null && existsSync(this.path)) {
                const result = await this.write(unsavedText, false);

                if (result.status === 'conflict')
                    await this.saveConflictCopy(unsavedText);
            }
        } catch (error) {
            await this.showError(`${getPluginMessages().cannotSave(this.file.name)}\n${getErrorMessage(error)}`);
        } finally {
            this.documentFile.dispose();
        }
    }

    /** Writes one text after another, so that no write takes one still under way for a change of another program. */
    private write(content: string, overwrite: boolean): Promise<WriteResult> {
        const write = this.lastWrite.then(() => this.documentFile.write(this.path, content, overwrite));
        this.lastWrite = write.catch(ignore);
        return write;
    }

    private async saveConflictCopy(content: string): Promise<void> {
        const messages = getPluginMessages();
        const folder = this.file.parent?.path ?? '';
        const copy = await createDiagramFile(this.app, folder, messages.conflictCopy(this.file.basename), content);
        new Notice(messages.conflictSaved(this.file.name, copy.name), ERROR_NOTICE_MS);
    }

    // Pictures

    addPicture(file: File, name: string, content: Uint8Array): Promise<string> {
        return addPicture({ name, content, sourcePath: electron.webUtils.getPathForFile(file) }, this.path);
    }

    copyPictures(paths: string[], fromDocument: string): Promise<[string, string][]> {
        return copyPictures(paths, fromDocument, this.path);
    }

    readPicture(path: string, _documentPath: string, knownVersion: string | null): Promise<PictureResult> {
        return readPicture(path, this.path, knownVersion);
    }

    async clearClipboardPicture(): Promise<void> {
        const { clipboard } = remote;
        const formats = clipboard.availableFormats?.();
        const has = async (format: string): Promise<boolean> => formats?.includes(format) ?? clipboard.has(format);

        if (await has('image/png') || !await has('text/plain'))
            clipboard.clear();
    }

    // Import and export

    async chooseImportFile(): Promise<OpenedFile | null> {
        const { canceled, filePaths: [path] } = await remote.dialog.showOpenDialog(remote.getCurrentWindow(), {
            title: getMessages().importTitle,
            defaultPath: dirname(this.path),
            properties: ['openFile'],
            filters: getOpenFilters(),
        });

        if (canceled || !path)
            return null;

        if (!hasDiagramExtension(path) && !hasDrawioExtension(path))
            throw new Error(getMessages().chooseDiagramFile(FILE_EXTENSION, DRAWIO_EXTENSION));

        return { path, content: await readFile(path, 'utf8') };
    }

    async chooseExportFile(suggestedPath: string, format: ExportFormat): Promise<ExportTarget | null> {
        const { canceled, filePath } = await remote.dialog.showSaveDialog(remote.getCurrentWindow(), {
            title: getMessages().exportTitle,
            defaultPath: suggestedPath,
            filters: getExportFilters(format, EXPORT_FORMATS),
        });

        if (canceled || !filePath)
            return null;

        this.exportTarget = { format: getExportFormat(filePath, EXPORT_FORMATS), path: filePath };
        return this.exportTarget;
    }

    async exportFile({ format, pages }: ExportRequest): Promise<void> {
        const target = this.exportTarget;
        this.exportTarget = null;

        if (target === null || target.format !== format)
            throw new Error(getMessages().chooseExportFileAgain);

        await writeExportPages(target.path, pages);
    }

    // Links and system

    async openLink(link: string, documentPath: string | null): Promise<string | null> {
        const target = resolveLink(link, documentPath === null ? null : this.path);

        switch (target.kind) {
            case 'refused':
                return target.reason;

            case 'url':
                await remote.shell.openExternal(target.url);
                return null;

            case 'path': {
                const file = this.findTabFile(target.path);

                if (file !== null) {
                    await this.app.workspace.getLeaf('tab').openFile(file);
                    return null;
                }

                const error = await remote.shell.openPath(target.path);
                return error === '' ? null : error;
            }
        }
    }

    showInFolder(): void {
        remote.shell.showItemInFolder(this.path);
    }

    writeClipboardText(text: string): void {
        remote.clipboard.writeText(text);
    }

    async showError(message: string): Promise<void> {
        new Notice(message, ERROR_NOTICE_MS);
    }

    setLanguage(language: Language): void {
        setLanguage(language);
    }

    /** File of the vault at a path on the disk, if Obsidian shows files of its kind in a tab. */
    private findTabFile(path: string): TFile | null {
        const vaultPath = relative(this.adapter.getBasePath(), path);
        const isTabFile = hasDiagramExtension(path) || getPictureType(path) !== null
            || TAB_EXTENSIONS.has(extname(path).toLowerCase());

        if (!isTabFile || vaultPath.startsWith('..') || isAbsolute(vaultPath))
            return null;

        return this.app.vault.getFileByPath(normalizePath(vaultPath));
    }

    // Obsidian opens, creates and lists files itself, so an embedded editor has no command that needs these.

    readonly openFile = refuse;
    readonly openDroppedFile = refuse;
    readonly chooseSaveFile = refuse;
    readonly askUnsavedChanges = refuse;
    readonly getRecentFiles = refuse;
    readonly removeRecentFile = refuse;
    readonly listFolder = refuse;
    readonly readTextFile = refuse;
    readonly readTable = refuse;
    readonly saveTable = refuse;
    readonly confirmOpened = ignore;
    readonly closeFile = ignore;
    readonly closeWindow = ignore;
    readonly watchTextFile = ignore;
    readonly closeTables = ignore;
    readonly setDirty = ignore;
    readonly onCloseRequested = (): (() => void) => ignore;
    readonly onTextFileChanged = (): (() => void) => ignore;
    readonly onTableChanged = (): (() => void) => ignore;
}

/** Creates a diagram file in a folder of the vault, with a number after its name when the name is taken. */
export async function createDiagramFile(app: App, folder: string, name: string, content: string): Promise<TFile> {
    for (let count = 1; ; count++) {
        const fileName = `${count === 1 ? name : `${name} ${count}`}${FILE_EXTENSION}`;
        const path = normalizePath(`${folder}/${fileName}`);

        if (!(await app.vault.adapter.exists(path)))
            return app.vault.create(path, content);
    }
}
