import { useEffect, useRef, useState, type ReactNode } from 'react';
import { LANGUAGE_NAMES, LANGUAGES, type Language, type LanguageSetting } from '../../../shared/language';
import { joinClassNames, useMediaQuery } from '../dom';
import { getLanguage, type Messages } from '../i18n/messages';
import { useMessages } from '../i18n/useMessages';
import {
    isDirty,
    openHelp,
    openPreferences,
    redo,
    setLanguagePreference,
    setPathCopyNotice,
    setTool,
    toggleBottomPanel,
    toggleShapePanel,
    togglePropertyPanel,
    undo,
    useEditorStore,
    type FileNotice,
    type Tool,
} from '../store/editorStore';
import {
    copyFilePath,
    exportDocument,
    getDocumentName,
    importFile,
    newDocument,
    openDocument,
    saveDocument,
    showFileInFolder,
} from '../store/fileActions';
import { IconButton } from './IconButton';
import { RecentFilesMenu } from './RecentFilesMenu';
import {
    ArrowIcon,
    BottomPanelIcon,
    CheckIcon,
    ChevronRightIcon,
    HandIcon,
    LeftPanelIcon,
    LineIcon,
    MenuIcon,
    PointerIcon,
    RedoIcon,
    RightPanelIcon,
    UndoIcon,
} from './icons';

interface MenuCommand {
    label: string;
    shortcut?: string;
    /** Tooltip of the command. */
    title?: string;
    isDisabled?: boolean;
    /** Whether the command is the chosen one of a group, which the menu marks. Other commands leave it out. */
    isChecked?: boolean;
    action: () => unknown;
}

/** Commands of a menu, where `null` stands for a separator. */
type MenuItems = (MenuCommand | null)[];

interface Menu {
    label: string;
    items: MenuItems;
    showRecentFiles?: boolean;
}

/** Window width up to which the menus no longer fit beside the tools and fold into one button. */
const NARROW_WINDOW_QUERY = '(max-width: 1200px)';

/** Time that the pointer rests on an entry of the folded menu before its submenu opens or another one closes. */
const SUBMENU_DELAY_MS = 150;

function getFileMenuItems(messages: Messages): MenuItems {
    const { topBar } = messages;
    return [
        { label: topBar.new, shortcut: 'Ctrl+N', action: newDocument },
        { label: topBar.open, shortcut: 'Ctrl+O', action: openDocument },
        null,
        { label: topBar.save, shortcut: 'Ctrl+S', action: () => saveDocument() },
        { label: topBar.saveAs, shortcut: 'Ctrl+Shift+S', action: () => saveDocument(true) },
    ];
}

/** Time that the status line tells that the path was copied. */
const PATH_COPY_NOTICE_MS = 2000;

/** The project's README on GitHub in each language, which is the full usage guide. */
const USAGE_PAGE_URLS: Record<Language, string> = {
    en: 'https://github.com/dove-creative/twin-turbo-diagrams#readme',
    ko: 'https://github.com/dove-creative/twin-turbo-diagrams/blob/main/README.ko.md',
};

/**
 * Opens the usage guide in the language of the editor in the browser. F1 still opens the usage in the help dialog,
 * which works offline.
 */
async function openUsagePage(): Promise<void> {
    const error = await window.desktopApi.openLink(USAGE_PAGE_URLS[getLanguage()], null);

    if (error !== null)
        await window.desktopApi.showError(error);
}

function getHelpMenuItems(messages: Messages): MenuItems {
    return [
        { label: messages.topBar.usage, action: () => void openUsagePage() },
        { label: messages.topBar.shortcuts, action: () => openHelp('shortcuts') },
    ];
}

/** The system's language, then each language by its own name, with the chosen one marked. */
function getLanguageMenuItems(messages: Messages, setting: LanguageSetting): MenuItems {
    return [
        {
            label: messages.language.system,
            title: messages.language.systemTitle,
            isChecked: setting === 'system',
            action: () => setLanguagePreference('system'),
        },
        null,
        ...LANGUAGES.map((language) => ({
            label: LANGUAGE_NAMES[language],
            isChecked: setting === language,
            action: () => setLanguagePreference(language),
        })),
    ];
}

const TOOLS: { tool: Tool; icon: ReactNode }[] = [
    { tool: 'select', icon: <PointerIcon /> },
    { tool: 'hand', icon: <HandIcon /> },
    { tool: 'arrow', icon: <ArrowIcon /> },
    { tool: 'line', icon: <LineIcon /> },
];

