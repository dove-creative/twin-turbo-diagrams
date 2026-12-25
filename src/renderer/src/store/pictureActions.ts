import { getPictureExtension, getPictureType } from '../../../shared/pictures';
import { getMessages } from '../i18n/messages';
import { getPicturePaths, type PictureSize } from '../model/pictures';
import type { Point } from '../model/types';
import {
    getCopiedNodes,
    getSelectedPictureCell,
    insertImages,
    moveCopiedPictures,
    pasteClipboard,
    setCellPicture,
    useEditorStore,
    type PageSource,
    type PictureCell,
} from './editorStore';
import { reportError, requireDocumentFile } from './fileActions';
import { bringPictures, measurePicture } from './pictureFiles';

// Pictures that come into the document: pasted, dropped, or with shapes and pages of another document.

/** Number of pictures in a drag or on the clipboard. During a drag, only the types of its files can be read. */
export function countPictures(transfer: DataTransfer | null): number {
    return [...transfer?.items ?? []].filter(({ kind, type }) => {
        return kind === 'file' && getPictureExtension(type) !== null;
    }).length;
}

function getPictureFiles(transfer: DataTransfer): File[] {
    return [...transfer.files].filter((file) => getPictureExtension(file.type) !== null);
}

/**
 * Pastes what was copied last: a picture on the clipboard, or else the shapes copied in the editor. Copying shapes puts
 * their text on the clipboard, so a picture there is always the newer one.
 */
export async function paste(transfer: DataTransfer | null): Promise<void> {
    const files = transfer === null ? [] : getPictureFiles(transfer);

    if (files.length > 0) {
        const { diagram, selection } = useEditorStore.getState();
        await addPictures(files, getSelectedPictureCell(diagram, selection));
        return;
    }

    await pasteShapes();
}

/** Puts dropped pictures into the given cell or, without one, on the canvas around the point where they were dropped. */
export async function dropPictures(transfer: DataTransfer, cell: PictureCell | null, point: Point): Promise<void> {
    await addPictures(getPictureFiles(transfer), cell, point);
}

/**
 * Adds pictures to the document, which keeps their files beside its own. A single picture goes into the cell, if there
 * is one. Several pictures, or pictures without a cell, become images.
 */
async function addPictures(files: File[], cell: PictureCell | null, point?: Point): Promise<void> {
    const { loadCount } = useEditorStore.getState();

    try {
        // A file that holds no picture is refused before anything is written.
        const sizes = await Promise.all(files.map((file) => measurePicture(file).catch(() => {
            throw new Error(getMessages().document.unreadablePicture(file.name));
        })));
        const filePath = await requireDocumentFile();

        if (filePath === null || useEditorStore.getState().loadCount !== loadCount)
            return;

        const pictures: { path: string; size: PictureSize }[] = [];

        for (const [index, file] of files.entries()) {
            const content = new Uint8Array(await file.arrayBuffer());
            const path = await window.desktopApi.addPicture(file, getPictureFileName(file), content, filePath);
            pictures.push({ path, size: sizes[index] });
        }

        if (useEditorStore.getState().loadCount !== loadCount)
            return;

        if (cell === null || pictures.length !== 1 || !setCellPicture(cell, pictures[0].path))
            insertImages(pictures, point);
    } catch (error) {
        await reportError(getMessages().document.cannotAddPicture, error);
    }
}

/** Name of a picture's file, with the extension of its type when the name has none. */
function getPictureFileName({ name, type }: File): string {
    return getPictureType(name) === null ? name + getPictureExtension(type)! : name;
}

/** Pastes the copied shapes, and copies their pictures when they come from a document in another folder. */
async function pasteShapes(): Promise<void> {
    const { nodes, filePath: sourcePath } = getCopiedNodes();

    if (getPicturePaths(nodes).length > 0) {
        try {
            const filePath = await requireDocumentFile();

            if (filePath === null)
                return;

            const move = await bringPictures(nodes, sourcePath, filePath);

            if (move !== null)
                moveCopiedPictures(move, filePath);
        } catch (error) {
            await reportError(getMessages().document.cannotAddPicture, error);
            return;
        }
    }

    pasteClipboard();
}

/**
 * Pages of another file as they come into the document, with their pictures copied beside it. Resolves to `null` when
 * the document needs a file for the pictures and the user gives none.
 */
export async function bringPagePictures(
    pages: readonly PageSource[],
    sourcePath: string,
): Promise<readonly PageSource[] | null> {
    const nodes = pages.flatMap((page) => page.diagram.nodes);

    if (getPicturePaths(nodes).length === 0)
        return pages;

    const filePath = await requireDocumentFile();

    if (filePath === null)
        return null;

    const move = await bringPictures(nodes, sourcePath, filePath);
    return move === null ? pages : pages.map(({ name, diagram }) => ({ name, diagram: move.moveDiagram(diagram) }));
}
