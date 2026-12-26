import { Notice, Plugin, TFolder } from 'obsidian';
import { setLanguage as setDialogLanguage } from '../main/messages';
import { setLanguage as setDocumentLanguage } from '../renderer/src/i18n/messages';
import { serializeDocument } from '../renderer/src/model/fileFormat';
import { createDocument } from '../renderer/src/model/pages';
import { FILE_EXTENSION } from '../shared/diagramFile';
import { DIAGRAM_ICON, DIAGRAM_VIEW_TYPE, DiagramView } from './diagramView';
import { createDiagramFile, getErrorMessage } from './editorHost';
import { getAppLanguage, getPluginMessages } from './messages';

/** Opens diagram files in tabs of Obsidian. */
export default class TwinTurboDiagramsPlugin extends Plugin {
    onload(): void {
        // The editor sets the language of its dialogs to its own once a tab opens.
        setDialogLanguage(getAppLanguage());
        setDocumentLanguage(getAppLanguage());

        this.registerView(DIAGRAM_VIEW_TYPE, (leaf) => new DiagramView(leaf));
        this.registerExtensions([FILE_EXTENSION.slice(1)], DIAGRAM_VIEW_TYPE);

        this.addCommand({
            id: 'create-diagram',
            name: getPluginMessages().newDiagram,
            icon: DIAGRAM_ICON,
            callback: () => {
                const { fileManager, workspace } = this.app;
                void this.createDiagram(fileManager.getNewFileParent(workspace.getActiveFile()?.path ?? ''));
            },
        });

        this.registerEvent(this.app.workspace.on('file-menu', (menu, file) => {
            if (!(file instanceof TFolder))
                return;

            menu.addItem((item) => item
                .setTitle(getPluginMessages().newDiagramHere)
                .setIcon(DIAGRAM_ICON)
                .setSection('action-primary')
                .onClick(() => void this.createDiagram(file)));
        }));

        // Obsidian waits for these before it quits, which leaves the tabs open.
        this.registerEvent(this.app.workspace.on('quit', (tasks) => {
            for (const { view } of this.app.workspace.getLeavesOfType(DIAGRAM_VIEW_TYPE)) {
                if (view instanceof DiagramView)
                    tasks.addPromise(view.closeEditor());
            }
        }));
    }

    private async createDiagram(folder: TFolder): Promise<void> {
        const messages = getPluginMessages();

        try {
            const content = serializeDocument(createDocument());
            const file = await createDiagramFile(this.app, folder.path, messages.untitled, content);
            await this.app.workspace.getLeaf('tab').openFile(file);
        } catch (error) {
            new Notice(`${messages.cannotCreate}\n${getErrorMessage(error)}`);
        }
    }
}
