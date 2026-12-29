import { useMessages } from '../i18n/useMessages';
import { useEffect, useState, type CSSProperties } from 'react';
import { buildNodeMap } from '../model/diagram';
import { describeLine, describeNode } from '../model/selectionReference';
import type { MemoOwner } from '../model/types';
import {
    BOTTOM_PANEL_HEIGHT_SHARE,
    getBottomPanelRect,
    setBottomPanelHeight,
    setDataTableShown,
    toggleBottomPanel,
    useEditorStore,
} from '../store/editorStore';
import { getDocumentName } from '../store/fileActions';
import { BOTTOM_PANEL_HEIGHT } from '../store/preferences';
import { DataTableSection } from '../ttdb/DataTable';
import { getTableLink } from '../ttdb/relations';
import { FileExplorer } from './FileExplorer';
import { IconButton } from './IconButton';
import { CloseIcon } from './icons';
import { MemoFields } from './MemoField';
import { ResizeHandle } from './ResizeHandle';
import { getFileName, TextFileView } from './TextFileView';

// Panel across the bottom of the canvas. The file explorer at its left lists the folder of the open file, and the memo
// of the selected box or line, or of the whole file while nothing is selected, takes the rest, its summary and its
// detail side by side in wide boxes. A text file picked in the explorer shows there in place of the memo until the user
// chooses other shapes on the canvas, and a button switches between the memo and the file. Its top edge sets its
// height, and the line between the explorer and the memo the explorer's width. While it is open, the property panel
// leaves the memo out.
//
// A box that links to a CSV file has a data table as well, which shows in place of its memo. The last choice between
// the two holds for the other boxes with tables.

/**
 * Style that moves a control at the bottom of the canvas up to stay above the bottom panel, or `undefined` while the
 * panel is closed. The control's CSS adds the lift to its offset.
 */
export function useBottomPanelLift(): CSSProperties | undefined {
    const lift = useEditorStore((state) => {
        const panel = getBottomPanelRect(state);
        return panel === null ? 0 : state.canvasSize.height - panel.y;
    });
    return lift === 0 ? undefined : { '--bottom-panel-lift': `${lift}px` } as CSSProperties;
}

