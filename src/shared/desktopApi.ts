import type { Language } from './language';

// Contract between the main process, the preload bridge and the renderer.

/**
 * Only the main process resolves a launch argument or recent file ID to a path. A path comes from a file that the user
 * picked in the file explorer.
 */
export type OpenFileSource = 'dialog' | 'launch' | { recentId: string } | { path: string };

/** File or folder that the file explorer shows. */
export interface FolderEntry {
    name: string;
    path: string;
    isFolder: boolean;
}

/** Content of a file that the bottom panel shows, or why it shows none. */
export type TextFileResult =
    | { status: 'text'; content: string }
    /** The file holds no text, such as an image. */
    | { status: 'binary' }
    | { status: 'too-large' };

/** CSV file that a box links to, or why the editor does not show it as a table. */
export type TableFileResult =
    | { status: 'text'; path: string; content: string }
    | { status: 'missing' }
    | { status: 'too-large' }
    /** The file has another encoding, so writing it could spoil its text. */
    | { status: 'not-utf8'; path: string }
    /** The link leads to no CSV file on this computer. */
    | { status: 'refused' };

export interface OpenedFile {
    path: string;
    content: string;
}

export interface RecentFile {
    id: string;
    path: string;
}

/** A picture to keep beside a document. */
export interface NewPicture {
    /** Name of the file with its extension. */
    name: string;
    content: Uint8Array;
    /** Path of the file that the picture comes from, or an empty string for one that is not on the disk. */
    sourcePath: string;
}

export type PictureResult =
    /** `version` changes when the file does. */
    | { status: 'read'; content: Uint8Array; version: string }
    /** The file is still the version that the editor knows. */
    | { status: 'unchanged' }
    | { status: 'missing' };

export interface SaveRequest {
    path: string;
    content: string;
    /** Writes even when another program changed the file since the editor last read or wrote it. */
    overwrite: boolean;
}

export type SaveResult =
    | { status: 'saved'; path: string }
    /** Another program changed the file since the editor last read or wrote it. `content` is the file's text. */
    | { status: 'conflict'; content: string };

/** Answer to the question of what to do with unsaved changes. */
export type UnsavedChoice = 'save' | 'discard' | 'cancel';

export type ExportFormat = 'png' | 'pdf' | 'svg' | 'drawio';

/** Content of one page, or of the whole document for a draw.io file. */
export interface ExportPage {
    name: string;
    /** Bytes of a PNG image, or the text of an SVG image or a draw.io file. A PDF is printed from SVG text. */
    content: string | Uint8Array;
}

/** File chosen in the save dialog, whose file type tells the format. */
export interface ExportTarget {
    format: ExportFormat;
    path: string;
}

export interface ExportRequest {
    /** Format of the chosen file, which the content must have. */
    format: ExportFormat;
    /**
     * One item goes to the chosen file. Several PNG or SVG images go next to it, each with its page name added to the
     * file name, and several SVG images for a PDF become its pages.
     */
    pages: ExportPage[];
}

