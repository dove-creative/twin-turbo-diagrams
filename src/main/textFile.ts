import { watch, type FSWatcher } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { basename, dirname } from 'node:path';
import type { TextFileResult } from '../shared/desktopApi';

// Text files that the file explorer shows in the bottom panel. They are only read, never written.

/** Largest file that the bottom panel shows, in bytes. */
const MAX_TEXT_FILE_SIZE = 2 * 1024 * 1024;
/** Leading bytes looked at for a zero byte, which text in UTF-8 or a Korean code page never holds. */
const SNIFF_LENGTH = 8000;
/** Quiet time after a change on disk before the file is read, so that a program writing in steps can finish. */
const SETTLE_DELAY_MS = 150;

export async function readTextFile(path: string): Promise<TextFileResult> {
    if ((await stat(path)).size > MAX_TEXT_FILE_SIZE)
        return { status: 'too-large' };

    const content = decodeText(await readFile(path));
    return content === null ? { status: 'binary' } : { status: 'text', content };
}

/**
 * Text of a file in UTF-8 or UTF-16 with its byte order mark, or else in the Korean code page that older Windows
 * programs write. Returns `null` for the bytes of a file that holds no text, such as an image.
 */
export function decodeText(bytes: Uint8Array): string | null {
    if (bytes[0] === 0xff && bytes[1] === 0xfe)
        return new TextDecoder('utf-16le').decode(bytes);

    if (bytes[0] === 0xfe && bytes[1] === 0xff)
        return new TextDecoder('utf-16be').decode(bytes);

    if (bytes.subarray(0, SNIFF_LENGTH).includes(0))
        return null;

    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
        return new TextDecoder('euc-kr').decode(bytes);
    }
}

/** Follows one text file at a time, and tells a moment after the file changes on disk. */
export class TextFileWatch {
    private watcher: FSWatcher | null = null;
    private settleTimer: NodeJS.Timeout | null = null;

    constructor(private readonly onChange: (path: string) => void) {}

    /** Follows the file at `path` in place of the one before, or stops following when `path` is `null`. */
    follow(path: string | null): void {
        this.stop();

        if (path === null)
            return;

        const fileName = basename(path).toLowerCase();

        // Watch the folder rather than the file, because many programs save by replacing the file.
        try {
            this.watcher = watch(dirname(path), (_eventType, changedName) => {
                if (changedName !== null && changedName.toLowerCase() !== fileName)
                    return;

                if (this.settleTimer !== null)
                    clearTimeout(this.settleTimer);

                this.settleTimer = setTimeout(() => {
                    this.settleTimer = null;
                    this.onChange(path);
                }, SETTLE_DELAY_MS);
            });
            this.watcher.on('error', () => this.stop());
        } catch {
            this.watcher = null;
        }
    }

    dispose(): void {
        this.stop();
    }

    private stop(): void {
        this.watcher?.close();
        this.watcher = null;

        if (this.settleTimer !== null) {
            clearTimeout(this.settleTimer);
            this.settleTimer = null;
        }
    }
}
