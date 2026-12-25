/** Media types of the pictures that the editor shows, by the extension of their files. */
const PICTURE_TYPES: Readonly<Record<string, string>> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.avif': 'image/avif',
    '.bmp': 'image/bmp',
    '.svg': 'image/svg+xml',
};

/** Media type of a picture file by its extension, or `null` for a file that the editor shows no picture of. */
export function getPictureType(path: string): string | null {
    const extension = /\.[^.\\/]+$/.exec(path)?.[0].toLowerCase();
    return extension === undefined ? null : PICTURE_TYPES[extension] ?? null;
}

/** Extension for a file of a media type, or `null` for a type that the editor shows no picture of. */
export function getPictureExtension(type: string): string | null {
    return Object.keys(PICTURE_TYPES).find((extension) => PICTURE_TYPES[extension] === type) ?? null;
}
