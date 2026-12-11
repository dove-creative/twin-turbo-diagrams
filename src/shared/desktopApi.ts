// Contract between the main process, the preload bridge and the renderer.

export interface OpenedFile {
    path: string;
    content: string;
}

export interface SaveRequest {
    /** Target path. `null` asks the user for a path. */
    path: string | null;
    content: string;
    /** Default path or file name shown in the save dialog. */
    suggestedPath: string;
}

export interface DesktopApi {
    openFile(): Promise<OpenedFile | null>;
    saveFile(request: SaveRequest): Promise<string | null>;
    confirmDiscard(): Promise<boolean>;
    showError(message: string): Promise<void>;
    /** Opens a URL or a file path. Resolves to an error message, or `null` on success. */
    openLink(link: string, documentPath: string | null): Promise<string | null>;
    setDirty(isDirty: boolean): void;
}

export const IpcChannel = {
    OpenFile: 'file:open',
    SaveFile: 'file:save',
    ConfirmDiscard: 'app:confirm-discard',
    ShowError: 'app:show-error',
    OpenLink: 'shell:open-link',
    SetDirty: 'app:set-dirty',
} as const;
