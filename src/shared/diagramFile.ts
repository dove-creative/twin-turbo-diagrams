export const FILE_EXTENSION = '.ttd';
export const DRAWIO_EXTENSION = '.drawio';

export function hasDiagramExtension(path: string): boolean {
    return path.toLowerCase().endsWith(FILE_EXTENSION);
}

export function hasDrawioExtension(path: string): boolean {
    return path.toLowerCase().endsWith(DRAWIO_EXTENSION);
}
