import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { app, net, protocol, session, WebContentsView } from 'electron';

// Address that the built editor page loads from. Chromium opens a page of the app's own scheme faster than one from
// `file://`, and keeps the compiled scripts of such a page for the next start.

const SCHEME = 'ttd';
const HOST = 'app';
const ORIGIN = `${SCHEME}://${HOST}`;
const RENDERER_FOLDER = join(__dirname, '../renderer');

/** Page without scripts, which gives access to the local storage of an address. */
const BLANK_PAGE = 'blank.html';

export const RENDERER_URL = `${ORIGIN}/index.html`;

/** Declares the scheme. Electron accepts this only before the app is ready. */
export function registerRendererScheme(): void {
    protocol.registerSchemesAsPrivileged([
        { scheme: SCHEME, privileges: { standard: true, secure: true, codeCache: true } },
    ]);
}

/** Answers requests to the scheme with the files of the built renderer, and with nothing outside its folder. */
export function serveRenderer(): void {
    protocol.handle(SCHEME, (request) => {
        const { host, pathname } = new URL(request.url);
        const path = resolve(RENDERER_FOLDER, `.${decodeURIComponent(pathname)}`);
        const pathInFolder = relative(RENDERER_FOLDER, path);

        if (host !== HOST || pathInFolder === '' || pathInFolder.startsWith('..') || isAbsolute(pathInFolder))
            return new Response(null, { status: 404 });

        return net.fetch(pathToFileURL(path).href);
    });
}

/**
 * Copies the local storage that the editor filled while its page came from `file://`, since each address has a storage
 * of its own. It runs on the first start only, and has to finish before the editor page loads.
 */
export async function moveLocalStorage(): Promise<void> {
    const marker = join(app.getPath('userData'), 'local-storage-moved');

    if (existsSync(marker))
        return;

    // A view needs no window, so closing it does not count as closing the last window of the app.
    const { webContents } = new WebContentsView({ webPreferences: { sandbox: true } });

    try {
        await webContents.loadFile(join(RENDERER_FOLDER, BLANK_PAGE));
        const entries: unknown = await webContents.executeJavaScript('Object.entries(localStorage)');

        await webContents.loadURL(`${ORIGIN}/${BLANK_PAGE}`);
        await webContents.executeJavaScript(`
            for (const [key, value] of ${JSON.stringify(entries)}) {
                if (localStorage.getItem(key) === null)
                    localStorage.setItem(key, value);
            }
        `);
        session.defaultSession.flushStorageData();
        await writeFile(marker, '');
    } catch (error) {
        // The editor still works with default preferences, and the next start tries again.
        console.warn('Could not move the local storage', error);
    } finally {
        webContents.close();
    }
}
