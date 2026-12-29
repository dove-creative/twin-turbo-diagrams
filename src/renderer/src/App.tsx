import { useEffect } from 'react';
import { Canvas } from './canvas/Canvas';
import { getLanguage, getMessages, subscribeLanguage } from './i18n/messages';
import { useMessages } from './i18n/useMessages';
import {
    closeExportDialog,
    closeImportDialog,
    isDirty,
    receivePreferences,
    useEditorStore,
    type EditorState,
} from './store/editorStore';
import { getDocumentName } from './store/fileActions';
import { startFileSync } from './store/fileSync';
import { hasPendingWork, subscribePendingWork } from './store/pendingWork';
import { watchPreferences } from './store/preferences';
import { startTables } from './ttdb/tableStore';
import { ExportDialog } from './ui/ExportDialog';
import { MergeMemoDialog } from './ui/MergeMemoDialog';
import { FileDropOverlay } from './ui/FileDropOverlay';
import { FileNoticeBanner } from './ui/FileNoticeBanner';
import { HelpDialog } from './ui/HelpDialog';
import { ImportDialog } from './ui/ImportDialog';
import { BottomPanel } from './ui/BottomPanel';
import { BoxSearch } from './ui/BoxSearch';
import { OriginNotice } from './ui/OriginNotice';
import { PageTabs } from './ui/PageTabs';
import { PropertyPanel } from './ui/PropertyPanel';
import { ShapePanel } from './ui/ShapePanel';
import { TopBar } from './ui/TopBar';
import { ZoomControls } from './ui/ZoomControls';
import { useShortcuts } from './useShortcuts';

const APP_NAME = 'Twin Turbo Diagrams';

export function App() {
    const isShapePanelOpen = useEditorStore((state) => state.isShapePanelOpen);
    const isPropertyPanelOpen = useEditorStore((state) => state.isPropertyPanelOpen);
    const isBottomPanelOpen = useEditorStore((state) => state.isBottomPanelOpen);
    const isPickingLink = useEditorStore((state) => state.linkPickSourceId !== null);
    const importRequest = useEditorStore((state) => state.importRequest);
    const exportTarget = useEditorStore((state) => state.exportTarget);
    const boxMergeChoice = useEditorStore((state) => state.boxMergeChoice);
    const isBoxSearchOpen = useEditorStore((state) => state.boxSearch.isOpen);
    const messages = useMessages();

    useShortcuts();
    useLanguageSync();
    // The document status covers the unsaved work of the tables, so they start first.
    useEffect(startTables, []);
    useDocumentStatusSync();
    useEffect(startFileSync, []);
    useEffect(() => watchPreferences(receivePreferences), []);

    return (
        <div className="app">
            <TopBar />
            <div className="workspace">
                {isShapePanelOpen && <ShapePanel />}
                <main className="canvas-area">
                    <Canvas />
                    {isPickingLink && (
                        <div className="canvas-banner">{messages.app.linkPickBanner}</div>
                    )}
                    <FileNoticeBanner />
                    <OriginNotice />
                    <PageTabs />
                    <ZoomControls />
                    {isBoxSearchOpen && <BoxSearch />}
                    {isBottomPanelOpen && <BottomPanel />}
                </main>
                {isPropertyPanelOpen && <PropertyPanel />}
            </div>
            <HelpDialog />
            {importRequest && <ImportDialog request={importRequest} onClose={closeImportDialog} />}
            {exportTarget && <ExportDialog target={exportTarget} onClose={closeExportDialog} />}
            {boxMergeChoice && <MergeMemoDialog {...boxMergeChoice} />}
            <FileDropOverlay />
        </div>
    );
}

/** Mirrors the language of the editor into the page and the main process, which writes its dialogs in it. */
function useLanguageSync(): void {
    useEffect(() => {
        const sync = (): void => {
            const language = getLanguage();
            const page = document.documentElement;
            page.lang = language;
            page.style.setProperty('--memo-image-label', JSON.stringify(`${getMessages().memo.image}: `));
            window.desktopApi.setLanguage(language);
        };

        sync();
        return subscribeLanguage(sync);
    }, []);
}

/**
 * Mirrors the document name and unsaved state into the window title and the main process. Work beside the document
 * counts for the main process, which then asks the editor before it closes the window.
 */
function useDocumentStatusSync(): void {
    useEffect(() => {
        let lastDirty: boolean | null = null;

        const sync = (state: EditorState): void => {
            const name = getDocumentName(state.filePath ?? state.suggestedPath);
            const isDocumentDirty = isDirty(state);
            const dirty = isDocumentDirty || hasPendingWork();
            document.title = `${isDocumentDirty ? '● ' : ''}${name} - ${APP_NAME}`;

            if (dirty !== lastDirty) {
                lastDirty = dirty;
                window.desktopApi.setDirty(dirty);
            }
        };

        sync(useEditorStore.getState());
        const stopDocument = useEditorStore.subscribe(sync);
        const stopWork = subscribePendingWork(() => sync(useEditorStore.getState()));

        return () => {
            stopDocument();
            stopWork();
        };
    }, []);
}
