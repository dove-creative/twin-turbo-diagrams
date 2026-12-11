import { useEffect, useRef, useState, type ReactNode } from 'react';
import { joinClassNames } from '../dom';
import {
    isDirty,
    redo,
    setTool,
    toggleShapePanel,
    togglePropertyPanel,
    undo,
    useEditorStore,
    type Tool,
} from '../store/editorStore';
import { getDocumentName, newDocument, openDocument, saveDocument } from '../store/fileActions';
import { IconButton } from './IconButton';
import {
    ArrowIcon,
    HandIcon,
    LeftPanelIcon,
    LineIcon,
    PointerIcon,
    RedoIcon,
    RightPanelIcon,
    UndoIcon,
} from './icons';

const TOOLS: { tool: Tool; label: string; icon: ReactNode }[] = [
    { tool: 'select', label: '선택 (V)', icon: <PointerIcon /> },
    { tool: 'hand', label: '화면 이동 (H, 또는 Space를 누른 채 끌기)', icon: <HandIcon /> },
    { tool: 'arrow', label: '화살표 (A)', icon: <ArrowIcon /> },
    { tool: 'line', label: '선 (L)', icon: <LineIcon /> },
];

export function TopBar() {
    const filePath = useEditorStore((state) => state.filePath);
    const hasChanges = useEditorStore(isDirty);
    const canUndo = useEditorStore((state) => state.past.length > 0);
    const canRedo = useEditorStore((state) => state.future.length > 0);
    const activeTool = useEditorStore((state) => state.tool);
    const isShapePanelOpen = useEditorStore((state) => state.isShapePanelOpen);
    const isPropertyPanelOpen = useEditorStore((state) => state.isPropertyPanelOpen);

    const status = hasChanges
        ? '저장하지 않은 변경 사항이 있습니다.'
        : filePath === null ? '아직 저장하지 않은 새 다이어그램' : '모든 변경 사항이 저장되었습니다.';

    return (
        <header className="top-bar">
            <div className="top-bar-start">
                <FileMenu />
                <div className="document-title">
                    <div className="document-name">{getDocumentName(filePath)}</div>
                    <div className="document-status">{status}</div>
                </div>
                <div className="toolbar-separator" />
                <IconButton label="도형 패널" isActive={isShapePanelOpen} onClick={toggleShapePanel}>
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
                <IconButton label="속성 패널" isActive={isPropertyPanelOpen} onClick={togglePropertyPanel}>
                    <RightPanelIcon />
                </IconButton>
            </div>
        </header>
    );
}

function FileMenu() {
    const [isOpen, setIsOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!isOpen)
            return;

        const handlePointerDown = (event: PointerEvent): void => {
            if (!menuRef.current?.contains(event.target as Node))
                setIsOpen(false);
        };

        window.addEventListener('pointerdown', handlePointerDown);
        return () => window.removeEventListener('pointerdown', handlePointerDown);
    }, [isOpen]);

    const items: ({ label: string; shortcut: string; action: () => Promise<void> } | null)[] = [
        { label: '새로 만들기', shortcut: 'Ctrl+N', action: newDocument },
        { label: '열기...', shortcut: 'Ctrl+O', action: openDocument },
        null,
        { label: '저장', shortcut: 'Ctrl+S', action: () => saveDocument() },
        { label: '다른 이름으로 저장...', shortcut: 'Ctrl+Shift+S', action: () => saveDocument(true) },
    ];

    return (
        <div className="file-menu" ref={menuRef}>
            <button
                type="button"
                className={joinClassNames('file-menu-button', isOpen && 'is-open')}
                onClick={() => setIsOpen(!isOpen)}
            >
                파일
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
                                <span className="menu-shortcut">{item.shortcut}</span>
                            </button>
                        ))}
                </div>
            )}
        </div>
    );
}
