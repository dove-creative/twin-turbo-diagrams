import { getMessages } from '../i18n/messages';
import { useMessages } from '../i18n/useMessages';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { FolderEntry } from '../../../shared/desktopApi';
import { hasDiagramExtension, hasDrawioExtension } from '../../../shared/diagramFile';
import { joinClassNames } from '../dom';
import { setFileExplorerWidth, useEditorStore } from '../store/editorStore';
import { openDocument } from '../store/fileActions';
import { FILE_EXPLORER_WIDTH } from '../store/preferences';
import { IconButton } from './IconButton';
import {
    ArrowUpIcon, ChevronRightIcon, DiagramFileIcon, FileIcon, FolderIcon, RefreshIcon, TargetIcon,
} from './icons';
import { ResizeHandle } from './ResizeHandle';

// List of the folder that holds the open file, at the left of the bottom panel. Folders open in place, a click or an
// arrow key on any other file but a diagram shows its text beside the list, and a double click opens a diagram in the
// editor and any other file in its own program. The folder above can take the place of the listed one, and a button
// brings back the folder of the open file. The list reads the folders again when the window comes back into focus.

/** Width that the memo beside the file explorer keeps when the explorer gets wider. */
const MEMO_MIN_WIDTH = 360;
/** Indent of each folder level in the list. */
const LEVEL_INDENT = 14;

/** Files and folders of a folder, or `error` for a folder that could not be read. */
type Listing = FolderEntry[] | 'error';

interface Row {
    entry: FolderEntry;
    depth: number;
}

/** Folder that holds `path`, or `null` for the root of a drive. */
export function getParentFolder(path: string): string | null {
    const trimmed = path.replace(/[\\/]+$/, '');
    const index = Math.max(trimmed.lastIndexOf('\\'), trimmed.lastIndexOf('/'));

    if (index < 0)
        return null;

    const parent = trimmed.slice(0, index);

    // The root of a drive keeps its separator, as in `C:\`.
    if (/^[a-z]:$/i.test(parent))
        return `${parent}\\`;

    return parent === '' ? '/' : parent;
}

/** Whether `path` lies somewhere inside `folder`. Windows paths ignore case and take either separator. */
export function isInsideFolder(path: string, folder: string): boolean {
    return normalizePath(path).startsWith(`${normalizePath(folder)}\\`);
}

function normalizePath(path: string): string {
    return path.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase();
}

/** Last part of a folder's path, or the whole path for the root of a drive. */
function getFolderName(path: string): string {
    const trimmed = path.replace(/[\\/]+$/, '');
    const name = trimmed.slice(Math.max(trimmed.lastIndexOf('\\'), trimmed.lastIndexOf('/')) + 1);
    return name === '' || /^[a-z]:$/i.test(name) ? path : name;
}

function isDiagramFile(path: string): boolean {
    return hasDiagramExtension(path) || hasDrawioExtension(path);
}

/** Folders whose contents the list shows: `root` and the open folders in it. */
function getShownFolders(
    root: string,
    listings: ReadonlyMap<string, Listing>,
    expanded: ReadonlySet<string>,
): string[] {
    const folders: string[] = [];

    const visit = (folder: string): void => {
        folders.push(folder);
        const listing = listings.get(folder);

        if (listing === undefined || listing === 'error')
            return;

        for (const entry of listing) {
            if (entry.isFolder && expanded.has(normalizePath(entry.path)))
                visit(entry.path);
        }
    };

    visit(root);
    return folders;
}

async function openEntry(entry: FolderEntry): Promise<void> {
    if (isDiagramFile(entry.path)) {
        await openDocument({ path: entry.path });
        return;
    }

    const error = await window.desktopApi.openLink(entry.path, null);

    if (error !== null)
        await window.desktopApi.showError(`${getMessages().common.cannotOpenFile}\n${error}`);
}

interface FileExplorerProps {
    /** Shows the text of a picked file beside the list. */
    onShowFile: (path: string) => void;
}

