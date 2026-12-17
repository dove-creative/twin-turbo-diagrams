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
    type OpenedFile,
    type OpenFileSource,
    type SaveRequest,
    type SaveResult,
    type TextFileResult,
    type UnsavedChoice,
} from '../shared/desktopApi';
import { DRAWIO_EXTENSION, FILE_EXTENSION, hasDiagramExtension, hasDrawioExtension } from '../shared/diagramFile';
import { DocumentFile } from './documentFile';
import { getLaunchFileId, getRecentFiles, rememberFile, removeRecentFile, taskbarProgram } from './recentFiles';
import { moveLocalStorage, registerRendererScheme, RENDERER_URL, serveRenderer } from './rendererPage';
import { readTextFile, TextFileWatch } from './textFile';

const APP_ID = 'com.dove-creative.twin-turbo-diagrams';

if (taskbarProgram !== null)
    app.setAppUserModelId(APP_ID);

registerRendererScheme();

const FILE_FILTERS = [
    { name: 'Twin Turbo Diagram', extensions: [FILE_EXTENSION.slice(1)] },
];
const DRAWIO_FILTER = { name: 'draw.io', extensions: [DRAWIO_EXTENSION.slice(1)] };
const OPEN_FILTERS = [
    { name: '다이어그램', extensions: [FILE_EXTENSION.slice(1), DRAWIO_EXTENSION.slice(1)] },
    ...FILE_FILTERS,
    DRAWIO_FILTER,
];

/** File types of the export dialog, in the order that its list shows them. */
const EXPORT_FILTERS: Record<ExportFormat, FileFilter> = {
    png: { name: 'PNG 이미지', extensions: ['png'] },
    pdf: { name: 'PDF 문서', extensions: ['pdf'] },
    svg: { name: 'SVG 이미지', extensions: ['svg'] },
    drawio: DRAWIO_FILTER,
};
const EXPORT_FORMATS = Object.keys(EXPORT_FILTERS) as ExportFormat[];

