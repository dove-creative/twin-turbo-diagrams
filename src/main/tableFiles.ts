import { readFile, stat } from 'node:fs/promises';
import { extname } from 'node:path';
import type { SaveRequest, SaveResult, TableFileResult } from '../shared/desktopApi';
import { DocumentFile } from './documentFile';
import { resolveLink } from './links';
import { getMessages } from './messages';

// CSV files that the boxes of the open document link to. The editor reads each of them when it shows its table, and
// writes only those that it has read.

const TABLE_EXTENSION = '.csv';
/** Largest file that the editor opens as a table, in bytes. */
const MAX_TABLE_SIZE = 2 * 1024 * 1024;
/** Start of a path to another computer. A document must not make the editor connect to one by being shown. */
const NETWORK_PATH_PATTERN = /^[\\/]{2}/;

export class TableFiles {
    /** Files that the editor has read, by their paths in lower case. */
    private readonly files = new Map<string, { file: DocumentFile; lastWrite: Promise<unknown> }>();

    constructor(private readonly onChange: (path: string) => void) {}

    /** Reads the file of a link in a document, and follows it from then on. */
    async read(link: string, documentPath: string): Promise<TableFileResult> {
        const target = resolveLink(link, documentPath);

        if (target.kind !== 'path' || extname(target.path).toLowerCase() !== TABLE_EXTENSION)
            return { status: 'refused' };

        const { path } = target;
        const key = path.toLowerCase();

        // A document on another computer reaches its tables by relative links, and then again by their full paths.
        if (NETWORK_PATH_PATTERN.test(link.trim()) && !this.files.has(key))
            return { status: 'refused' };

        // Half of a text that is being written is no content to read.
        await this.files.get(key)?.lastWrite;
        const bytes = await readTable(path);

        if (typeof bytes === 'string')
            return { status: bytes };

        let content: string;

        try {
            // The byte order mark stays in the text, so that saving keeps it.
            content = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
        } catch {
            return { status: 'not-utf8', path };
        }

        const entry = this.files.get(key) ?? {
            file: new DocumentFile((changedPath) => this.onChange(changedPath)),
            lastWrite: Promise.resolve(),
        };
        this.files.set(key, entry);
        entry.file.follow(path, content);
        return { status: 'text', path, content };
    }

    /** Writes a file that the editor has read, one text after another. */
    async write({ path, content, overwrite }: SaveRequest): Promise<SaveResult> {
        const entry = this.files.get(path.toLowerCase());

        if (entry === undefined)
            throw new Error(getMessages().invalidFilePath);

        const write = entry.lastWrite.then(() => entry.file.write(path, content, overwrite));
        entry.lastWrite = write.catch(() => {});
        const result = await write;
        return result.status === 'conflict' ? result : { status: 'saved', path };
    }

    /** Stops following every file, as for another document. */
    close(): void {
        for (const { file } of this.files.values())
            file.dispose();

        this.files.clear();
    }
}

async function readTable(path: string): Promise<Uint8Array | 'missing' | 'too-large'> {
    try {
        return (await stat(path)).size > MAX_TABLE_SIZE ? 'too-large' : await readFile(path);
    } catch {
        return 'missing';
    }
}
