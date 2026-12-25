import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path';
import type { NewPicture, PictureResult } from '../shared/desktopApi';
import { FILE_EXTENSION, hasDiagramExtension } from '../shared/diagramFile';
import { getPictureType } from '../shared/pictures';
import { toFileName } from './fileName';

// Files of the pictures in a document. The document names each file by its path from its own folder. A picture that
// comes from elsewhere is copied into a folder next to the document, which is named after it.

/** Ending of the folder that holds the pictures of a document, in place of the document's extension. */
const PICTURE_FOLDER_SUFFIX = '.images';

/**
 * The file that a document's picture path names, or `null` for a path that the editor does not follow. A document can
 * come from anyone, and an absolute path could make Windows sign in to a network drive just by opening it.
 */
function resolvePicture(path: string, documentPath: string): string | null {
    const folder = dirname(documentPath);
    const target = resolve(folder, path);
    const isRelative = !/^(?:[a-z]:|[\\/])/i.test(path);
    return isRelative && parse(target).root === parse(folder).root && getPictureType(target) !== null ? target : null;
}

/** Reads a picture, unless its file is still the version that the editor knows. */
export async function readPicture(
    path: string,
    documentPath: string,
    knownVersion: string | null,
): Promise<PictureResult> {
    const target = resolvePicture(path, documentPath);

    if (target === null)
        return { status: 'missing' };

    try {
        const stats = await stat(target);
        const version = `${stats.mtimeMs}-${stats.size}`;

        if (!stats.isFile())
            return { status: 'missing' };

        return version === knownVersion
            ? { status: 'unchanged' }
            : { status: 'read', content: await readFile(target), version };
    } catch {
        return { status: 'missing' };
    }
}

/**
 * Gives a document a picture and returns the path that the document names it by. A file that is already in the folder
 * of the document, or in one inside it, stays where it is.
 */
export async function addPicture(picture: NewPicture, documentPath: string): Promise<string> {
    const { sourcePath } = picture;

    if (sourcePath !== '' && getPictureType(sourcePath) !== null) {
        const path = relative(dirname(documentPath), sourcePath);
        const isInside = path !== '' && path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path);

        if (isInside && (await stat(sourcePath)).isFile())
            return toDocumentPath(path);
    }

    return copyPicture(picture.name, picture.content, documentPath);
}

/**
 * Copies pictures of one document for another, and returns the old and the new path of each. Pictures that cannot be
 * read are left out.
 */
export async function copyPictures(
    paths: string[],
    fromDocument: string,
    toDocument: string,
): Promise<[string, string][]> {
    const copied: [string, string][] = [];

    // One after another, so that two pictures of the same name do not take the same file.
    for (const path of paths) {
        const source = resolvePicture(path, fromDocument);
        const content = source === null ? null : await readFile(source).catch(() => null);

        if (source !== null && content !== null)
            copied.push([path, await copyPicture(basename(source), content, toDocument)]);
    }

    return copied;
}

/** Writes a picture into the picture folder of a document. A file with the same content there serves both. */
async function copyPicture(name: string, content: Uint8Array, documentPath: string): Promise<string> {
    const documentName = basename(documentPath);
    const stem = hasDiagramExtension(documentName) ? documentName.slice(0, -FILE_EXTENSION.length) : documentName;
    const folderName = stem + PICTURE_FOLDER_SUFFIX;
    const folder = join(dirname(documentPath), folderName);
    const fileName = toFileName(name);
    const extension = extname(fileName);
    const base = fileName.slice(0, fileName.length - extension.length);
    await mkdir(folder, { recursive: true });

    for (let count = 1; ; count++) {
        const candidate = count === 1 ? fileName : `${base}-${count}${extension}`;
        const target = join(folder, candidate);

        try {
            await writeFile(target, content, { flag: 'wx' });
            return toDocumentPath(join(folderName, candidate));
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== 'EEXIST')
                throw error;
        }

        const existing = await readFile(target).catch(() => null);

        if (existing !== null && existing.equals(content))
            return toDocumentPath(join(folderName, candidate));
    }
}

/** Path as documents write it, with forward slashes. */
function toDocumentPath(path: string): string {
    return path.split(sep).join('/');
}
