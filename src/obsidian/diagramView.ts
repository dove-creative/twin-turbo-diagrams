import { FileView, type TFile, type WorkspaceLeaf } from 'obsidian';
import { script, styles } from 'virtual:editor-page';
import { EditorHost, getErrorMessage } from './editorHost';
import type { EditorPage, EditorWindow } from './editorPage';
import { getPluginMessages } from './messages';

export const DIAGRAM_VIEW_TYPE = 'twin-turbo-diagram';
export const DIAGRAM_ICON = 'workflow';

/** Page that the editor starts in. */
const EMPTY_PAGE = '<!doctype html><html><head><meta charset="utf-8"></head><body><div id="root"></div></body></html>';

/** The running page of a frame and what serves it. */
interface Editor {
    page: EditorPage;
    host: EditorHost;
    stopFocusReturn: () => void;
}

/** A tab that shows a diagram file in the editor. */
export class DiagramView extends FileView {
    private frame: HTMLIFrameElement | null = null;
    private editor: Editor | null = null;
    /** Whether the frame takes the keyboard once its page has started. */
    private isFocusRequested = false;

    constructor(leaf: WorkspaceLeaf) {
        super(leaf);
        this.icon = DIAGRAM_ICON;
    }

    getViewType(): string {
        return DIAGRAM_VIEW_TYPE;
    }

    onload(): void {
        super.onload();

        // A file that could not be read opens once another program has fixed it.
        this.registerEvent(this.app.vault.on('modify', (file) => {
            if (this.file !== null && file === this.file && this.frame === null)
                this.showEditor(this.file);
        }));
    }

    async onLoadFile(file: TFile): Promise<void> {
        await super.onLoadFile(file);
        this.showEditor(file);
    }

    async onUnloadFile(file: TFile): Promise<void> {
        await this.closeEditor();
        this.frame = null;
        this.contentEl.empty();
        await super.onUnloadFile(file);
    }

    async onRename(file: TFile): Promise<void> {
        await super.onRename(file);

        if (this.editor !== null) {
            this.editor.host.followFile();
            this.editor.page.setFilePath(this.editor.host.path);
        }
    }

    async onClose(): Promise<void> {
        // Obsidian empties the tab before it unloads the file.
        await this.closeEditor();
        await super.onClose();
    }

    setEphemeralState(state: unknown): void {
        super.setEphemeralState(state);

        if ((state as { focus?: boolean } | null)?.focus) {
            this.isFocusRequested = true;
            this.focusEditor();
        }
    }

    /** Saves the last changes and leaves the page without a file. */
    async closeEditor(): Promise<void> {
        const { editor } = this;

        if (editor === null)
            return;

        this.editor = null;
        editor.stopFocusReturn();
        await editor.host.close(editor.page.takeUnsavedText());
    }

    private showEditor(file: TFile): void {
        this.contentEl.empty();
        const frame = this.contentEl.doc.createElement('iframe');
        frame.className = 'twin-turbo-diagram-frame';
        frame.srcdoc = EMPTY_PAGE;
        // The page loads again whenever Obsidian moves the tab to another place in the window or to another window.
        frame.addEventListener('load', () => void this.startEditor(frame, file));
        this.frame = frame;
        this.contentEl.append(frame);
    }

    private async startEditor(frame: HTMLIFrameElement, file: TFile): Promise<void> {
        const page = frame.contentDocument!;
        const isCurrent = (): boolean => frame === this.frame && page === frame.contentDocument;
        await this.closeEditor();

        if (!isCurrent())
            return;

        const host = new EditorHost(this.app, file);

        try {
            const content = await host.readDocument();

            if (!isCurrent()) {
                await host.close(null);
                return;
            }

            const pageWindow = frame.contentWindow as EditorWindow;
            pageWindow.desktopApi = host;
            page.head.append(createTextElement(page, 'style', styles));
            page.body.append(createTextElement(page, 'script', script));
            pageWindow.editorPage.open(host.path, content);
            this.editor = { page: pageWindow.editorPage, host, stopFocusReturn: this.startFocusReturn(frame) };

            // Obsidian does not notice when the user starts to work in a frame.
            const activate = (): void => this.app.workspace.setActiveLeaf(this.leaf, { focus: false });
            pageWindow.addEventListener('focus', activate);
            pageWindow.addEventListener('pointerdown', activate);
            this.focusEditor();
        } catch (error) {
            await host.close(null);

            if (isCurrent())
                this.showProblem(error);
        }
    }

    private focusEditor(): void {
        if (!this.isFocusRequested || this.editor === null)
            return;

        this.isFocusRequested = false;
        this.frame?.contentWindow?.focus();
    }

    /**
     * Gives the frame the keyboard back when a dialog over the active tab closes, such as the command palette. Obsidian
     * does so for its own elements, but not for those in a frame. Returns a function that stops it.
     */
    private startFocusReturn(frame: HTMLIFrameElement): () => void {
        const { body } = frame.doc;
        const observer = new MutationObserver((changes) => {
            const isDialogClosed = changes
                .flatMap(({ removedNodes }) => [...removedNodes])
                .some((node) => node.instanceOf(HTMLElement) && node.hasClass('modal-container'));
            const isActive = this.app.workspace.getActiveViewOfType(DiagramView) === this;

            if (isDialogClosed && isActive && frame.doc.activeElement === body)
                frame.contentWindow?.focus();
        });
        observer.observe(body, { childList: true });
        return () => observer.disconnect();
    }

    private showProblem(error: unknown): void {
        this.frame = null;
        this.contentEl.empty();
        this.contentEl.createDiv({
            cls: 'twin-turbo-diagram-problem',
            text: `${getPluginMessages().cannotOpen}\n${getErrorMessage(error)}`,
        });
    }
}

function createTextElement(page: Document, tag: 'style' | 'script', text: string): HTMLElement {
    const element = page.createElement(tag);
    element.textContent = text;
    return element;
}
