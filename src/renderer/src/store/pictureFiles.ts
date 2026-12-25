import { useEffect, useSyncExternalStore } from 'react';
import { getPictureType } from '../../../shared/pictures';
import {
    createPictureMove,
    getPicturePaths,
    type EmbeddedPicture,
    type EmbeddedPictures,
    type PictureMove,
    type PictureSize,
} from '../model/pictures';
import type { DiagramNode } from '../model/types';
import { useEditorStore } from './editorStore';

// Files of the pictures in the open document. Each file is read once and kept while the document stays open, so that
// every place that shows a picture shares it.

/** What the editor knows of the file of a picture. */
export type PictureState =
    | { status: 'loading' }
    | { status: 'missing' }
    | { status: 'ready'; url: string; content: Blob; size: PictureSize; version: string };

const LOADING: PictureState = { status: 'loading' };
const MISSING: PictureState = { status: 'missing' };

/** Folder of the document that the pictures belong to, in lower case. */
let currentFolder: string | null = null;
/** Pictures by their paths in the document. */
const pictures = new Map<string, PictureState>();
const requests = new Map<string, Promise<PictureState>>();
const listeners = new Set<() => void>();

function getFolder(documentPath: string): string {
    return documentPath.replace(/[\\/][^\\/]*$/, '').toLowerCase();
}

/** Forgets the pictures of the document before when a document in another folder is open. */
function followDocument(documentPath: string | null): void {
    const folder = documentPath === null ? null : getFolder(documentPath);

    if (folder === currentFolder)
        return;

    for (const picture of pictures.values())
        releasePicture(picture);

    currentFolder = folder;
    pictures.clear();
    requests.clear();
}

function releasePicture(picture: PictureState | undefined): void {
    if (picture?.status === 'ready')
        URL.revokeObjectURL(picture.url);
}

function setPicture(path: string, picture: PictureState): void {
    pictures.set(path, picture);
    listeners.forEach((listener) => listener());
}

/** Reads the picture of an open document, unless the editor already knows it. */
export function loadPicture(path: string): Promise<PictureState> {
    const { filePath } = useEditorStore.getState();
    followDocument(filePath);
    const known = pictures.get(path);

    if (known !== undefined)
        return Promise.resolve(known);

    return requests.get(path) ?? requestPicture(path, filePath);
}

function requestPicture(path: string, documentPath: string | null): Promise<PictureState> {
    const folder = currentFolder;
    const known = pictures.get(path);
    const request = readPicture(path, documentPath, known).then((picture) => {
        // Another document may have opened meanwhile, or a newer request for the same picture started.
        if (folder !== currentFolder || requests.get(path) !== request) {
            if (picture !== known)
                releasePicture(picture);

            return picture;
        }

        requests.delete(path);

        if (picture !== known) {
            setPicture(path, picture);
            releasePicture(known);
        }

        return picture;
    });
    requests.set(path, request);
    return request;
}

async function readPicture(
    path: string,
    documentPath: string | null,
    known: PictureState | undefined,
): Promise<PictureState> {
    if (documentPath === null)
        return MISSING;

    try {
        const version = known?.status === 'ready' ? known.version : null;
        const result = await window.desktopApi.readPicture(path, documentPath, version);

        if (result.status === 'unchanged')
            return known!;

        if (result.status === 'missing')
            return MISSING;

        // A copy of the bytes, because the type of the received ones allows memory that a blob cannot take.
        const content = new Blob([new Uint8Array(result.content)], { type: getPictureType(path) ?? '' });
        return { status: 'ready', content, version: result.version, ...await openPicture(content) };
    } catch {
        return MISSING;
    }
}

/** Address and size of a picture. Fails for a file that holds no picture that the editor can show. */
async function openPicture(content: Blob): Promise<{ url: string; size: PictureSize }> {
    const url = URL.createObjectURL(content);
    const image = new Image();
    image.src = url;

    try {
        await image.decode();
        return { url, size: { width: image.naturalWidth, height: image.naturalHeight } };
    } catch (error) {
        URL.revokeObjectURL(url);
        throw error;
    }
}

/** Size of a picture in pixels. Fails for a file that holds no picture that the editor can show. */
export async function measurePicture(content: Blob): Promise<PictureSize> {
    const { url, size } = await openPicture(content);
    URL.revokeObjectURL(url);
    return size;
}

/** Size of a picture that the editor has read, or `null` before that. */
export function getPictureSize(path: string | undefined): PictureSize | null {
    const picture = path === undefined ? undefined : pictures.get(path);
    return picture?.status === 'ready' ? picture.size : null;
}

/** Reads again the pictures whose files changed, appeared or went away since the editor read them. */
export async function refreshPictures(): Promise<void> {
    const { filePath } = useEditorStore.getState();
    followDocument(filePath);
    await Promise.all([...pictures.keys()]
        .filter((path) => !requests.has(path))
        .map((path) => requestPicture(path, filePath)));
}

/** The picture at a path in the open document, which the component follows as its file loads and changes. */
export function usePicture(path: string): PictureState {
    // A path names another file in a document of another folder.
    const filePath = useEditorStore((state) => state.filePath);
    const folder = filePath === null ? null : getFolder(filePath);
    const picture = useSyncExternalStore(subscribePictures, () => {
        return folder === currentFolder ? pictures.get(path) ?? LOADING : LOADING;
    });

    useEffect(() => void loadPicture(path), [path, folder]);
    return picture;
}

function subscribePictures(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/** Reads the pictures that nodes show for an export. Pictures whose files are missing are left out. */
export async function embedPictures(nodes: Iterable<DiagramNode>): Promise<EmbeddedPictures> {
    const embedded = new Map<string, EmbeddedPicture>();

    await Promise.all(getPicturePaths(nodes).map(async (path) => {
        const picture = await loadPicture(path);

        if (picture.status === 'ready')
            embedded.set(path, { address: await toDataAddress(picture.content), size: picture.size });
    }));

    return embedded;
}

function toDataAddress(content: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(content);
    });
}

/**
 * Copies the pictures of nodes from beside one document to beside another in a different folder. Returns the change of
 * their paths, or `null` when the nodes keep their paths.
 */
export async function bringPictures(
    nodes: Iterable<DiagramNode>,
    fromDocument: string | null,
    toDocument: string,
): Promise<PictureMove | null> {
    const paths = getPicturePaths(nodes);

    if (paths.length === 0 || fromDocument === null || getFolder(fromDocument) === getFolder(toDocument))
        return null;

    return createPictureMove(new Map(await window.desktopApi.copyPictures(paths, fromDocument, toDocument)));
}
