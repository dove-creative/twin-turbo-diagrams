/** Characters that Windows does not allow in a file name. */
const INVALID_FILE_NAME_PATTERN = /[\\/:*?"<>|\u0000-\u001f]/g;

/** A name that Windows accepts for a file, or an empty string when nothing of it is left. */
export function toFileName(name: string): string {
    return name.replace(INVALID_FILE_NAME_PATTERN, '_').trim().replace(/[. ]+$/, '');
}
