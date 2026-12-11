import { readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, isAbsolute, join, resolve } from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, Menu, shell, type IpcMainInvokeEvent } from 'electron';
import { IpcChannel, type OpenedFile, type SaveRequest } from '../shared/desktopApi';

const FILE_FILTERS = [
    { name: 'Twin Turbo Diagram', extensions: ['json'] },
    { name: 'All Files', extensions: ['*'] },
];

// Schemes handed to the operating system. Other schemes can launch arbitrary handlers, so they are refused.
const EXTERNAL_LINK_PATTERN = /^(https?:|mailto:|obsidian:)/i;
const SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*:\/\//i;
const BLOCKED_EXTENSIONS = new Set([
    '.exe', '.com', '.bat', '.cmd', '.ps1', '.vbs', '.vbe', '.js', '.jse', '.wsf', '.msi', '.scr', '.lnk', '.hta',
]);

let isDocumentDirty = false;

function createMainWindow(): BrowserWindow {
    const window = new BrowserWindow({
        width: 1440,
        height: 900,
        minWidth: 900,
        minHeight: 560,
        show: false,
        backgroundColor: '#f3f4f6',
        webPreferences: {
            preload: join(__dirname, '../preload/index.js'),
            contextIsolation: true,
            sandbox: true,
        },
    });

    window.once('ready-to-show', () => window.show());
    window.on('close', (event) => {
        if (!isDocumentDirty)
            return;

        const choice = dialog.showMessageBoxSync(window, {
            type: 'warning',
            buttons: ['저장하지 않고 닫기', '취소'],
            defaultId: 1,
            cancelId: 1,
            message: '저장하지 않은 변경 사항이 있습니다.',
            detail: '닫으면 마지막으로 저장한 뒤의 변경 사항이 사라집니다.',
        });

        if (choice !== 0)
            event.preventDefault();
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

    ipcMain.handle(IpcChannel.OpenFile, async (event): Promise<OpenedFile | null> => {
        const result = await dialog.showOpenDialog(getWindow(event), {
            properties: ['openFile'],
            filters: FILE_FILTERS,
        });

        if (result.canceled || result.filePaths.length === 0)
            return null;

        const path = result.filePaths[0];
        return { path, content: await readFile(path, 'utf8') };
    });

    ipcMain.handle(IpcChannel.SaveFile, async (event, request: SaveRequest): Promise<string | null> => {
        let path = request.path;

        if (path === null) {
            const result = await dialog.showSaveDialog(getWindow(event), {
                defaultPath: request.suggestedPath,
                filters: FILE_FILTERS,
            });

            if (result.canceled || !result.filePath)
                return null;

            path = result.filePath;
        }

        await writeFile(path, request.content, 'utf8');
        return path;
    });

    ipcMain.handle(IpcChannel.ConfirmDiscard, async (event): Promise<boolean> => {
        const result = await dialog.showMessageBox(getWindow(event), {
            type: 'warning',
            buttons: ['저장하지 않고 계속', '취소'],
            defaultId: 1,
            cancelId: 1,
            message: '저장하지 않은 변경 사항이 있습니다.',
            detail: '계속하면 마지막으로 저장한 뒤의 변경 사항이 사라집니다.',
        });

        return result.response === 0;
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
    registerIpcHandlers();
    createMainWindow();
});

app.on('window-all-closed', () => app.quit());
