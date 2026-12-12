// Contract between the main process, the preload bridge and the renderer.

/** Only the main process resolves a launch argument or recent file ID to a path. */
export type OpenFileSource = 'dialog' | 'launch' | { recentId: string };

export interface OpenedFile {
    path: string;
    content: string;
}

export interface RecentFile {
    id: string;
    path: string;
}

export interface SaveRequest {
    /** Target path. `null` asks the user for a path. */
    path: string | null;
    content: string;
    /** Default path or file name shown in the save dialog. */
    suggestedPath: string;
    /** Writes even when another program changed the file since the editor last read or wrote it. */
    overwrite: boolean;
}

export type SaveResult =
    | { status: 'saved'; path: string }
    | { status: 'canceled' }
    /** Another program changed the file since the editor last read or wrote it. `content` is the file's text. */
    | { status: 'conflict'; content: string };

/** Answer to the question of what to do with unsaved changes. */
export type UnsavedChoice = 'save' | 'discard' | 'cancel';

export interface DesktopApi {
    openFile(source: OpenFileSource): Promise<OpenedFile | null>;
    importDrawioFile(): Promise<OpenedFile | null>;
    exportDrawioFile(content: string, suggestedPath: string): Promise<void>;
    confirmOpened(path: string): void;
    getRecentFiles(): Promise<RecentFile[]>;
    /** A null id clears the history. Files on disk are never deleted. */
    removeRecentFile(id: string | null): Promise<RecentFile[]>;
    saveFile(request: SaveRequest): Promise<SaveResult>;
    /** Stops following the open file, as for a new document. */
    closeFile(): void;
    /** Tells that the editor now shows the file's text after another program changed it. */
    acceptFileChange(content: string): void;
    /** Calls the listener when another program changes the open file. Returns a function that stops listening. */
    onFileChanged(listener: (file: OpenedFile) => void): () => void;
    /** `isConflict` tells that another program also changed the file. */
    askUnsavedChanges(isConflict: boolean): Promise<UnsavedChoice>;
    /** Calls the listener when the window is about to close with unsaved changes. */
    onCloseRequested(listener: () => void): () => void;
    /** Closes the window once the renderer has dealt with unsaved changes. */
    closeWindow(): void;
    showError(message: string): Promise<void>;
    /** Opens a URL or a file path. Resolves to an error message, or `null` on success. */
    openLink(link: string, documentPath: string | null): Promise<string | null>;
    setDirty(isDirty: boolean): void;
}

export const IpcChannel = {
    OpenFile: 'file:open',
    ImportDrawioFile: 'file:import-drawio',
    ExportDrawioFile: 'file:export-drawio',
    ConfirmOpened: 'file:opened',
    GetRecentFiles: 'recent:list',
    RemoveRecentFile: 'recent:remove',
    SaveFile: 'file:save',
    CloseFile: 'file:close',
    AcceptFileChange: 'file:accept-change',
    FileChanged: 'file:changed',
    AskUnsavedChanges: 'app:ask-unsaved',
    CloseRequested: 'app:close-requested',
    CloseWindow: 'app:close-window',
    ShowError: 'app:show-error',
    OpenLink: 'shell:open-link',
    SetDirty: 'app:set-dirty',
} as const;
