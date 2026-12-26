import { writeFile } from 'node:fs/promises';
import { extname } from 'node:path';
import type { ExportPage } from '../shared/desktopApi';
import { toFileName } from './fileName';
import { getMessages } from './messages';

/**
 * Writes one exported page to the chosen file. Images of several pages go next to the chosen file instead, named after
 * it and their pages.
 */
export async function writeExportPages(path: string, pages: ExportPage[]): Promise<void> {
    if (pages.length === 1) {
        await writeFile(path, pages[0].content);
        return;
    }

    const extension = extname(path);
    const stem = path.slice(0, -extension.length);
    const usedNames = new Set<string>();

    for (const [index, page] of pages.entries()) {
        const base = toFileName(page.name) || getMessages().defaultPageName(index + 1);
        let name = base;

        for (let count = 2; usedNames.has(name.toLowerCase()); count++)
            name = `${base} (${count})`;

        usedNames.add(name.toLowerCase());
        await writeFile(`${stem} - ${name}${extension}`, page.content);
    }
}