/** Characters that Windows does not allow in a file name. */
const INVALID_FILE_NAME_PATTERN = /[\\/:*?"<>|\u0000-\u001f]/g;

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
            throw new Error(`${FILE_EXTENSION} 또는 ${DRAWIO_EXTENSION} 파일만 열 수 있습니다.`);

        const content = await readFile(path, 'utf8');
        pendingFile = { path, content };
        return { path, content };
    };

    ipcMain.handle(IpcChannel.GetRecentFiles, () => getRecentFiles());
    ipcMain.handle(IpcChannel.RemoveRecentFile, (_, id: string | null) => removeRecentFile(id));

    // Interchange files never become the watched document or a recent Twin Turbo document.
    ipcMain.handle(IpcChannel.ChooseImportFile, async (event): Promise<OpenedFile | null> => {
        const result = await dialog.showOpenDialog(getWindow(event), {
            title: '불러오기',
            properties: ['openFile'],
            filters: OPEN_FILTERS,
        });
        const path = result.filePaths[0];

        if (result.canceled || !path)
            return null;

        if (!hasDiagramExtension(path) && !hasDrawioExtension(path))
            throw new Error(`${FILE_EXTENSION} 또는 ${DRAWIO_EXTENSION} 파일을 선택해 주세요.`);

        return { path, content: await readFile(path, 'utf8') };
    });

    // The renderer writes only to a file that the user chose in the save dialog.
    ipcMain.handle(IpcChannel.ChooseExportFile, async (event, suggestedPath: string, format: ExportFormat) => {
        exportTargets.delete(event.sender.id);

        if (typeof suggestedPath !== 'string' || !EXPORT_FORMATS.includes(format))
            throw new Error('내보낼 형식이 올바르지 않습니다.');

        // The first file type is selected at first.
        const formats = [format, ...EXPORT_FORMATS.filter((entry) => entry !== format)];
        const result = await dialog.showSaveDialog(getWindow(event), {
            title: '내보내기',
            defaultPath: suggestedPath,
            filters: formats.map((entry) => EXPORT_FILTERS[entry]),
        });

        if (result.canceled || !result.filePath)
            return null;

        const extension = extname(result.filePath).toLowerCase();
        const chosen = EXPORT_FORMATS.find((entry) => `.${EXPORT_FILTERS[entry].extensions[0]}` === extension);

        if (chosen === undefined)
            throw new Error('파일 이름에 .png, .pdf, .svg, .drawio 중 하나의 확장자를 붙여 주세요.');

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
            throw new Error('내보낼 파일을 다시 골라 주세요.');

        if (!Array.isArray(request.pages) || request.pages.length === 0 || !request.pages.every(isValid))
            throw new Error('내보낼 내용이 올바르지 않습니다.');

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
            const base = page.name.replace(INVALID_FILE_NAME_PATTERN, '_').trim().replace(/[. ]+$/, '')
                || `페이지 ${index + 1}`;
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
                filters: OPEN_FILTERS,
            });

            if (result.canceled || result.filePaths.length === 0)
                return null;

            return readChosenFile(result.filePaths[0]);
        } else if (source === 'launch' && launchPath !== undefined) {
            path = resolve(launchPath);
        } else if (typeof source === 'object' && 'path' in source) {
            if (typeof source.path !== 'string' || !isAbsolute(source.path))
                throw new Error('파일 경로가 올바르지 않습니다.');

            return readChosenFile(source.path);
        } else {
            recentId = source === 'launch' ? getLaunchFileId(args) : source.recentId;

            if (recentId === null)
                return null;

            const file = getRecentFiles().find((entry) => entry.id === recentId);

            if (!file)
                throw new Error('최근 파일 목록에 없는 항목입니다. 파일 메뉴에서 다시 열어 주세요.');

            path = file.path;
        }

        if (!hasDiagramExtension(path))
            throw new Error(`${FILE_EXTENSION} 파일을 선택해 주세요.`);

        try {
            const content = await readFile(path, 'utf8');
            pendingFile = { path, content };
            return { path, content };
        } catch (error) {
            if (recentId !== null && (error as NodeJS.ErrnoException).code === 'ENOENT') {
                removeRecentFile(recentId);
                throw new Error(`파일을 찾을 수 없어 최근 파일 목록에서 지웠습니다.\n${path}`);
            }

            throw error;
        }
    });

    // The preload takes the path from the dropped file, and an empty path means that the file is not on the disk.
    ipcMain.handle(IpcChannel.OpenDroppedFile, async (_, path: string): Promise<OpenedFile> => {
        if (typeof path !== 'string' || !isAbsolute(path))
            throw new Error('끌어다 놓은 항목은 디스크의 파일이 아닙니다.');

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

    ipcMain.handle(IpcChannel.SaveFile, async (event, request: SaveRequest): Promise<SaveResult> => {
        let path = request.path;

        if (path === null) {
            const result = await dialog.showSaveDialog(getWindow(event), {
                defaultPath: request.suggestedPath,
                filters: FILE_FILTERS,
            });

            if (result.canceled || !result.filePath)
                return { status: 'canceled' };

            path = result.filePath;
        }

        if (!hasDiagramExtension(path))
            throw new Error(`파일 이름에 ${FILE_EXTENSION} 확장자를 붙여 주세요.`);

        const result = await documentFile.write(path, request.content, request.overwrite);

        if (result.status === 'conflict')
            return result;

        rememberFile(path);
        return { status: 'saved', path };
    });

    ipcMain.handle(IpcChannel.AskUnsavedChanges, async (event, isConflict: boolean): Promise<UnsavedChoice> => {
        const result = await dialog.showMessageBox(getWindow(event), {
            type: 'warning',
            buttons: [isConflict ? '내 변경으로 덮어쓰기' : '저장', '저장하지 않음', '취소'],
            defaultId: 0,
            cancelId: 2,
            message: isConflict
                ? '다른 프로그램이 파일을 바꿨고, 저장하지 않은 변경 사항이 있습니다.'
                : '저장하지 않은 변경 사항이 있습니다.',
            detail: '저장하지 않으면 마지막으로 저장한 뒤의 변경 사항이 사라집니다.',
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
            throw new Error('폴더 경로가 올바르지 않습니다.');

        // Links are left out, so that a folder that links to its parent does not nest without end.
        const entries = (await readdir(path, { withFileTypes: true }))
            .filter((entry) => !entry.name.startsWith('.') && (entry.isDirectory() || entry.isFile()))
            .map((entry) => ({ name: entry.name, path: join(path, entry.name), isFolder: entry.isDirectory() }));
        return entries.sort((a, b) => Number(b.isFolder) - Number(a.isFolder) || NAME_ORDER.compare(a.name, b.name));
    });

    ipcMain.handle(IpcChannel.ReadTextFile, async (_event, path: unknown): Promise<TextFileResult> => {
        if (typeof path !== 'string' || !isAbsolute(path))
            throw new Error('파일 경로가 올바르지 않습니다.');

        return readTextFile(path);
    });

    ipcMain.on(IpcChannel.WatchTextFile, (_event, path: unknown) => {
        textFileWatch.follow(typeof path === 'string' && isAbsolute(path) ? path : null);
    });

    ipcMain.handle(IpcChannel.OpenLink, async (_event, link: string, documentPath: string | null) => {
        const target = link.trim();

        if (target === '')
            return '링크가 비어 있습니다.';

        if (EXTERNAL_LINK_PATTERN.test(target)) {
            await shell.openExternal(target);
            return null;
        }

        if (SCHEME_PATTERN.test(target))
            return '지원하지 않는 링크 형식입니다.';

        const path = isAbsolute(target) || documentPath === null ? target : resolve(dirname(documentPath), target);

        if (BLOCKED_EXTENSIONS.has(extname(path).toLowerCase()))
            return '실행 파일은 편집기에서 열 수 없습니다.';

        const error = await shell.openPath(path);
        return error === '' ? null : error;
    });

    ipcMain.on(IpcChannel.WriteClipboardText, (_event, text: unknown) => {
        if (typeof text === 'string')
            clipboard.writeText(text);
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
}

/** Prints SVG images as the pages of one PDF, each page the size of its image, in a window that runs no scripts. */
async function printSvgPages(images: string[]): Promise<Buffer> {
    const sizes = images.map((svg) => {
        const size = /^<svg [^>]*?width="([\d.]+)" height="([\d.]+)"/.exec(svg);

        if (size === null)
            throw new Error('SVG 이미지의 크기를 알 수 없습니다.');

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
            '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'">',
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
