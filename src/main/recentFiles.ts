import { createHash } from 'node:crypto';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, normalize } from 'node:path';
import { app, type JumpListItem } from 'electron';
import type { RecentFile } from '../shared/desktopApi';
import { hasDiagramExtension } from '../shared/diagramFile';
import { getMessages } from './messages';

const MAX_RECENT_FILES = 10;
const LAUNCH_ARGUMENT = '--ttd-recent=';

export const taskbarProgram = process.platform === 'win32' && app.isPackaged ? process.execPath : null;

function recentFile(path: string): RecentFile {
    const key = process.platform === 'win32' ? normalize(path).toLowerCase() : normalize(path);
    return { id: createHash('sha256').update(key).digest('hex'), path };
}

function readHistory(): RecentFile[] {
    try {
        const path = join(app.getPath('userData'), 'recent-files.json');
        const paths: unknown = JSON.parse(readFileSync(path, 'utf8'));

        if (Array.isArray(paths)) {
            return paths
                .filter((item): item is string => typeof item === 'string' && isAbsolute(item)
                    && hasDiagramExtension(item))
                .slice(0, MAX_RECENT_FILES)
                .map(recentFile);
        }
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
            console.warn('Could not read recent files', error);
    }

    return [];
}

function publishJumpList(files: RecentFile[]): void {
    const program = taskbarProgram;

    if (program === null)
        return;

    try {
        // Keep the same IDs in the Jump List and the editor's recent files menu.
        const items = files.map(({ id, path }): JumpListItem => {
            const name = basename(path);
            const duplicate = files.some((other) => other.id !== id && basename(other.path) === name);
            return {
                type: 'task',
                program,
                args: LAUNCH_ARGUMENT + id,
                title: duplicate ? `${name} — ${dirname(path)}` : name,
                description: path.slice(0, 259),
                iconPath: program,
                iconIndex: 0,
            };
        });

        const result = app.setJumpList(items.length
            ? [{ type: 'custom', name: getMessages().recentFiles, items }]
            : []);

        if (result !== 'ok')
            console.warn('Windows could not update the Jump List', result);
    } catch (error) {
        console.warn('Jump List unavailable', error);
    }
}

function storeHistory(files: RecentFile[]): RecentFile[] {
    const path = join(app.getPath('userData'), 'recent-files.json');
    const temporary = `${path}.${process.pid}.tmp`;
    writeFileSync(temporary, JSON.stringify(files.map((file) => file.path)), 'utf8');
    renameSync(temporary, path);
    publishJumpList(files);
    return files;
}

export function getRecentFiles(refresh = false): RecentFile[] {
    // Read on demand so separate editor windows see each other's changes.
    const files = readHistory();

    if (taskbarProgram !== null) {
        try {
            // Windows rejects a category if the next update re-adds a removed destination.
            const { removedItems } = app.getJumpListSettings();

            if (removedItems.length > 0) {
                const removed = new Set(removedItems.map((item) => item.args));
                return storeHistory(files.filter((file) => !removed.has(LAUNCH_ARGUMENT + file.id)));
            }
        } catch (error) {
            console.warn('Could not synchronize removed Jump List items', error);
        }
    }

    if (refresh)
        publishJumpList(files);

    return files;
}

export function rememberFile(path: string): void {
    try {
        const entry = recentFile(path);
        const others = getRecentFiles().filter((file) => file.id !== entry.id);
        storeHistory([entry, ...others].slice(0, MAX_RECENT_FILES));
    } catch (error) {
        // A history write failure must not turn a successful open or save into a failure.
        console.warn('Could not update recent files', error);
    }
}

export function removeRecentFile(id: string | null): RecentFile[] {
    const files = getRecentFiles();
    return storeHistory(id === null ? [] : files.filter((file) => file.id !== id));
}

export function getLaunchFileId(args: string[]): string | null {
    const argument = args.find((arg) => arg.startsWith(LAUNCH_ARGUMENT));
    return argument?.slice(LAUNCH_ARGUMENT.length) ?? null;
}
