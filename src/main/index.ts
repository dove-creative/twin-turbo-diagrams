import { access, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, extname, isAbsolute, join, resolve } from 'node:path';
import {
    app,
    BrowserWindow,
    clipboard,
    dialog,
    ipcMain,
    Menu,
    shell,
    type FileFilter,
    type IpcMainInvokeEvent,
} from 'electron';
import {
    IpcChannel,
    type ExportFormat,
    type FolderEntry,
    type ExportRequest,
    type ExportTarget,
    type NewPicture,
    type OpenedFile,
    type OpenFileSource,
    type PictureResult,
    type SaveRequest,
    type SaveResult,
    type TextFileResult,
    type UnsavedChoice,
} from '../shared/desktopApi';
import { DRAWIO_EXTENSION, FILE_EXTENSION, hasDiagramExtension, hasDrawioExtension } from '../shared/diagramFile';
import { isLanguage } from '../shared/language';
import { getPictureType } from '../shared/pictures';
import { DocumentFile } from './documentFile';
import { toFileName } from './fileName';
import { getMessages, setLanguage } from './messages';
import { addPicture, copyPictures, readPicture } from './pictures';
import { getLaunchFileId, getRecentFiles, rememberFile, removeRecentFile, taskbarProgram } from './recentFiles';
import { moveLocalStorage, registerRendererScheme, RENDERER_URL, serveRenderer } from './rendererPage';
import { readTextFile, TextFileWatch } from './textFile';

const APP_ID = 'com.dove-creative.twin-turbo-diagrams';

if (taskbarProgram !== null)
    app.setAppUserModelId(APP_ID);

registerRendererScheme();

const FILE_FILTER: FileFilter = { name: 'Twin Turbo Diagram', extensions: [FILE_EXTENSION.slice(1)] };
const DRAWIO_FILTER: FileFilter = { name: 'draw.io', extensions: [DRAWIO_EXTENSION.slice(1)] };

/** Extension of each export format, in the order that the file types of the export dialog show them. */
const EXPORT_EXTENSIONS: Record<ExportFormat, string> = {
    png: '.png',
    pdf: '.pdf',
    svg: '.svg',
    drawio: DRAWIO_EXTENSION,
};
const EXPORT_FORMATS = Object.keys(EXPORT_EXTENSIONS) as ExportFormat[];

/** File types of the open dialog, the first of which takes every file that the editor opens. */
function getOpenFilters(): FileFilter[] {
    const diagrams = { name: getMessages().diagrams, extensions: [FILE_EXTENSION.slice(1), DRAWIO_EXTENSION.slice(1)] };
    return [diagrams, FILE_FILTER, DRAWIO_FILTER];
}

function getExportFilter(format: ExportFormat): FileFilter {
    return format === 'drawio'
        ? DRAWIO_FILTER
        : { name: getMessages().imageFormats[format], extensions: [EXPORT_EXTENSIONS[format].slice(1)] };
}

/** File that each window chose to export to, by the id of its web contents, until it writes there. */
const exportTargets = new Map<number, ExportTarget>();

// Schemes handed to the operating system. Other schemes can launch arbitrary handlers, so they are refused.
const EXTERNAL_LINK_PATTERN = /^(https?:|mailto:|obsidian:)/i;
const SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*:\/\//i;
const BLOCKED_EXTENSIONS = new Set([
    '.exe', '.com', '.bat', '.cmd', '.ps1', '.vbs', '.vbe', '.js', '.jse', '.wsf', '.msi', '.scr', '.lnk', '.hta',
]);

/** Order of names in the file explorer, with numbers in names compared by value. */
const NAME_ORDER = new Intl.Collator('ko', { numeric: true, sensitivity: 'base' });

/** Address of the page while `npm run dev` serves it, or `null` for the built page. */
const DEV_SERVER_URL = app.isPackaged ? null : process.env['ELECTRON_RENDERER_URL'] || null;

let mainWindow: BrowserWindow | null = null;
let isDocumentDirty = false;
/** Set once the renderer has saved or given up unsaved changes, so that the window may close. */
let isCloseAllowed = false;

const documentFile = new DocumentFile((path, content) => {
    if (mainWindow !== null && !mainWindow.isDestroyed())
        mainWindow.webContents.send(IpcChannel.FileChanged, { path, content } satisfies OpenedFile);
});

