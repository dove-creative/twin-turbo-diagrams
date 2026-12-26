import { dirname, extname, isAbsolute, resolve } from 'node:path';
import { getMessages } from './messages';

// Schemes handed to the operating system. Other schemes can launch arbitrary handlers, so they are refused.
const EXTERNAL_LINK_PATTERN = /^(https?:|mailto:|obsidian:)/i;
const SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*:\/\//i;
const BLOCKED_EXTENSIONS = new Set([
    '.exe', '.com', '.bat', '.cmd', '.ps1', '.vbs', '.vbe', '.js', '.jse', '.wsf', '.msi', '.scr', '.lnk', '.hta',
]);

/** Where a link in a document leads, or why the editor does not follow it. */
export type LinkTarget =
    | { kind: 'url'; url: string }
    | { kind: 'path'; path: string }
    | { kind: 'refused'; reason: string };

/** Reads a link, where a relative path starts at the folder of the document. */
export function resolveLink(link: string, documentPath: string | null): LinkTarget {
    const target = link.trim();

    if (target === '')
        return { kind: 'refused', reason: getMessages().emptyLink };

    if (EXTERNAL_LINK_PATTERN.test(target))
        return { kind: 'url', url: target };

    if (SCHEME_PATTERN.test(target))
        return { kind: 'refused', reason: getMessages().unsupportedLink };

    const path = isAbsolute(target) || documentPath === null ? target : resolve(dirname(documentPath), target);

    return BLOCKED_EXTENSIONS.has(extname(path).toLowerCase())
        ? { kind: 'refused', reason: getMessages().blockedProgram }
        : { kind: 'path', path };
}
