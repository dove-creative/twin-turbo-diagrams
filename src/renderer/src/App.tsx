import { useEffect } from 'react';
import { Canvas } from './canvas/Canvas';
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
import { watchPreferences } from './store/preferences';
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

    useShortcuts();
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
                        <div className="canvas-banner">연결할 상자를 누르세요. Esc를 누르면 취소합니다.</div>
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

/** Mirrors the document name and unsaved state into the window title and the main process. */
function useDocumentStatusSync(): void {
    useEffect(() => {
        let lastDirty: boolean | null = null;

        const sync = (state: EditorState): void => {
            const dirty = isDirty(state);
            const name = getDocumentName(state.filePath ?? state.suggestedPath);
            document.title = `${dirty ? '● ' : ''}${name} - ${APP_NAME}`;

            if (dirty !== lastDirty) {
                lastDirty = dirty;
                window.desktopApi.setDirty(dirty);
            }
        };

        sync(useEditorStore.getState());
        return useEditorStore.subscribe(sync);
    }, []);
}