const textFileWatch = new TextFileWatch((path) => {
    if (mainWindow !== null && !mainWindow.isDestroyed())
        mainWindow.webContents.send(IpcChannel.TextFileChanged, path);
});

function createMainWindow(): BrowserWindow {
    const window = new BrowserWindow({
        width: 1440,
        height: 900,
        // Two windows fit side by side on a laptop screen of 1280 pixels after scaling, such as 1920 at 150%.
        minWidth: 640,
        minHeight: 560,
        icon: join(app.getAppPath(), 'resources/icon.png'),
        show: false,
        backgroundColor: '#f3f4f6',
        webPreferences: {
            preload: join(__dirname, '../preload/index.js'),
            contextIsolation: true,
            sandbox: true,
        },
    });

    if (taskbarProgram !== null) {
        window.setAppDetails({
            appId: APP_ID,
            appIconPath: taskbarProgram,
            relaunchCommand: `"${taskbarProgram}"`,
            relaunchDisplayName: app.getName(),
        });
    }

    window.once('ready-to-show', () => window.show());

    // The renderer saves unsaved changes, or asks about them, and then closes the window itself.
    window.on('close', (event) => {
        if (!isDocumentDirty || isCloseAllowed || window.webContents.isCrashed())
            return;

        event.preventDefault();
        window.webContents.send(IpcChannel.CloseRequested);
    });
    window.on('closed', () => {
        documentFile.dispose();
        textFileWatch.dispose();
        mainWindow = null;
    });

    // Links never navigate the editor window itself.
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event) => event.preventDefault());

    if (!app.isPackaged) {
        window.webContents.on('before-input-event', (_event, input) => {
            if (input.type === 'keyDown' && input.key === 'F12')
                window.webContents.toggleDevTools();
        });
    }

    void window.loadURL(DEV_SERVER_URL ?? RENDERER_URL);
    return window;
}

