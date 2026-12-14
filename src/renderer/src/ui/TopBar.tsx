import { useEffect, useRef, useState, type ReactNode } from 'react';
import { joinClassNames } from '../dom';
import {
    isDirty,
    openHelp,
    redo,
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
    HandIcon,
    LeftPanelIcon,
    LineIcon,
    PointerIcon,
    RedoIcon,
    RightPanelIcon,
    UndoIcon,
} from './icons';

interface MenuEntry {
    label: string;
    shortcut?: string;
    action: () => unknown;
}

/** Entries of a menu, where `null` stands for a separator. */
type MenuItems = (MenuEntry | null)[];

const FILE_MENU_ITEMS: MenuItems = [
    { label: '새로 만들기', shortcut: 'Ctrl+N', action: newDocument },
    { label: '열기...', shortcut: 'Ctrl+O', action: openDocument },
    null,
    { label: '저장', shortcut: 'Ctrl+S', action: () => saveDocument() },
    { label: '다른 이름으로 저장...', shortcut: 'Ctrl+Shift+S', action: () => saveDocument(true) },
];

/** Time that the status line tells that the path was copied. */
const COPIED_NOTICE_MS = 2000;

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
    // A new object for every copy, so that copying again restarts the notice.
    const [copied, setCopied] = useState<{ path: string } | null>(null);
    const status = copied !== null && copied.path === filePath && fileNotice === null
        ? '경로를 복사했습니다.'
        : getStatus(filePath, hasChanges, fileNotice);

    useEffect(() => {
        if (copied === null)
            return;

        const timer = setTimeout(() => setCopied(null), COPIED_NOTICE_MS);
        return () => clearTimeout(timer);
    }, [copied]);

    return (
        <header className="top-bar">
            <div className="top-bar-start">
                <nav className="menu-bar">
                    <MenuButton label="파일" items={FILE_MENU_ITEMS} showRecentFiles />
                    <button
                        type="button"
                        className="menu-button"
                        title=".ttd 또는 .drawio 파일의 페이지를 이 문서로 불러옵니다."
                        onClick={() => void importFile()}
                    >
                        불러오기
                    </button>
                    <button
                        type="button"
                        className="menu-button"
                        title="PNG, PDF, SVG 이미지나 draw.io 파일로 내보냅니다. 저장 창의 파일 형식에서 고릅니다."
                        onClick={() => void exportDocument()}
                    >
                        내보내기
                    </button>
                    <button
                        type="button"
                        className="menu-button"
                        disabled={filePath === null}
                        title={filePath === null
                            ? '저장한 파일만 경로를 복사할 수 있습니다.'
                            : `이 파일의 경로를 복사합니다.\n${filePath}`}
                        onClick={() => {
                            if (filePath !== null && copyFilePath())
                                setCopied({ path: filePath });
                        }}
                    >
                        경로 복사
                    </button>
                    <button
                        type="button"
                        className="menu-button"
                        disabled={filePath === null}
                        title={filePath === null
                            ? '저장한 파일만 폴더를 열 수 있습니다.'
                            : `이 파일이 있는 폴더를 열고 파일을 선택합니다.\n${getFolder(filePath)}`}
                        onClick={() => showFileInFolder()}
                    >
                        폴더 열기
                    </button>
                    <MenuButton label="도움말" items={HELP_MENU_ITEMS} />
                </nav>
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

interface MenuButtonProps {
    label: string;
    items: MenuItems;
    showRecentFiles?: boolean;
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

function MenuButton({ label, items, showRecentFiles }: MenuButtonProps) {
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
                className={joinClassNames('menu-button', isOpen && 'is-open')}
                onClick={() => setIsOpen(!isOpen)}
            >
                {label}
            </button>
            {isOpen && (
                <div className="menu" role="menu">
                    {items.map((item, index) => item === null
                        ? <div key={index} className="menu-separator" />
                        : (
                            <button
                                key={item.label}
                                type="button"
                                role="menuitem"
                                className="menu-item"
                                onClick={() => {
                                    setIsOpen(false);
                                    void item.action();
                                }}
                            >
                                <span>{item.label}</span>
                                {item.shortcut !== undefined && <span className="menu-shortcut">{item.shortcut}</span>}
                            </button>
                        ))}
                    {showRecentFiles && <RecentFilesMenu onClose={() => setIsOpen(false)} />}
                </div>
            )}
        </div>
    );
}