export function TopBar() {
    const messages = useMessages();
    const filePath = useEditorStore((state) => state.filePath);
    const suggestedPath = useEditorStore((state) => state.suggestedPath);
    const hasChanges = useEditorStore(isDirty);
    const canUndo = useEditorStore((state) => state.past.length > 0);
    const canRedo = useEditorStore((state) => state.future.length > 0);
    const activeTool = useEditorStore((state) => state.tool);
    const isShapePanelOpen = useEditorStore((state) => state.isShapePanelOpen);
    const isPropertyPanelOpen = useEditorStore((state) => state.isPropertyPanelOpen);
    const isBottomPanelOpen = useEditorStore((state) => state.isBottomPanelOpen);

    const fileNotice = useEditorStore((state) => state.fileNotice?.kind ?? null);
    const pathCopyNotice = useEditorStore((state) => state.pathCopyNotice);
    const isNarrow = useMediaQuery(NARROW_WINDOW_QUERY);
    const status = pathCopyNotice !== null && pathCopyNotice.path === filePath && fileNotice === null
        ? messages.topBar.status.pathCopied
        : getStatus(filePath, hasChanges, fileNotice, messages);

    useEffect(() => {
        if (pathCopyNotice === null)
            return;

        const timer = setTimeout(() => setPathCopyNotice(null), PATH_COPY_NOTICE_MS);
        return () => clearTimeout(timer);
    }, [pathCopyNotice]);

    return (
        <header className={joinClassNames('top-bar', isNarrow && 'is-narrow')}>
            <div className="top-bar-start">
                <MenuBar isFolded={isNarrow} />
                <div className="toolbar-separator" />
                <div className="document-title">
                    <div className="document-name">{getDocumentName(filePath ?? suggestedPath)}</div>
                    <div className="document-status">{status}</div>
                </div>
                <div className="toolbar-separator" />
                <IconButton label={messages.topBar.shapePanel} isActive={isShapePanelOpen} onClick={toggleShapePanel}>
                    <LeftPanelIcon />
                </IconButton>
                <IconButton label={messages.topBar.undo} isDisabled={!canUndo} onClick={undo}>
                    <UndoIcon />
                </IconButton>
                <IconButton label={messages.topBar.redo} isDisabled={!canRedo} onClick={redo}>
                    <RedoIcon />
                </IconButton>
            </div>
            <div className="tool-group">
                {TOOLS.map(({ tool, icon }) => (
                    <IconButton
                        key={tool}
                        label={messages.topBar.tools[tool]}
                        isActive={activeTool === tool}
                        onClick={() => setTool(tool)}
                    >
                        {icon}
                    </IconButton>
                ))}
            </div>
            <div className="top-bar-end">
                <IconButton
                    label={messages.topBar.bottomPanel}
                    isActive={isBottomPanelOpen}
                    onClick={toggleBottomPanel}
                >
                    <BottomPanelIcon />
                </IconButton>
                <IconButton
                    label={messages.topBar.propertyPanel}
                    isActive={isPropertyPanelOpen}
                    onClick={togglePropertyPanel}
                >
                    <RightPanelIcon />
                </IconButton>
            </div>
        </header>
    );
}

function getFolder(filePath: string): string {
    return filePath.replace(/[\\/][^\\/]*$/, '');
}

function getStatus(
    filePath: string | null,
    hasChanges: boolean,
    fileNotice: FileNotice['kind'] | null,
    messages: Messages,
): string {
    const { status } = messages.topBar;

    if (fileNotice === 'conflict')
        return status.conflict;

    if (fileNotice === 'save-failed')
        return status.saveFailed;

    if (filePath === null)
        return hasChanges ? status.unsaved : status.new;

    return hasChanges ? status.saving : status.saved;
}

/** Menus and commands at the left of the bar, side by side, or under one button while they are folded. */
function MenuBar({ isFolded }: { isFolded: boolean }) {
    const messages = useMessages();
    const { topBar } = messages;
    const { isEmbedded } = window.desktopApi;
    const filePath = useEditorStore((state) => state.filePath);
    const language = useEditorStore((state) => state.language);
    const entries: (Menu | MenuCommand)[] = [
        // The app around an embedded editor opens and names the files.
        ...isEmbedded ? [] : [{ label: topBar.file, items: getFileMenuItems(messages), showRecentFiles: true }],
        { label: topBar.import, title: topBar.importTitle, action: importFile },
        {
            label: topBar.export,
            title: isEmbedded ? topBar.exportTitleEmbedded : topBar.exportTitle,
            action: exportDocument,
        },
        {
            label: topBar.copyPath,
            shortcut: 'Ctrl+C',
            title: filePath === null ? topBar.copyPathUnsaved : topBar.copyPathTitle(filePath),
            isDisabled: filePath === null,
            action: copyFilePath,
        },
        {
            label: topBar.openFolder,
            title: filePath === null ? topBar.openFolderUnsaved : topBar.openFolderTitle(getFolder(filePath)),
            isDisabled: filePath === null,
            action: showFileInFolder,
        },
        { label: messages.language.menu, items: getLanguageMenuItems(messages, language) },
        { label: messages.preferences.title, title: messages.preferences.menuTitle, action: openPreferences },
        { label: topBar.help, items: getHelpMenuItems(messages) },
    ];

    if (isFolded) {
        return (
            <nav className="menu-bar">
                <MenuButton label={topBar.menu} icon={<MenuIcon />}>
                    {(close) => <FoldedMenu entries={entries} onClose={close} />}
                </MenuButton>
            </nav>
        );
    }

    return (
        <nav className="menu-bar">
            {entries.map((entry) => 'items' in entry
                ? (
                    <MenuButton key={entry.label} label={entry.label}>
                        {(close) => <MenuContent menu={entry} onClose={close} />}
                    </MenuButton>
                )
                : (
                    <button
                        key={entry.label}
                        type="button"
                        className="menu-button"
                        disabled={entry.isDisabled}
                        title={entry.title}
                        onClick={() => void entry.action()}
                    >
                        {entry.label}
                    </button>
                ))}
        </nav>
    );
}

