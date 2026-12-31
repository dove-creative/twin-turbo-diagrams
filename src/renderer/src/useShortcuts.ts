import { useEffect } from 'react';
import { hasSelectedText, isTypingTarget } from './dom';
import { GRID_SIZE } from './model/constants';
import {
    addTextAtPointer,
    cancelLinkPick,
    clearSelection,
    closeHelp,
    copyLineStyle,
    copySelection,
    cutSelection,
    deleteSelection,
    duplicateSelection,
    fitToContent,
    getPointerOrViewportCenter,
    insertPaletteItem,
    isEditingText,
    moveSelectedGridLines,
    nudgeSelection,
    openBoxSearch,
    openHelp,
    PALETTE_ITEMS,
    PALETTE_KEYS,
    pasteLineStyle,
    redo,
    resetZoom,
    selectAll,
    setSelection,
    setTool,
    startEditing,
    startEditingLabel,
    stepFontSize,
    switchPageBy,
    toggleBottomPanel,
    toggleGrid,
    togglePropertyPanel,
    toggleShapePanel,
    toggleStyle,
    undo,
    useEditorStore,
    zoomBy,
} from './store/editorStore';
import { copyFilePath, newDocument, openDocument, saveDocument } from './store/fileActions';
import { paste } from './store/pictureActions';

const ZOOM_STEP = 1.2;

// Letter shortcuts use `event.code`, so they also work while a Korean input mode is on.
export function useShortcuts(): void {
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent): void => {
            const hasModifier = event.ctrlKey || event.metaKey;

            const { isEmbedded } = window.desktopApi;

            // Any other open dialog keeps the keys from the diagram behind it, also while none of its fields has the focus.
            if (useEditorStore.getState().helpTopic === null && document.querySelector('dialog[open]') !== null)
                return;

            // File commands work even while a text field has focus. The app around an embedded editor has its own.
            if (hasModifier && event.code === 'KeyS' && !(isEmbedded && event.shiftKey)) {
                event.preventDefault();
                void saveDocument(event.shiftKey);
                return;
            }

            if (hasModifier && event.code === 'KeyO' && !isEmbedded) {
                event.preventDefault();
                void openDocument();
                return;
            }

            if (hasModifier && event.code === 'KeyN' && !isEmbedded) {
                event.preventDefault();
                void newDocument();
                return;
            }

            const state = useEditorStore.getState();

            // The help dialog takes the keyboard until it closes.
            if (state.helpTopic !== null) {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    closeHelp();
                }

                return;
            }

            if (event.key === 'F1') {
                event.preventDefault();
                openHelp('usage');
                return;
            }

            // The search opens from a memo or a cell being edited too, and selects its query when it is open.
            if (hasModifier && event.code === 'KeyF') {
                event.preventDefault();
                openBoxSearch();
                return;
            }

            if (isTypingTarget(event.target) || event.isComposing || isEditingText(state))
                return;

            if (hasModifier && (event.key === 'PageUp' || event.key === 'PageDown')) {
                event.preventDefault();
                switchPageBy(event.key === 'PageUp' ? -1 : 1);
                return;
            }

            if (hasModifier) {
                if (!runModifierShortcut(event))
                    return;
            } else if (!runPlainShortcut(event)) {
                return;
            }

            event.preventDefault();
        };

        // Ctrl+V comes as a paste event, which alone gives the pictures on the clipboard. An open dialog covers the
        // canvas, so nothing is pasted behind it.
        const handlePaste = (event: ClipboardEvent): void => {
            const state = useEditorStore.getState();
            const hasDialog = state.helpTopic !== null || document.querySelector('dialog[open]') !== null;

            if (hasDialog || isTypingTarget(event.target) || isEditingText(state))
                return;

            event.preventDefault();
            void paste(event.clipboardData);
        };

        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('paste', handlePaste);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('paste', handlePaste);
        };
    }, []);
}