export function FileExplorer({ onShowFile }: FileExplorerProps) {
    const messages = useMessages();
    const filePath = useEditorStore((state) => state.filePath);
    const width = useEditorStore((state) => state.fileExplorerWidth);
    const [rootPath, setRootPath] = useState<string | null>(null);
    const [listings, setListings] = useState<ReadonlyMap<string, Listing>>(new Map());
    // Open folders, by their normalized paths.
    const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
    const [selectedPath, setSelectedPath] = useState<string | null>(null);
    const explorerRef = useRef<HTMLElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    // Set until the list has scrolled to the open file that the user asked to see.
    const isRevealingRef = useRef(false);
    const loadingRef = useRef(new Set<string>());
    const stateRef = useRef({ rootPath, listings, expanded });
    stateRef.current = { rootPath, listings, expanded };

    const load = useCallback(async (folder: string): Promise<void> => {
        if (loadingRef.current.has(folder))
            return;

        loadingRef.current.add(folder);
        let listing: Listing;

        try {
            listing = await window.desktopApi.listFolder(folder);
        } catch {
            listing = 'error';
        }

        loadingRef.current.delete(folder);
        setListings((current) => new Map(current).set(folder, listing));
    }, []);

    /** Reads the shown folders again, and forgets the others until they show. */
    const refresh = useCallback((): void => {
        const { rootPath: root, listings: current, expanded: open } = stateRef.current;

        if (root === null)
            return;

        const shown = getShownFolders(root, current, open);
        setListings((latest) => new Map([...latest].filter(([folder]) => shown.includes(folder))));
        shown.forEach((folder) => void load(folder));
    }, [load]);

    // The list follows the open file. It keeps a folder above the file that the user went up to, and opens the
    // folders down to the file so that the file shows.
    useEffect(() => {
        if (filePath === null)
            return;

        const folder = getParentFolder(filePath);

        if (folder === null)
            return;

        if (rootPath === null || !isInsideFolder(filePath, rootPath)) {
            setRootPath(folder);
            return;
        }

        const folders: string[] = [];
        let current: string | null = folder;

        while (current !== null && isInsideFolder(current, rootPath)) {
            folders.push(normalizePath(current));
            current = getParentFolder(current);
        }

        setExpanded((open) => folders.every((path) => open.has(path)) ? open : new Set([...open, ...folders]));
    }, [filePath, rootPath]);

    // A file saved under a new name may be new to its folder.
    useEffect(() => refresh(), [filePath, refresh]);

    useEffect(() => {
        window.addEventListener('focus', refresh);
        return () => window.removeEventListener('focus', refresh);
    }, [refresh]);

    useEffect(() => {
        if (rootPath === null)
            return;

        for (const folder of getShownFolders(rootPath, listings, expanded)) {
            if (!listings.has(folder))
                void load(folder);
        }
    }, [rootPath, listings, expanded, load]);

    useEffect(() => {
        if (!isRevealingRef.current)
            return;

        const row = listRef.current?.querySelector('.file-row.is-current');

        if (row !== null && row !== undefined) {
            row.scrollIntoView({ block: 'nearest' });
            isRevealingRef.current = false;
        }
    });

    /** Lists the folder of the open file again and scrolls to the file. */
    const revealOpenFile = (): void => {
        const folder = filePath === null ? null : getParentFolder(filePath);

        if (folder === null)
            return;

        setRootPath(folder);
        setSelectedPath(filePath);
        isRevealingRef.current = true;
    };

    const isOpen = (entry: FolderEntry): boolean => expanded.has(normalizePath(entry.path));

    /** Picks a row by a click or an arrow key. A focus alone, as when the window comes back, picks nothing. */
    const choose = (entry: FolderEntry): void => {
        setSelectedPath(entry.path);

        if (!entry.isFolder && !isDiagramFile(entry.path))
            onShowFile(entry.path);
    };

    /** Moves the focus to the row at `index` and picks it. */
    const moveTo = (buttons: HTMLButtonElement[], index: number): void => {
        buttons[index].focus();
        choose(rows[index].entry);
    };

    const toggle = (entry: FolderEntry): void => {
        const key = normalizePath(entry.path);
        setExpanded((open) => {
            const next = new Set(open);

            if (!next.delete(key))
                next.add(key);

            return next;
        });
    };

    const open = (entry: FolderEntry): void => {
        if (entry.isFolder)
            toggle(entry);
        else if (filePath === null || normalizePath(entry.path) !== normalizePath(filePath))
            void openEntry(entry);
    };

    const rows: Row[] = [];

    const addRows = (folder: string, depth: number): void => {
        const listing = listings.get(folder);

        if (listing === undefined || listing === 'error')
            return;

        for (const entry of listing) {
            rows.push({ entry, depth });

            if (entry.isFolder && isOpen(entry))
                addRows(entry.path, depth + 1);
        }
    };

    if (rootPath !== null)
        addRows(rootPath, 0);

    // The arrow keys move through the list and open or close folders, and Enter opens the row.
    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
        const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('.file-row')];
        const index = buttons.indexOf(event.target as HTMLButtonElement);

        if (index < 0)
            return;

        const { entry } = rows[index];

        switch (event.key) {
            case 'ArrowDown':
                moveTo(buttons, Math.min(index + 1, buttons.length - 1));
                break;
            case 'ArrowUp':
                moveTo(buttons, Math.max(index - 1, 0));
                break;
            case 'ArrowRight':
                if (entry.isFolder && !isOpen(entry))
                    toggle(entry);

                break;
            case 'ArrowLeft':
                if (entry.isFolder && isOpen(entry))
                    toggle(entry);

                break;
            case 'Enter':
                open(entry);
                break;
            default:
                return;
        }

        // The keys stay in the list instead of moving the selected shapes or editing a box.
        event.preventDefault();
        event.stopPropagation();
    };

    const rootListing = rootPath === null ? undefined : listings.get(rootPath);
    const parentPath = rootPath === null ? null : getParentFolder(rootPath);
    let notice: string | null = null;

    if (rootPath === null)
        notice = messages.fileExplorer.noFile;
    else if (rootListing === 'error')
        notice = messages.fileExplorer.unreadable;
    else if (rootListing !== undefined && rootListing.length === 0)
        notice = messages.fileExplorer.empty;

    return (
        <section ref={explorerRef} className="file-explorer" aria-label={messages.fileExplorer.label} style={{ width }}>
            <ResizeHandle
                dimension="width"
                label={messages.fileExplorer.width}
                className="file-explorer-resize-handle"
                getSize={() => explorerRef.current?.getBoundingClientRect().width ?? width}
                getMaxSize={() => {
                    const panelWidth = explorerRef.current?.parentElement?.clientWidth ?? 0;
                    return Math.max(FILE_EXPLORER_WIDTH.min, panelWidth - MEMO_MIN_WIDTH);
                }}
                minSize={FILE_EXPLORER_WIDTH.min}
                onResize={setFileExplorerWidth}
                onReset={() => setFileExplorerWidth(FILE_EXPLORER_WIDTH.default, true)}
            />
            <div className="file-explorer-header">
                <IconButton
                    label={messages.fileExplorer.parent}
                    isDisabled={parentPath === null}
                    onClick={() => setRootPath(parentPath)}
                >
                    <ArrowUpIcon size={16} />
                </IconButton>
                <span className="file-explorer-folder" title={rootPath ?? undefined}>
                    {rootPath === null ? messages.fileExplorer.files : getFolderName(rootPath)}
                </span>
                <IconButton
                    label={messages.fileExplorer.reveal}
                    isDisabled={filePath === null}
                    onClick={revealOpenFile}
                >
                    <TargetIcon size={16} />
                </IconButton>
                <IconButton label={messages.fileExplorer.refresh} isDisabled={rootPath === null} onClick={refresh}>
                    <RefreshIcon size={16} />
                </IconButton>
            </div>
            {notice !== null && <p className="empty-state">{notice}</p>}
            <div ref={listRef} className="file-explorer-list" onKeyDown={handleKeyDown}>
                {rows.map(({ entry, depth }) => {
                    const isCurrent = !entry.isFolder && filePath !== null
                        && normalizePath(entry.path) === normalizePath(filePath);
                    const Icon = entry.isFolder ? FolderIcon : isDiagramFile(entry.path) ? DiagramFileIcon : FileIcon;

                    return (
                        <button
                            key={entry.path}
                            type="button"
                            className={joinClassNames(
                                'file-row',
                                selectedPath !== null && normalizePath(entry.path) === normalizePath(selectedPath)
                                    && 'is-selected',
                                isCurrent && 'is-current',
                            )}
                            style={{ paddingLeft: 4 + depth * LEVEL_INDENT }}
                            title={entry.path}
                            aria-expanded={entry.isFolder ? isOpen(entry) : undefined}
                            onClick={() => {
                                choose(entry);

                                if (entry.isFolder)
                                    toggle(entry);
                            }}
                            onDoubleClick={() => {
                                if (!entry.isFolder)
                                    open(entry);
                            }}
                        >
                            <span className="file-row-chevron">
                                {entry.isFolder && <ChevronRightIcon size={12} />}
                            </span>
                            <Icon size={15} />
                            <span className="file-row-name">{entry.name}</span>
                        </button>
                    );
                })}
            </div>
        </section>
    );
}
