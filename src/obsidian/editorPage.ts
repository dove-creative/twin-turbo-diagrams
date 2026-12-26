import type { DesktopApi } from '../shared/desktopApi';

// Contract between the plugin and the page of the editor. Each tab holds the page in a frame of its own, which keeps
// its state and styles apart from Obsidian and from other tabs.

/** What the plugin asks of the page. */
export interface EditorPage {
    /** Shows a document. Fails for text that is no Twin Turbo document. */
    open(path: string, content: string): void;
    /** Takes the new path of the open file after it moved. */
    setFilePath(path: string): void;
    /** Text of the document if it holds changes that are not saved, including a text being typed, or else `null`. */
    takeUnsavedText(): string | null;
}

/** Window of the frame. The plugin sets `desktopApi` before the page starts, and the page then sets `editorPage`. */
export interface EditorWindow extends Window {
    desktopApi: DesktopApi;
    editorPage: EditorPage;
}