interface MenuButtonProps {
    label: string;
    /** Shown in place of the label. */
    icon?: ReactNode;
    /** Draws the content of the open menu, which calls `close` once the user chooses a command. */
    children: (close: () => void) => ReactNode;
}

function MenuButton({ label, icon, children }: MenuButtonProps) {
    const [isOpen, setIsOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!isOpen)
            return;

        const handlePointerDown = (event: PointerEvent): void => {
            if (!menuRef.current?.contains(event.target as Node))
                setIsOpen(false);
        };

        const handleEscape = (event: KeyboardEvent): void => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                setIsOpen(false);
            }
        };

        window.addEventListener('pointerdown', handlePointerDown);
        window.addEventListener('keydown', handleEscape, true);
        return () => {
            window.removeEventListener('pointerdown', handlePointerDown);
            window.removeEventListener('keydown', handleEscape, true);
        };
    }, [isOpen]);

    return (
        <div className="menu-root" ref={menuRef}>
            <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={isOpen}
                aria-label={icon === undefined ? undefined : label}
                title={icon === undefined ? undefined : label}
                className={joinClassNames(icon === undefined ? 'menu-button' : 'icon-button', isOpen && 'is-open')}
                onClick={() => setIsOpen(!isOpen)}
            >
                {icon ?? label}
            </button>
            {isOpen && <div className="menu" role="menu">{children(() => setIsOpen(false))}</div>}
        </div>
    );
}

interface FoldedMenuProps {
    entries: (Menu | MenuCommand)[];
    onClose: () => void;
}

/** The entries of the bar one under another, with the menus as submenus at their right. */
function FoldedMenu({ entries, onClose }: FoldedMenuProps) {
    const [openLabel, setOpenLabel] = useState<string | null>(null);
    const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

    useEffect(() => () => clearTimeout(timerRef.current), []);

    // The delay keeps a submenu open while the pointer crosses another entry on its way there.
    const openLater = (label: string | null): void => {
        clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setOpenLabel(label), SUBMENU_DELAY_MS);
    };

    return entries.map((entry) => {
        const { label } = entry;

        if (!('items' in entry)) {
            return (
                <div key={label} onPointerEnter={() => openLater(null)}>
                    <MenuItem command={entry} onClose={onClose} />
                </div>
            );
        }

        const isOpen = openLabel === label;

        return (
            <div key={label} className="menu-root" onPointerEnter={() => openLater(label)}>
                <button
                    type="button"
                    role="menuitem"
                    aria-haspopup="menu"
                    aria-expanded={isOpen}
                    className={joinClassNames('menu-item', isOpen && 'is-open')}
                    onClick={() => {
                        clearTimeout(timerRef.current);
                        setOpenLabel(label);
                    }}
                >
                    <span>{label}</span>
                    <ChevronRightIcon size={14} />
                </button>
                {isOpen && (
                    <div className="menu submenu" role="menu" aria-label={label}>
                        <MenuContent menu={entry} onClose={onClose} />
                    </div>
                )}
            </div>
        );
    });
}

function MenuContent({ menu, onClose }: { menu: Menu; onClose: () => void }) {
    return (
        <>
            {menu.items.map((item, index) => item === null
                ? <div key={index} className="menu-separator" />
                : <MenuItem key={item.label} command={item} onClose={onClose} />)}
            {menu.showRecentFiles && <RecentFilesMenu onClose={onClose} />}
        </>
    );
}

function MenuItem({ command, onClose }: { command: MenuCommand; onClose: () => void }) {
    return (
        <button
            type="button"
            role={command.isChecked === undefined ? 'menuitem' : 'menuitemradio'}
            aria-checked={command.isChecked}
            className="menu-item"
            disabled={command.isDisabled}
            title={command.title}
            onClick={() => {
                onClose();
                void command.action();
            }}
        >
            <span className="menu-label">
                {command.isChecked !== undefined && (
                    <span className="menu-check">{command.isChecked && <CheckIcon size={14} />}</span>
                )}
                {command.label}
            </span>
            {command.shortcut !== undefined && <span className="menu-shortcut">{command.shortcut}</span>}
        </button>
    );
}
