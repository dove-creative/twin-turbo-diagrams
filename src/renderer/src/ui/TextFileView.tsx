import { getMessages } from '../i18n/messages';
import { useMessages } from '../i18n/useMessages';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { EditorState, type Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { useEffect, useRef, useState } from 'react';
import type { TextFileResult } from '../../../shared/desktopApi';
import { livePreview, tableBlocks } from './livePreview';

// File that the user picked in the file explorer, shown in place of the memo only to read. Markdown shows formatted
// as a memo does, and its tables as tables. Other text shows as it is. The view reads the file again when it changes
// on disk.

const textTheme = EditorView.theme({
    '&': { fontSize: '13px' },
    '.cm-scroller': { fontFamily: 'inherit', lineHeight: '1.55', overflow: 'auto' },
    '.cm-content': { padding: '8px 0' },
    '.cm-line': { padding: '0 10px' },
});

/** Code and other plain text keep their columns. */
const plainTextTheme = EditorView.theme({
    '.cm-scroller': { fontFamily: '"Cascadia Mono", Consolas, monospace', fontSize: '12px' },
});

/** What the view shows: the file, why it shows none, or nothing until the file is read. */
type ShownFile = TextFileResult | { status: 'error' } | null;

/** Last part of a file's path. */
export function getFileName(path: string): string {
    return path.slice(Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/')) + 1);
}

function isMarkdownFile(path: string): boolean {
    return /\.(md|markdown)$/i.test(path);
}

/** Opens a link of the file. A relative path starts at the file's folder. */
async function openFileLink(href: string, filePath: string): Promise<void> {
    const error = await window.desktopApi.openLink(href, filePath);

    if (error !== null)
        await window.desktopApi.showError(`${getMessages().common.cannotOpenLink}\n${error}`);
}

function getExtensions(path: string, label: string): Extension[] {
    const extensions: Extension[] = [
        EditorState.readOnly.of(true),
        EditorView.editable.of(false),
        EditorView.contentAttributes.of({ 'aria-label': label }),
        textTheme,
    ];

    if (!isMarkdownFile(path))
        return [...extensions, plainTextTheme];

    const preview = livePreview((href) => void openFileLink(href, path));
    return [...extensions, markdown({ base: markdownLanguage }), EditorView.lineWrapping, preview, tableBlocks];
}

interface TextFileViewProps {
    /** File to show. Give each file its own view, with `key`. */
    path: string;
    /** Name that screen readers give the text. */
    label: string;
}

export function TextFileView({ path, label }: TextFileViewProps) {
    const messages = useMessages();
    const hostRef = useRef<HTMLDivElement>(null);
    const viewRef = useRef<EditorView | null>(null);
    const [file, setFile] = useState<ShownFile>(null);
    const content = file?.status === 'text' ? file.content : null;

    useEffect(() => {
        let isShown = true;

        const read = async (): Promise<void> => {
            let result: ShownFile;

            try {
                result = await window.desktopApi.readTextFile(path);
            } catch {
                result = { status: 'error' };
            }

            if (isShown)
                setFile(result);
        };
        const readChanged = (changedPath: string): void => {
            if (changedPath === path)
                void read();
        };
        const readOnFocus = (): void => void read();

        void read();
        window.desktopApi.watchTextFile(path);
        const stopListening = window.desktopApi.onTextFileChanged(readChanged);
        // A watch can miss a change, such as on a network drive, so the file is read again when the window comes back.
        window.addEventListener('focus', readOnFocus);

        return () => {
            isShown = false;
            stopListening();
            window.removeEventListener('focus', readOnFocus);
            window.desktopApi.watchTextFile(null);
        };
    }, [path]);

    useEffect(() => {
        if (content === null)
            return;

        const view = viewRef.current;

        if (view === null) {
            viewRef.current = new EditorView({
                parent: hostRef.current!,
                state: EditorState.create({ doc: content, extensions: getExtensions(path, label) }),
            });
            return;
        }

        if (view.state.doc.toString() !== content)
            view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: content } });
    }, [content, path, label]);

    useEffect(() => () => {
        viewRef.current?.destroy();
        viewRef.current = null;
    }, []);

    let notice: string | null = null;

    if (file?.status === 'binary')
        notice = messages.textFileView.binary;
    else if (file?.status === 'too-large')
        notice = messages.textFileView.tooLarge;
    else if (file?.status === 'error')
        notice = messages.textFileView.unreadable;

    return (
        <>
            {notice !== null && <div className="empty-state"><p>{notice}</p></div>}
            <div ref={hostRef} className="memo-editor is-filling text-file-view" hidden={content === null} />
        </>
    );
}
