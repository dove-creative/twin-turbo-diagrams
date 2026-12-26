import { useEffect } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { App } from '../../renderer/src/App';
import { parseDocument, serializeDocument } from '../../renderer/src/model/fileFormat';
import {
    alignPageOrigins,
    getDocument,
    isDirty,
    loadDocument,
    useEditorStore,
} from '../../renderer/src/store/editorStore';
import { commitActiveField } from '../../renderer/src/store/fileActions';
import '../../renderer/src/styles.css';
import type { EditorPage, EditorWindow } from '../editorPage';
import { forwardKeys } from './forwardKeys';

// Page of the editor inside a tab of Obsidian. It is the same app as the window of the desktop editor.

/** Starts after the shortcuts of the editor, so that they come before those of Obsidian. */
function KeyForwarder() {
    useEffect(forwardKeys, []);
    return null;
}

const editorPage: EditorPage = {
    open(path, content) {
        loadDocument(parseDocument(content), path);
        alignPageOrigins();
    },

    setFilePath(path) {
        useEditorStore.setState({ filePath: path });
    },

    takeUnsavedText() {
        commitActiveField();
        const state = useEditorStore.getState();
        return isDirty(state) ? serializeDocument(getDocument(state)) : null;
    },
};

// The canvas takes its size as it mounts, which a document needs to fit in the view.
flushSync(() => createRoot(document.getElementById('root')!).render(
    <>
        <App />
        <KeyForwarder />
    </>,
));

// Obsidian takes the frame of a closed or moved tab out before it tells the plugin. A text being typed can no longer be
// applied then, while the state stays readable.
window.addEventListener('pagehide', commitActiveField);

(window as unknown as EditorWindow).editorPage = editorPage;
