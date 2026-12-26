import { extname } from 'node:path';
import type { FileFilter } from 'electron';
import type { ExportFormat } from '../shared/desktopApi';
import { DRAWIO_EXTENSION, FILE_EXTENSION } from '../shared/diagramFile';
import { getMessages } from './messages';

// File types that the open and save dialogs offer.

export const FILE_FILTER: FileFilter = { name: 'Twin Turbo Diagram', extensions: [FILE_EXTENSION.slice(1)] };
const DRAWIO_FILTER: FileFilter = { name: 'draw.io', extensions: [DRAWIO_EXTENSION.slice(1)] };

/** Extension of each export format, in the order that the file types of the export dialog show them. */
const EXPORT_EXTENSIONS: Record<ExportFormat, string> = {
    png: '.png',
    pdf: '.pdf',
    svg: '.svg',
    drawio: DRAWIO_EXTENSION,
};
export const EXPORT_FORMATS = Object.keys(EXPORT_EXTENSIONS) as ExportFormat[];

/** File types of the open dialog, the first of which takes every file that the editor opens. */
export function getOpenFilters(): FileFilter[] {
    const diagrams = { name: getMessages().diagrams, extensions: [FILE_EXTENSION.slice(1), DRAWIO_EXTENSION.slice(1)] };
    return [diagrams, FILE_FILTER, DRAWIO_FILTER];
}

/** File types of the export dialog for some of the formats, the first of which is selected at first. */
export function getExportFilters(first: ExportFormat, formats: readonly ExportFormat[] = EXPORT_FORMATS): FileFilter[] {
    return [first, ...formats.filter((format) => format !== first)].map((format) => format === 'drawio'
        ? DRAWIO_FILTER
        : { name: getMessages().imageFormats[format], extensions: [EXPORT_EXTENSIONS[format].slice(1)] });
}

/** Format that the extension of a chosen file names. Fails for a file with the extension of none of the formats. */
export function getExportFormat(path: string, formats: readonly ExportFormat[] = EXPORT_FORMATS): ExportFormat {
    const extension = extname(path).toLowerCase();
    const format = formats.find((entry) => EXPORT_EXTENSIONS[entry] === extension);

    if (format === undefined) {
        const extensions = formats.map((entry) => EXPORT_EXTENSIONS[entry]).join(', ');
        throw new Error(getMessages().missingExportExtension(extensions));
    }

    return format;
}
