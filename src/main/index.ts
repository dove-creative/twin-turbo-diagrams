import { readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, isAbsolute, join, resolve } from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, Menu, shell, type IpcMainInvokeEvent } from 'electron';
import {
    IpcChannel,
    type OpenedFile,
    type OpenFileSource,
    type SaveRequest,
    type SaveResult,
    type UnsavedChoice,
} from '../shared/desktopApi';
import { FILE_EXTENSION, hasDiagramExtension } from '../shared/diagramFile';
import { DocumentFile } from './documentFile';
import { getLaunchFileId, getRecentFiles, rememberFile, removeRecentFile, taskbarProgram } from './recentFiles';

const APP_ID = 'com.dove-creative.twin-turbo-diagrams';

if (taskbarProgram !== null)
    app.setAppUserModelId(APP_ID);

const FILE_FILTERS = [
    { name: 'Twin Turbo Diagram', extensions: [FILE_EXTENSION.slice(1)] },
];
const DRAWIO_FILTERS = [{ name: 'draw.io', extensions: ['drawio'] }];

// Schemes handed to the operating system. Other schemes can launch arbitrary handlers, so they are refused.
const EXTERNAL_LINK_PATTERN = /^(https?:|mailto:|obsidian:)/i;
const SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*:\/\//i;
const BLOCKED_EXTENSIONS = new Set([
    '.exe', '.com', '.bat', '.cmd', '.ps1', '.vbs', '.vbe', '.js', '.jse', '.wsf', '.msi', '.scr', '.lnk', '.hta',
]);

let mainWindow: BrowserWindow | null = null;
let isDocumentDirty = false;
/** Set once the renderer has saved or given up unsaved changes, so that the window may close. */
let isCloseAllowed = false;

const documentFile = new DocumentFile((path, content) => {
    if (mainWindow !== null && !mainWindow.isDestroyed())
        mainWindow.webContents.send(IpcChannel.FileChanged, { path, content } satisfies OpenedFile);
});

function createMainWindow(): BrowserWindow {
    const window = new BrowserWindow({
        width: 1440,
        height: 900,
        minWidth: 900,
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

    const rendererUrl = process.env['ELECTRON_RENDERER_URL'];

    if (!app.isPackaged && rendererUrl)
        void window.loadURL(rendererUrl);
    else
        void window.loadFile(join(__dirname, '../renderer/index.html'));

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

    ipcMain.handle(IpcChannel.GetRecentFiles, () => getRecentFiles());
    ipcMain.handle(IpcChannel.RemoveRecentFile, (_, id: string | null) => removeRecentFile(id));

    // Interchange files never become the watched document or a recent Twin Turbo document.
    ipcMain.handle(IpcChannel.ImportDrawioFile, async (event): Promise<OpenedFile | null> => {
        const result = await dialog.showOpenDialog(getWindow(event), {
            title: 'draw.io 파일 가져오기',
            properties: ['openFile'],
            filters: DRAWIO_FILTERS,
        });
        const path = result.filePaths[0];

        if (result.canceled || !path)
            return null;

        if (extname(path).toLowerCase() !== '.drawio')
            throw new Error('.drawio 파일을 선택해 주세요.');

        return { path, content: await readFile(path, 'utf8') };
    });

    ipcMain.handle(IpcChannel.ExportDrawioFile, async (event, content: string, suggestedPath: string) => {
        const result = await dialog.showSaveDialog(getWindow(event), {
            title: 'draw.io 형식으로 내보내기',
            defaultPath: suggestedPath,
            filters: DRAWIO_FILTERS,
        });

        if (result.canceled || !result.filePath)
            return;

        if (extname(result.filePath).toLowerCase() !== '.drawio')
            throw new Error('파일 이름에 .drawio 확장자를 붙여 주세요.');

        await writeFile(result.filePath, content, 'utf8');
    });

    ipcMain.handle(IpcChannel.OpenFile, async (event, source: OpenFileSource): Promise<OpenedFile | null> => {
        let path: string;
        let recentId: string | null = null;

        if (source === 'dialog') {
            const result = await dialog.showOpenDialog(getWindow(event), {
                properties: ['openFile'],
                filters: FILE_FILTERS,
            });

            if (result.canceled || result.filePaths.length === 0)
                return null;

            path = result.filePaths[0];
        } else if (source === 'launch' && launchPath !== undefined) {
            path = resolve(launchPath);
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
            return '실행 파일은 링크로 열 수 없습니다.';

        const error = await shell.openPath(path);
        return error === '' ? null : error;
    });

    ipcMain.on(IpcChannel.SetDirty, (_event, isDirty: boolean) => {
        isDocumentDirty = isDirty === true;
    });
}

void app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    getRecentFiles(true);
    registerIpcHandlers();
    mainWindow = createMainWindow();
});

app.on('window-all-closed', () => app.quit());
