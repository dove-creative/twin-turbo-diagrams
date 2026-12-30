import { join } from 'node:path';
import { app, BrowserWindow, type WebContents } from 'electron';
import { IpcChannel, type ExportTarget, type OpenedFile } from '../shared/desktopApi';
import { DocumentFile } from './documentFile';
import { taskbarProgram } from './recentFiles';
import { TextFileWatch } from './textFile';

// Editor windows. One app process serves all of them, and each window has a document of its own.

export const APP_ID = 'com.dove-creative.twin-turbo-diagrams';

/** What the user started the app with. A later start hands it over to the app that already runs. */
export interface LaunchRequest {
    /** Command line without the program itself. */
    args: string[];
    /** Folder that a relative path in `args` starts from. */
    folder: string;
}

const editors = new Map<number, EditorWindow>();

/** Editor window that a page belongs to, or `undefined` once the window has closed. */
export function findEditor(sender: WebContents): EditorWindow | undefined {
    return editors.get(sender.id);
}

export class EditorWindow {
    readonly window: BrowserWindow;
    readonly documentFile: DocumentFile;
    readonly textFileWatch: TextFileWatch;
    /** File that was read but that the renderer has not parsed yet. */
    pendingFile: OpenedFile | null = null;
    /** File that the user chose to export to, until the window writes there. */
    exportTarget: ExportTarget | null = null;
    isDocumentDirty = false;
    /** Set once the renderer has saved or given up unsaved changes, so that the window may close. */
    isCloseAllowed = false;

    constructor(readonly launch: LaunchRequest, pageUrl: string) {
        this.documentFile = new DocumentFile((path, content) => {
            this.send(IpcChannel.FileChanged, { path, content } satisfies OpenedFile);
        });
        this.textFileWatch = new TextFileWatch((path) => this.send(IpcChannel.TextFileChanged, path));
        this.window = this.createWindow();

        const { id } = this.window.webContents;
        editors.set(id, this);

        this.window.on('closed', () => {
            editors.delete(id);
            this.documentFile.dispose();
            this.textFileWatch.dispose();
        });

        void this.window.loadURL(pageUrl);
    }

    private createWindow(): BrowserWindow {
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
            if (!this.isDocumentDirty || this.isCloseAllowed || window.webContents.isCrashed())
                return;

            event.preventDefault();
            window.webContents.send(IpcChannel.CloseRequested);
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

        return window;
    }

    private send(channel: string, content: unknown): void {
        if (!this.window.isDestroyed())
            this.window.webContents.send(channel, content);
    }
}