export function BottomPanel() {
    const messages = useMessages();
    const diagram = useEditorStore((state) => state.diagram);
    const selection = useEditorStore((state) => state.selection);
    const canvasSize = useEditorStore((state) => state.canvasSize);
    const bottomPanelHeight = useEditorStore((state) => state.bottomPanelHeight);
    const isDataTableShown = useEditorStore((state) => state.isDataTableShown);
    const documentName = useEditorStore((state) => getDocumentName(state.filePath ?? state.suggestedPath));
    // Text file last picked in the file explorer, which shows in place of the memo while `isFileShown`.
    const [pickedFilePath, setPickedFilePath] = useState<string | null>(null);
    const [isFileShown, setIsFileShown] = useState(false);
    const shownFilePath = isFileShown ? pickedFilePath : null;
    const selectedIds = `${selection.nodeIds.join()}|${selection.lineIds.join()}`;
    const rect = getBottomPanelRect({ isBottomPanelOpen: true, canvasSize, bottomPanelHeight })!;
    const selectedCount = selection.nodeIds.length + selection.lineIds.length;
    const node = selectedCount === 1 ? diagram.nodes.find(({ id }) => id === selection.nodeIds[0]) : undefined;
    const line = selectedCount === 1 ? diagram.lines.find(({ id }) => id === selection.lineIds[0]) : undefined;
    // An embedded editor reaches only its own file.
    const tableLink = node === undefined || window.desktopApi.isEmbedded ? null : getTableLink(node);
    const isTableShown = tableLink !== null && isDataTableShown && shownFilePath === null;
    // Memo to show with the name of its owner, or `undefined` while several shapes are selected.
    let memo: { owner: MemoOwner; name: string } | undefined;

    if (node !== undefined)
        memo = { owner: { kind: 'node', id: node.id }, name: describeNode(node) };
    else if (line !== undefined)
        memo = { owner: { kind: 'line', id: line.id }, name: describeLine(line, buildNodeMap(diagram)) };
    else if (selectedCount === 0)
        memo = { owner: null, name: documentName };

    const getHeight = (): number => {
        return getBottomPanelRect({ ...useEditorStore.getState(), isBottomPanelOpen: true })!.height;
    };
    const getMaxHeight = (): number => useEditorStore.getState().canvasSize.height * BOTTOM_PANEL_HEIGHT_SHARE;

    // Choosing other shapes on the canvas brings the memo back. The button still switches to the file.
    useEffect(() => setIsFileShown(false), [selectedIds]);

    const showFile = (path: string): void => {
        setPickedFilePath(path);
        setIsFileShown(true);
    };

    const showMemo = (): void => {
        setIsFileShown(false);

        if (tableLink !== null)
            setDataTableShown(false);
    };

    const showTable = (): void => {
        setIsFileShown(false);
        setDataTableShown(true);
    };

    // One button for each other view that the selection has, so that two views switch back and forth in one place.
    const switches = (
        <>
            {tableLink !== null && !isTableShown && (
                <button type="button" className="button memo-section-switch" onClick={showTable}>
                    {messages.dataTable.show}
                </button>
            )}
            {(isTableShown || shownFilePath !== null) && (
                <button type="button" className="button memo-section-switch" onClick={showMemo}>
                    {messages.bottomPanel.showMemo}
                </button>
            )}
            {pickedFilePath !== null && shownFilePath === null && (
                <button
                    type="button"
                    className="button memo-section-switch"
                    title={pickedFilePath}
                    onClick={() => setIsFileShown(true)}
                >
                    {messages.bottomPanel.showFile}
                </button>
            )}
        </>
    );
    let content;

    if (shownFilePath !== null) {
        content = <TextFileView key={shownFilePath} path={shownFilePath} label={getFileName(shownFilePath)} />;
    } else if (memo !== undefined) {
        // The summary stands at the left of the detail, each named by its placeholder rather than a label.
        content = (
            <div className="memo-parts">
                <MemoFields owner={memo.owner} fillsPanel />
            </div>
        );
    } else {
        content = (
            <div className="empty-state">
                <p>{messages.bottomPanel.noSelection}</p>
            </div>
        );
    }

    return (
        <section
            className="side-panel bottom-panel"
            style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
        >
            <ResizeHandle
                dimension="height"
                direction={-1}
                label={messages.bottomPanel.height}
                className="bottom-panel-resize-handle"
                getSize={getHeight}
                getMaxSize={() => Math.min(BOTTOM_PANEL_HEIGHT.max, Math.max(BOTTOM_PANEL_HEIGHT.min, getMaxHeight()))}
                minSize={BOTTOM_PANEL_HEIGHT.min}
                onResize={setBottomPanelHeight}
                onReset={() => setBottomPanelHeight(BOTTOM_PANEL_HEIGHT.default, true)}
            />
            {/* The app around an embedded editor lists the files. */}
            {!window.desktopApi.isEmbedded && <FileExplorer onShowFile={showFile} />}
            <div className="memo-section">
                {isTableShown ? (
                    <DataTableSection node={node!} link={tableLink}>{switches}</DataTableSection>
                ) : (
                    <>
                        {/* The title stands beside the memo, so that the memo takes the whole height of the panel. */}
                        <div className="memo-section-heading">
                            {shownFilePath === null ? (
                                <>
                                    <h2>{messages.bottomPanel.memo}</h2>
                                    {memo !== undefined && <span className="memo-section-target">{memo.name}</span>}
                                </>
                            ) : (
                                <>
                                    <h2>{messages.bottomPanel.file}</h2>
                                    <span className="memo-section-target" title={shownFilePath}>
                                        {getFileName(shownFilePath)}
                                    </span>
                                </>
                            )}
                            {switches}
                        </div>
                        <div className="memo-section-body">{content}</div>
                    </>
                )}
                <IconButton label={messages.bottomPanel.close} onClick={toggleBottomPanel}>
                    <CloseIcon size={16} />
                </IconButton>
            </div>
        </section>
    );
}