function registerIpcHandlers(): void {
    const getWindow = (event: IpcMainInvokeEvent): BrowserWindow => {
        const window = BrowserWindow.fromWebContents(event.sender);

        if (window === null)
            throw new Error('The request did not come from an editor window.');

        return window;
    };

    const args = process.argv.slice(process.defaultApp ? 2 : 1);
    const launchPath = args.find((arg) => !arg.startsWith('-') && hasDiagramExtension(arg));
    let pendingFile: OpenedFile | null = null;

    /** Reads a file that the user chose or dropped. Only a Twin Turbo document waits to be confirmed. */
    const readChosenFile = async (path: string): Promise<OpenedFile> => {
        // Interchange files never become the watched document or a recent Twin Turbo document.
        if (hasDrawioExtension(path))
            return { path, content: await readFile(path, 'utf8') };

        if (!hasDiagramExtension(path))
            throw new Error(getMessages().onlyDiagramFiles(FILE_EXTENSION, DRAWIO_EXTENSION));

        const content = await readFile(path, 'utf8');
        pendingFile = { path, content };
        return { path, content };
    };

    ipcMain.handle(IpcChannel.GetRecentFiles, () => getRecentFiles());
    ipcMain.handle(IpcChannel.RemoveRecentFile, (_, id: string | null) => removeRecentFile(id));

    // Interchange files never become the watched document or a recent Twin Turbo document.
    ipcMain.handle(IpcChannel.ChooseImportFile, async (event): Promise<OpenedFile | null> => {
        const result = await dialog.showOpenDialog(getWindow(event), {
            title: getMessages().importTitle,
            properties: ['openFile'],
            filters: getOpenFilters(),
        });
        const path = result.filePaths[0];

        if (result.canceled || !path)
            return null;

        if (!hasDiagramExtension(path) && !hasDrawioExtension(path))
            throw new Error(getMessages().chooseDiagramFile(FILE_EXTENSION, DRAWIO_EXTENSION));

        return { path, content: await readFile(path, 'utf8') };
    });

    // The renderer writes only to a file that the user chose in the save dialog.
    ipcMain.handle(IpcChannel.ChooseExportFile, async (event, suggestedPath: string, format: ExportFormat) => {
        exportTargets.delete(event.sender.id);

        if (typeof suggestedPath !== 'string' || !EXPORT_FORMATS.includes(format))
            throw new Error(getMessages().invalidExportFormat);

        // The first file type is selected at first.
        const formats = [format, ...EXPORT_FORMATS.filter((entry) => entry !== format)];
        const result = await dialog.showSaveDialog(getWindow(event), {
            title: getMessages().exportTitle,
            defaultPath: suggestedPath,
            filters: formats.map(getExportFilter),
        });

        if (result.canceled || !result.filePath)
            return null;

        const extension = extname(result.filePath).toLowerCase();
        const chosen = EXPORT_FORMATS.find((entry) => EXPORT_EXTENSIONS[entry] === extension);

        if (chosen === undefined)
            throw new Error(getMessages().missingExportExtension(Object.values(EXPORT_EXTENSIONS).join(', ')));

        const target: ExportTarget = { format: chosen, path: result.filePath };
        exportTargets.set(event.sender.id, target);
        return target;
    });

    ipcMain.handle(IpcChannel.ExportFile, async (event, request: ExportRequest): Promise<void> => {
        const target = exportTargets.get(event.sender.id);
        exportTargets.delete(event.sender.id);
        const isBinary = request.format === 'png';
        const isValid = (page: ExportRequest['pages'][number]): boolean => typeof page?.name === 'string'
            && (isBinary ? page.content instanceof Uint8Array : typeof page.content === 'string');

        if (target === undefined || target.format !== request.format)
            throw new Error(getMessages().chooseExportFileAgain);

        if (!Array.isArray(request.pages) || request.pages.length === 0 || !request.pages.every(isValid))
            throw new Error(getMessages().invalidExportContent);

        if (request.format === 'pdf') {
            await writeFile(target.path, await printSvgPages(request.pages.map((page) => page.content as string)));
            return;
        }

        if (request.pages.length === 1) {
            await writeFile(target.path, request.pages[0].content);
            return;
        }

        // Images of several pages go next to the chosen file, named after it and their pages.
        const extension = extname(target.path);
        const stem = target.path.slice(0, -extension.length);
        const usedNames = new Set<string>();

        for (const [index, page] of request.pages.entries()) {
            const base = toFileName(page.name) || getMessages().defaultPageName(index + 1);
            let name = base;

            for (let count = 2; usedNames.has(name.toLowerCase()); count++)
                name = `${base} (${count})`;

            usedNames.add(name.toLowerCase());
            await writeFile(`${stem} - ${name}${extension}`, page.content);
        }
    });

    ipcMain.handle(IpcChannel.OpenFile, async (event, source: OpenFileSource): Promise<OpenedFile | null> => {
        let path: string;
        let recentId: string | null = null;

        if (source === 'dialog') {
            const result = await dialog.showOpenDialog(getWindow(event), {
                properties: ['openFile'],
                filters: getOpenFilters(),
            });

            if (result.canceled || result.filePaths.length === 0)
                return null;

            return readChosenFile(result.filePaths[0]);
        } else if (source === 'launch' && launchPath !== undefined) {
            path = resolve(launchPath);
        } else if (typeof source === 'object' && 'path' in source) {
            if (typeof source.path !== 'string' || !isAbsolute(source.path))
                throw new Error(getMessages().invalidFilePath);

            return readChosenFile(source.path);
        } else {
            recentId = source === 'launch' ? getLaunchFileId(args) : source.recentId;

            if (recentId === null)
                return null;

            const file = getRecentFiles().find((entry) => entry.id === recentId);

            if (!file)
                throw new Error(getMessages().notRecentFile);

            path = file.path;
        }

        if (!hasDiagramExtension(path))
            throw new Error(getMessages().chooseFile(FILE_EXTENSION));

        try {
            const content = await readFile(path, 'utf8');
            pendingFile = { path, content };
            return { path, content };
        } catch (error) {
            if (recentId !== null && (error as NodeJS.ErrnoException).code === 'ENOENT') {
                removeRecentFile(recentId);
                throw new Error(getMessages().missingRecentFile(path));
            }

            throw error;
        }
    });

    // The preload takes the path from the dropped file, and an empty path means that the file is not on the disk.
    ipcMain.handle(IpcChannel.OpenDroppedFile, async (_, path: string): Promise<OpenedFile> => {
        if (typeof path !== 'string' || !isAbsolute(path))
            throw new Error(getMessages().droppedItemNotFile);

        return readChosenFile(path);
    });

    // Only remember and follow files that the renderer successfully parsed.
    ipcMain.on(IpcChannel.ConfirmOpened, (_, path: string) => {
        if (pendingFile !== null && pendingFile.path === path) {
            documentFile.follow(path, pendingFile.content);
            pendingFile = null;
            rememberFile(path);
        }
    });

    ipcMain.on(IpcChannel.CloseFile, () => documentFile.follow(null, null));
    ipcMain.on(IpcChannel.AcceptFileChange, (_, content: string) => documentFile.acceptChange(content));

    ipcMain.handle(IpcChannel.ChooseSaveFile, async (event, suggestedPath: string, isForPicture: boolean) => {
        const result = await dialog.showSaveDialog(getWindow(event), {
            ...(isForPicture ? { title: getMessages().saveForPictureTitle } : {}),
            defaultPath: suggestedPath,
            filters: [FILE_FILTER],
        });

        if (result.canceled || !result.filePath)
            return null;

        if (!hasDiagramExtension(result.filePath))
            throw new Error(getMessages().missingFileExtension(FILE_EXTENSION));

        return result.filePath;
    });

    ipcMain.handle(IpcChannel.SaveFile, async (_event, request: SaveRequest): Promise<SaveResult> => {
        const { path } = request;

        if (typeof path !== 'string' || !isAbsolute(path) || !hasDiagramExtension(path))
            throw new Error(getMessages().missingFileExtension(FILE_EXTENSION));

        const result = await documentFile.write(path, request.content, request.overwrite);

        if (result.status === 'conflict')
            return result;

        rememberFile(path);
        return { status: 'saved', path };
    });

    const isDocumentPath = (path: unknown): path is string => {
        return typeof path === 'string' && isAbsolute(path) && hasDiagramExtension(path);
    };

    ipcMain.handle(IpcChannel.AddPicture, async (_event, picture: NewPicture, documentPath: unknown) => {
        const isValid = typeof picture?.name === 'string' && getPictureType(picture.name) !== null
            && picture.content instanceof Uint8Array && typeof picture.sourcePath === 'string';

        if (!isValid || !isDocumentPath(documentPath))
            throw new Error(getMessages().invalidPicture);

        return addPicture(picture, documentPath);
    });

    ipcMain.handle(IpcChannel.CopyPictures, async (_event, paths: unknown, from: unknown, to: unknown) => {
        const isValid = Array.isArray(paths) && paths.every((path) => typeof path === 'string');

        if (!isValid || !isDocumentPath(from) || !isDocumentPath(to))
            throw new Error(getMessages().invalidPicture);

        return copyPictures(paths, from, to);
    });

    ipcMain.handle(IpcChannel.ReadPicture, async (
        _event,
        path: unknown,
        documentPath: unknown,
        knownVersion: string | null,
    ): Promise<PictureResult> => {
        return typeof path === 'string' && isDocumentPath(documentPath)
            ? readPicture(path, documentPath, knownVersion)
            : { status: 'missing' };
    });

    ipcMain.handle(IpcChannel.AskUnsavedChanges, async (event, isConflict: boolean): Promise<UnsavedChoice> => {
        const text = getMessages().unsavedChanges;
        const result = await dialog.showMessageBox(getWindow(event), {
            type: 'warning',
            buttons: [isConflict ? text.overwrite : text.save, text.discard, text.cancel],
            defaultId: 0,
            cancelId: 2,
            message: isConflict ? text.conflictMessage : text.message,
            detail: text.detail,
        });

        return (['save', 'discard', 'cancel'] as const)[result.response] ?? 'cancel';
    });

    ipcMain.on(IpcChannel.CloseWindow, (event) => {
        isCloseAllowed = true;
        BrowserWindow.fromWebContents(event.sender)?.close();
    });

    ipcMain.handle(IpcChannel.ShowError, async (event, message: string): Promise<void> => {
        await dialog.showMessageBox(getWindow(event), { type: 'error', message });
    });

    ipcMain.handle(IpcChannel.ListFolder, async (_event, path: unknown): Promise<FolderEntry[]> => {
        if (typeof path !== 'string' || !isAbsolute(path))
            throw new Error(getMessages().invalidFolderPath);

        // Links are left out, so that a folder that links to its parent does not nest without end.
        const entries = (await readdir(path, { withFileTypes: true }))
            .filter((entry) => !entry.name.startsWith('.') && (entry.isDirectory() || entry.isFile()))
            .map((entry) => ({ name: entry.name, path: join(path, entry.name), isFolder: entry.isDirectory() }));
        return entries.sort((a, b) => Number(b.isFolder) - Number(a.isFolder) || NAME_ORDER.compare(a.name, b.name));
    });

    ipcMain.handle(IpcChannel.ReadTextFile, async (_event, path: unknown): Promise<TextFileResult> => {
        if (typeof path !== 'string' || !isAbsolute(path))
            throw new Error(getMessages().invalidFilePath);

        return readTextFile(path);
    });

    ipcMain.on(IpcChannel.WatchTextFile, (_event, path: unknown) => {
        textFileWatch.follow(typeof path === 'string' && isAbsolute(path) ? path : null);
    });

    ipcMain.handle(IpcChannel.OpenLink, async (_event, link: string, documentPath: string | null) => {
        const target = link.trim();

        if (target === '')
            return getMessages().emptyLink;

        if (EXTERNAL_LINK_PATTERN.test(target)) {
            await shell.openExternal(target);
            return null;
        }

        if (SCHEME_PATTERN.test(target))
            return getMessages().unsupportedLink;

        const path = isAbsolute(target) || documentPath === null ? target : resolve(dirname(documentPath), target);

        if (BLOCKED_EXTENSIONS.has(extname(path).toLowerCase()))
            return getMessages().blockedProgram;

        const error = await shell.openPath(path);
        return error === '' ? null : error;
    });

    ipcMain.on(IpcChannel.WriteClipboardText, (_event, text: unknown) => {
        if (typeof text === 'string')
            clipboard.writeText(text);
    });

    // Copied files come without text, and a picture may come with text, such as cells copied from a spreadsheet.
    ipcMain.on(IpcChannel.ClearClipboardPicture, async () => {
        if (await clipboard.has('image/png') || !await clipboard.has('text/plain'))
            clipboard.clear();
    });

    ipcMain.on(IpcChannel.ShowInFolder, async (_event, path: unknown) => {
        if (typeof path !== 'string' || !isAbsolute(path))
            return;

        try {
            await access(path);
            shell.showItemInFolder(path);
        } catch {
            await shell.openPath(dirname(path));
        }
    });

    ipcMain.on(IpcChannel.SetDirty, (_event, isDirty: boolean) => {
        isDocumentDirty = isDirty === true;
    });

    // The Jump List shares the language of the editor.
    ipcMain.on(IpcChannel.SetLanguage, (_event, language: unknown) => {
        if (isLanguage(language) && setLanguage(language))
            getRecentFiles(true);
    });
}

