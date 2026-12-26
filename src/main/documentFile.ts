import { watch, type FSWatcher } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, dirname } from 'node:path';

// The file of the open document. It remembers the text that the editor last read from the file or wrote to it, so
// that it can tell the editor's own saves apart from changes that another program, such as an agent, makes.

/** Quiet time after a change on disk before the file is read, so that a program writing in steps can finish. */
const SETTLE_DELAY_MS = 150;

export type WriteResult = { status: 'saved' } | { status: 'conflict'; content: string };

export class DocumentFile {
    private path: string | null = null;
    /** Text that the editor shows as saved. */
    private syncedText: string | null = null;
    /** Last changed text reported to the editor, so that one change is not reported twice. */
    private reportedText: string | null = null;
    private watcher: FSWatcher | null = null;
    private settleTimer: NodeJS.Timeout | null = null;

    constructor(private readonly onChange: (path: string, content: string) => void) {}

    /** Follows a file whose text the editor now shows as saved, or stops following when `path` is `null`. */
    follow(path: string | null, text: string | null): void {
        if (path !== this.path) {
            this.stopWatching();
            this.path = path;

            if (path !== null)
                this.startWatching(path);
        }

        this.syncedText = path === null ? null : text;
        this.reportedText = null;
    }

    /** Goes on following the file after it moved to another path. */
    move(path: string): void {
        this.follow(path, this.syncedText);
    }

    /** Records that the editor took in the file's text after another program changed it. */
    acceptChange(text: string): void {
        if (this.path === null)
            return;

        this.syncedText = text;
        this.reportedText = null;
    }

    /** Writes the editor's text, unless another program changed the file since the editor last read or wrote it. */
    async write(path: string, text: string, overwrite: boolean): Promise<WriteResult> {
        if (!overwrite && path === this.path && this.syncedText !== null) {
            const current = await readTextOrNull(path);

            if (current !== null && current !== this.syncedText)
                return { status: 'conflict', content: current };
        }

        const previous = { path: this.path, text: this.syncedText };

        // Record the text before writing, so that the change event of this write is known as the editor's own.
        this.follow(path, text);

        try {
            await writeFile(path, text, 'utf8');
        } catch (error) {
            this.follow(previous.path, previous.text);
            throw error;
        }

        return { status: 'saved' };
    }

    dispose(): void {
        this.follow(null, null);
    }

    // Watch the folder rather than the file, because many programs save by replacing the file.
    private startWatching(path: string): void {
        const fileName = basename(path).toLowerCase();

        try {
            this.watcher = watch(dirname(path), (_eventType, changedName) => {
                if (changedName === null || changedName.toLowerCase() === fileName)
                    this.scheduleCheck();
            });
            this.watcher.on('error', () => this.stopWatching());
        } catch {
            this.watcher = null;
        }
    }

    private stopWatching(): void {
        this.watcher?.close();
        this.watcher = null;

        if (this.settleTimer !== null) {
            clearTimeout(this.settleTimer);
            this.settleTimer = null;
        }
    }

    private scheduleCheck(): void {
        if (this.settleTimer !== null)
            clearTimeout(this.settleTimer);

        this.settleTimer = setTimeout(() => {
            this.settleTimer = null;
            void this.check();
        }, SETTLE_DELAY_MS);
    }

    private async check(): Promise<void> {
        const path = this.path;

        if (path === null)
            return;

        const text = await readTextOrNull(path);

        // A missing file, or one that still holds what the editor knows, is not a change to report.
        if (text === null || path !== this.path || text === this.syncedText || text === this.reportedText)
            return;

        this.reportedText = text;
        this.onChange(path, text);
    }
}

async function readTextOrNull(path: string): Promise<string | null> {
    try {
        return await readFile(path, 'utf8');
    } catch {
        return null;
    }
}