function runModifierShortcut(event: KeyboardEvent): boolean {
    switch (event.code) {
        case 'KeyZ':
            if (event.shiftKey)
                redo();
            else
                undo();

            return true;
        case 'KeyY':
            redo();
            return true;
        case 'KeyA':
            selectAll();
            return true;
        // With Shift, copying and pasting take the style of lines, as format painting in office programs does.
        case 'KeyC':
            if (event.shiftKey) {
                copyLineStyle();
                return true;
            }

            if (copySelection())
                return true;

            // Without selected shapes, text selected in a panel is copied as usual, or else the path of the file.
            if (hasSelectedText())
                return false;

            copyFilePath();
            return true;
        case 'KeyX':
            cutSelection();
            return true;
        case 'KeyV':
            // Without Shift, the browser goes on to send the paste event.
            if (!event.shiftKey)
                return false;

            pasteLineStyle();
            return true;
        case 'KeyD':
            duplicateSelection();
            return true;
        case 'KeyB':
            toggleStyle('bold');
            return true;
        case 'KeyI':
            toggleStyle('italic');
            return true;
        case 'KeyU':
            toggleStyle('underline');
            return true;
        case 'Equal':
        case 'NumpadAdd':
            zoomBy(ZOOM_STEP);
            return true;
        case 'Minus':
        case 'NumpadSubtract':
            zoomBy(1 / ZOOM_STEP);
            return true;
        case 'Digit0':
        case 'Numpad0':
            resetZoom();
            return true;
        case 'KeyH':
            if (!event.shiftKey)
                return false;

            fitToContent();
            return true;
        case 'KeyG':
            if (!event.shiftKey)
                return false;

            toggleGrid();
            return true;
        // Ctrl+Shift+> and Ctrl+Shift+< step the text size, as in word processors.
        case 'Period':
        case 'Comma':
            if (!event.shiftKey)
                return false;

            stepFontSize(event.code === 'Period' ? 1 : -1);
            return true;
        default:
            return false;
    }
}

function runPlainShortcut(event: KeyboardEvent): boolean {
    const { selection, linkPickSourceId } = useEditorStore.getState();
    const step = event.shiftKey ? GRID_SIZE : 1;

    // With cells selected, Alt moves their rows or columns within the box instead of the box.
    if (event.altKey && selection.cells !== undefined && event.key.startsWith('Arrow')) {
        const isRow = event.key === 'ArrowUp' || event.key === 'ArrowDown';
        const isBack = event.key === 'ArrowUp' || event.key === 'ArrowLeft';
        moveSelectedGridLines(isRow ? 'row' : 'column', isBack ? -1 : 1);
        return true;
    }

    switch (event.key) {
        case 'Delete':
        case 'Backspace':
            deleteSelection();
            return true;
        case 'Escape':
            if (linkPickSourceId !== null) {
                cancelLinkPick();
            } else if (selection.cells !== undefined) {
                // Steps back from the cells to their box.
                setSelection({ nodeIds: selection.nodeIds, lineIds: [] });
            } else {
                clearSelection();
                setTool('select');
            }

            return true;
        case 'Enter':
        case 'F2':
            if (selection.nodeIds.length + selection.lineIds.length !== 1)
                return false;

            if (selection.lineIds.length === 1)
                startEditingLabel(selection.lineIds[0]);
            else
                startEditing(selection.nodeIds[0]);

            return true;
        case 'ArrowLeft':
            nudgeSelection(-step, 0);
            return true;
        case 'ArrowRight':
            nudgeSelection(step, 0);
            return true;
        case 'ArrowUp':
            nudgeSelection(0, -step);
            return true;
        case 'ArrowDown':
            nudgeSelection(0, step);
            return true;
    }

    if (event.altKey || event.shiftKey)
        return false;

    // Number keys add shape panel items under the pointer.
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code);
    const item = digit === null ? undefined : PALETTE_ITEMS.find((candidate) => PALETTE_KEYS[candidate] === digit[1]);

    if (item !== undefined) {
        insertPaletteItem(item, getPointerOrViewportCenter());
        return true;
    }

    switch (event.code) {
        case 'KeyV':
            setTool('select');
            return true;
        case 'KeyH':
            setTool('hand');
            return true;
        case 'KeyA':
            setTool('arrow');
            return true;
        case 'KeyL':
            setTool('line');
            return true;
        // Adds a box as the 1 key does.
        case 'KeyB':
            insertPaletteItem('box', getPointerOrViewportCenter());
            return true;
        case 'KeyT':
            addTextAtPointer();
            return true;
        // Shows the whole diagram, as the fit button under the canvas does.
        case 'KeyZ':
            fitToContent();
            return true;
        // The bracket keys show or hide the panels on their side, and the quote key beside them the bottom panel.
        case 'BracketLeft':
            toggleShapePanel();
            return true;
        case 'BracketRight':
            togglePropertyPanel();
            return true;
        case 'Quote':
            toggleBottomPanel();
            return true;
        default:
            return false;
    }
}