/** Prints SVG images as the pages of one PDF, each page the size of its image, in a window that runs no scripts. */
async function printSvgPages(images: string[]): Promise<Buffer> {
    const sizes = images.map((svg) => {
        const size = /^<svg [^>]*?width="([\d.]+)" height="([\d.]+)"/.exec(svg);

        if (size === null)
            throw new Error(getMessages().unknownSvgSize);

        return { width: Number(size[1]), height: Number(size[2]) };
    });
    const folder = await mkdtemp(join(app.getPath('temp'), 'twin-turbo-diagrams-'));
    const page = join(folder, 'export.html');
    const window = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });

    try {
        // A named page rule for each image gives each PDF page its own size.
        const pageRules = sizes.map(({ width, height }, index) => {
            return `@page p${index} { size: ${width}px ${height}px; margin: 0 }`;
        });
        const pages = images.map((svg, index) => {
            const { width, height } = sizes[index];
            return `<div class="page" style="page: p${index}; width: ${width}px; height: ${height}px">${svg}</div>`;
        });

        await writeFile(page, [
            '<!DOCTYPE html><html><head><meta charset="utf-8">',
            '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; '
                + 'style-src \'unsafe-inline\'">',
            `<style>@page { margin: 0 } ${pageRules.join(' ')} html, body { margin: 0 }`,
            ' .page { overflow: hidden; break-after: page } .page:last-child { break-after: auto }',
            ' svg { display: block }</style>',
            `</head><body>${pages.join('')}</body></html>`,
        ].join(''), 'utf8');
        await window.loadFile(page);
        return await window.webContents.printToPDF({
            preferCSSPageSize: true,
            margins: { top: 0, bottom: 0, left: 0, right: 0 },
            printBackground: true,
        });
    } finally {
        window.destroy();
        await rm(folder, { recursive: true, force: true });
    }
}

void app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    getRecentFiles(true);
    registerIpcHandlers();

    if (DEV_SERVER_URL === null) {
        serveRenderer();
        await moveLocalStorage();
    }

    mainWindow = createMainWindow();
});

app.on('window-all-closed', () => app.quit());
