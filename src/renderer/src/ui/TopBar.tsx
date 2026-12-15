import { useEffect, useRef, useState, type ReactNode } from 'react';
import { joinClassNames, useMediaQuery } from '../dom';
import {
    isDirty,
    openHelp,
    redo,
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
const NARROW_WINDOW_QUERY = '(max-width: 1100px)';

/** Time that the pointer rests on an entry of the folded menu before its submenu opens or another one closes. */
const SUBMENU_DELAY_MS = 150;

const FILE_MENU_ITEMS: MenuItems = [
    { label: '새로 만들기', shortcut: 'Ctrl+N', action: newDocument },
    { label: '열기...', shortcut: 'Ctrl+O', action: openDocument },
    null,
    { label: '저장', shortcut: 'Ctrl+S', action: () => saveDocument() },
    { label: '다른 이름으로 저장...', shortcut: 'Ctrl+Shift+S', action: () => saveDocument(true) },
];

/** Time that the status line tells that the path was copied. */
const PATH_COPY_NOTICE_MS = 2000;

/** The project's README on GitHub, which is the full usage guide. */
const USAGE_PAGE_URL = 'https://github.com/dove-creative/twin-turbo-diagrams#readme';

/** Opens the usage guide in the browser. F1 still opens the usage in the help dialog, which works offline. */
async function openUsagePage(): Promise<void> {
    const error = await window.desktopApi.openLink(USAGE_PAGE_URL, null);

    if (error !== null)
        await window.desktopApi.showError(error);
}

const HELP_MENU_ITEMS: MenuItems = [
    { label: '사용법', action: () => void openUsagePage() },
    { label: '단축키', action: () => openHelp('shortcuts') },
];

const TOOLS: { tool: Tool; label: string; icon: ReactNode }[] = [
    { tool: 'select', label: '선택 (V)', icon: <PointerIcon /> },
    { tool: 'hand', label: '화면 이동 (H, 또는 Space를 누른 채 끌기)', icon: <HandIcon /> },
    { tool: 'arrow', label: '화살표 (A)', icon: <ArrowIcon /> },
    { tool: 'line', label: '선 (L)', icon: <LineIcon /> },
];

export function TopBar() {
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
        ? '경로를 복사했습니다.'
        : getStatus(filePath, hasChanges, fileNotice);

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
                <IconButton label="도형 패널 ([)" isActive={isShapePanelOpen} onClick={toggleShapePanel}>
                    <LeftPanelIcon />
                </IconButton>
                <IconButton label="실행 취소 (Ctrl+Z)" isDisabled={!canUndo} onClick={undo}>
                    <UndoIcon />
                </IconButton>
                <IconButton label="다시 실행 (Ctrl+Y)" isDisabled={!canRedo} onClick={redo}>
                    <RedoIcon />
                </IconButton>
            </div>
            <div className="tool-group">
                {TOOLS.map(({ tool, label, icon }) => (
                    <IconButton key={tool} label={label} isActive={activeTool === tool} onClick={() => setTool(tool)}>
                        {icon}
                    </IconButton>
                ))}
            </div>
            <div className="top-bar-end">
                <IconButton label="아래 패널 (')" isActive={isBottomPanelOpen} onClick={toggleBottomPanel}>
                    <BottomPanelIcon />
                </IconButton>
                <IconButton label="속성 패널 (])" isActive={isPropertyPanelOpen} onClick={togglePropertyPanel}>
                    <RightPanelIcon />
                </IconButton>
            </div>
        </header>
    );
}

function getFolder(filePath: string): string {
    return filePath.replace(/[\\/][^\\/]*$/, '');
}

function getStatus(filePath: string | null, hasChanges: boolean, fileNotice: FileNotice['kind'] | null): string {
    if (fileNotice === 'conflict')
        return '다른 프로그램이 파일을 바꿨습니다.';

    if (fileNotice === 'save-failed')
        return '자동으로 저장하지 못했습니다.';

    if (filePath === null)
        return hasChanges ? '저장하지 않은 변경 사항이 있습니다.' : '아직 저장하지 않은 새 다이어그램';

    return hasChanges ? '곧 자동으로 저장합니다.' : '모든 변경 사항이 저장되었습니다.';
}

/** Menus and commands at the left of the bar, side by side, or under one button while they are folded. */
function MenuBar({ isFolded }: { isFolded: boolean }) {
    const filePath = useEditorStore((state) => state.filePath);
    const entries: (Menu | MenuCommand)[] = [
        { label: '파일', items: FILE_MENU_ITEMS, showRecentFiles: true },
        {
            label: '불러오기',
            title: '.ttd 또는 .drawio 파일의 페이지를 이 문서로 불러옵니다.',
            action: importFile,
        },
        {
            label: '내보내기',
            title: 'PNG, PDF, SVG 이미지나 draw.io 파일로 내보냅니다. 저장 창의 파일 형식에서 고릅니다.',
            action: exportDocument,
        },
        {
            label: '경로 복사',
            shortcut: 'Ctrl+C',
            title: filePath === null
                ? '저장한 파일만 경로를 복사할 수 있습니다.'
                : `이 파일의 경로를 복사합니다. 아무것도 고르지 않고 Ctrl+C를 눌러도 됩니다.\n${filePath}`,
            isDisabled: filePath === null,
            action: copyFilePath,
        },
        {
            label: '폴더 열기',
            title: filePath === null
                ? '저장한 파일만 폴더를 열 수 있습니다.'
                : `이 파일이 있는 폴더를 열고 파일을 선택합니다.\n${getFolder(filePath)}`,
            isDisabled: filePath === null,
            action: showFileInFolder,
        },
        { label: '도움말', items: HELP_MENU_ITEMS },
    ];

    if (isFolded) {
        return (
            <nav className="menu-bar">
                <MenuButton label="메뉴" icon={<MenuIcon />}>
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
            role="menuitem"
            className="menu-item"
            disabled={command.isDisabled}
            title={command.title}
            onClick={() => {
                onClose();
                void command.action();
            }}
        >
            <span>{command.label}</span>
            {command.shortcut !== undefined && <span className="menu-shortcut">{command.shortcut}</span>}
        </button>
    );
}
