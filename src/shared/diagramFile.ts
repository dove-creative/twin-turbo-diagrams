export const FILE_EXTENSION = '.ttd';

export function hasDiagramExtension(path: string): boolean {
    return path.toLowerCase().endsWith(FILE_EXTENSION);
}