export interface DesktopApi {
    /**
     * Whether the editor is a tab of another app, such as Obsidian, which opens, creates and names documents itself.
     * The editor then leaves out its own commands for that.
     */
    readonly isEmbedded: boolean;
    /** Opens a Twin Turbo document, or reads a draw.io file to import. Only a Twin Turbo document is confirmed. */
    openFile(source: OpenFileSource): Promise<OpenedFile | null>;
    /**
     * Opens a file dropped on the window as `openFile` does a chosen file. Only the preload takes the path, from the
     * dropped file itself, so the renderer cannot name a path.
     */
    openDroppedFile(file: File): Promise<OpenedFile>;
    /**
     * Asks for a Twin Turbo document or a draw.io file, as opening does, to bring into the open document. The file
     * never becomes the document.
     */
    chooseImportFile(): Promise<OpenedFile | null>;
    /**
     * Asks for a path to export to, with a file type for each format and `format` selected at first. Resolves to the
     * chosen file, or `null` when canceled.
     */
    chooseExportFile(suggestedPath: string, format: ExportFormat): Promise<ExportTarget | null>;
    /** Writes a copy of the document in another format to the file last chosen with `chooseExportFile`. */
    exportFile(request: ExportRequest): Promise<void>;
    confirmOpened(path: string): void;
    getRecentFiles(): Promise<RecentFile[]>;
    /** A null id clears the history. Files on disk are never deleted. */
    removeRecentFile(id: string | null): Promise<RecentFile[]>;
    /**
     * Asks for the file to save the document to, starting at a path or a file name. `isForPicture` tells the user that
     * the document needs a file before it takes a picture. Resolves to `null` when canceled.
     */
    chooseSaveFile(suggestedPath: string, isForPicture: boolean): Promise<string | null>;
    saveFile(request: SaveRequest): Promise<SaveResult>;
    /**
     * Keeps a pasted or dropped picture beside a document and resolves to its path from the folder of the document.
     * Only the preload takes the path that the file comes from, from the file itself.
     */
    addPicture(file: File, name: string, content: Uint8Array, documentPath: string): Promise<string>;
    /**
     * Copies pictures of one document beside another one, and resolves to the old and the new path of each. Pictures
     * that cannot be read are left out.
     */
    copyPictures(paths: string[], fromDocument: string, toDocument: string): Promise<[string, string][]>;
    /** Reads a picture by its path from the folder of a document, unless it is still the version `knownVersion`. */
    readPicture(path: string, documentPath: string, knownVersion: string | null): Promise<PictureResult>;
    /** Empties the clipboard if it holds a picture or files, so that cut shapes paste instead of them. */
    clearClipboardPicture(): void;
    /** Stops following the open file, as for a new document. */
    closeFile(): void;
    /** Tells that the editor now shows the file's text after another program changed it. */
    acceptFileChange(content: string): void;
    /** Calls the listener when another program changes the open file. Returns a function that stops listening. */
    onFileChanged(listener: (file: OpenedFile) => void): () => void;
    /**
     * `isConflict` tells that another program also changed the file. `tableNames` are the CSV files that the changes
     * belong to, or left out for those of the document.
     */
    askUnsavedChanges(isConflict: boolean, tableNames?: string[]): Promise<UnsavedChoice>;
    /** Calls the listener when the window is about to close with unsaved changes. */
    onCloseRequested(listener: () => void): () => void;
    /** Closes the window once the renderer has dealt with unsaved changes. */
    closeWindow(): void;
    showError(message: string): Promise<void>;
    /**
     * Lists the files and folders in a folder, folders first and each group by name. Hidden entries and links are left
     * out.
     */
    listFolder(path: string): Promise<FolderEntry[]>;
    /** Reads a file that the user picked in the file explorer, to show it in the bottom panel. */
    readTextFile(path: string): Promise<TextFileResult>;
    /** Follows the file that the bottom panel shows in place of the one before, or stops following with `null`. */
    watchTextFile(path: string | null): void;
    /** Calls the listener when the followed file changes. Returns a function that stops listening. */
    onTextFileChanged(listener: (path: string) => void): () => void;
    /** Reads the CSV file that a box of a document links to, and follows it until `closeTables`. */
    readTable(link: string, documentPath: string): Promise<TableFileResult>;
    /** Writes a CSV file that `readTable` has read. */
    saveTable(request: SaveRequest): Promise<SaveResult>;
    /** Stops following the CSV files, as for another document. */
    closeTables(): void;
    /** Calls the listener when another program changes a CSV file. Returns a function that stops listening. */
    onTableChanged(listener: (path: string) => void): () => void;
    /** Opens a URL or a file path. Resolves to an error message, or `null` on success. */
    openLink(link: string, documentPath: string | null): Promise<string | null>;
    /** Puts text on the clipboard. The main process writes it, so it works while the window has no focus. */
    writeClipboardText(text: string): void;
    /** Opens the folder of a file with the file selected, or only the folder when the file is gone. */
    showInFolder(path: string): void;
    setDirty(isDirty: boolean): void;
    /** Tells the language of the editor, in which the main process writes its dialogs, errors and Jump List. */
    setLanguage(language: Language): void;
}

export const IpcChannel = {
    OpenFile: 'file:open',
    OpenDroppedFile: 'file:open-dropped',
    ChooseImportFile: 'file:choose-import',
    ChooseExportFile: 'file:choose-export',
    ExportFile: 'file:export',
    ConfirmOpened: 'file:opened',
    GetRecentFiles: 'recent:list',
    RemoveRecentFile: 'recent:remove',
    ChooseSaveFile: 'file:choose-save',
    SaveFile: 'file:save',
    AddPicture: 'picture:add',
    CopyPictures: 'picture:copy',
    ReadPicture: 'picture:read',
    ClearClipboardPicture: 'clipboard:clear-picture',
    CloseFile: 'file:close',
    AcceptFileChange: 'file:accept-change',
    FileChanged: 'file:changed',
    AskUnsavedChanges: 'app:ask-unsaved',
    CloseRequested: 'app:close-requested',
    CloseWindow: 'app:close-window',
    ShowError: 'app:show-error',
    ListFolder: 'file:list-folder',
    ReadTextFile: 'file:read-text',
    WatchTextFile: 'file:watch-text',
    TextFileChanged: 'file:text-changed',
    ReadTable: 'table:read',
    SaveTable: 'table:save',
    CloseTables: 'table:close',
    TableChanged: 'table:changed',
    OpenLink: 'shell:open-link',
    WriteClipboardText: 'clipboard:write-text',
    ShowInFolder: 'shell:show-in-folder',
    SetDirty: 'app:set-dirty',
    SetLanguage: 'app:set-language',
} as const;
