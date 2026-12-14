import { useEffect, useRef, useState } from 'react';
import { joinClassNames } from '../dom';
import {
    addPage,
    deletePage,
    duplicatePage,
    movePage,
    renamePage,
    switchPage,
    useEditorStore,
} from '../store/editorStore';
import { IconButton } from './IconButton';
import { PlusIcon } from './icons';
import { useBottomPanelLift } from './BottomPanel';

interface PageMenu {
    pageId: string;
    x: number;
    y: number;
}

/**
 * Tabs of the document's pages. A double click or F2 renames a page, and the context menu holds the other page
 * commands.
 */
export function PageTabs() {
    const pages = useEditorStore((state) => state.pages);
    const pageId = useEditorStore((state) => state.pageId);
    const [renamingId, setRenamingId] = useState<string | null>(null);
    const [menu, setMenu] = useState<PageMenu | null>(null);
    const activeTabRef = useRef<HTMLButtonElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    // Page whose name field just closed. Its tab takes the focus back if the field had it.
    const renamedIdRef = useRef<string | null>(null);
    const liftStyle = useBottomPanelLift();

    useEffect(() => {
        activeTabRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }, [pageId]);

    useEffect(() => {
        const id = renamedIdRef.current;
        renamedIdRef.current = null;

        if (renamingId !== null || id === null || (document.activeElement ?? document.body) !== document.body)
            return;

        listRef.current?.querySelector<HTMLElement>(`[data-page-id="${CSS.escape(id)}"]`)?.focus();
    }, [renamingId]);

    return (
        <div className="page-tabs" role="tablist" aria-label="페이지" style={liftStyle}>
            <div ref={listRef} className="page-tab-list">
                {pages.map((page) => page.id === renamingId
                    ? (
                        <PageNameInput
                            key={page.id}
                            name={page.name}
                            onDone={(name) => {
                                renamedIdRef.current = page.id;
                                setRenamingId(null);

                                if (name !== null)
                                    renamePage(page.id, name);
                            }}
                        />
                    )
                    : (
                        <button
                            key={page.id}
                            ref={page.id === pageId ? activeTabRef : undefined}
                            type="button"
                            role="tab"
                            aria-selected={page.id === pageId}
                            className={joinClassNames('page-tab', page.id === pageId && 'is-active')}
                            data-page-id={page.id}
                            title={`${page.name} (두 번 누르거나 F2를 누르면 이름 바꾸기)`}
                            onClick={() => switchPage(page.id)}
                            onDoubleClick={() => setRenamingId(page.id)}
                            onKeyDown={(event) => {
                                // F2 on the canvas edits text, so the tab keeps the key to itself.
                                if (event.key !== 'F2')
                                    return;

                                event.preventDefault();
                                event.stopPropagation();
                                setRenamingId(page.id);
                            }}
                            onContextMenu={(event) => {
                                event.preventDefault();
                                switchPage(page.id);
                                setMenu({ pageId: page.id, x: event.clientX, y: event.clientY });
                            }}
                        >
                            {page.name}
                        </button>
                    ))}
            </div>
            <IconButton label="페이지 추가" onClick={addPage}>
                <PlusIcon size={16} />
            </IconButton>
            {menu && (
                <PageContextMenu
                    menu={menu}
                    onRename={() => setRenamingId(menu.pageId)}
                    onClose={() => setMenu(null)}
                />
            )}
        </div>
    );
}

interface PageNameInputProps {
    name: string;
    /** Called with the new name, or `null` when renaming is canceled. */
    onDone: (name: string | null) => void;
}

function PageNameInput({ name, onDone }: PageNameInputProps) {
    const ref = useRef<HTMLInputElement>(null);
    const isDone = useRef(false);

    useEffect(() => {
        ref.current?.select();
    }, []);

    const finish = (value: string | null): void => {
        if (isDone.current)
            return;

        isDone.current = true;
        onDone(value);
    };

    return (
        <input
            ref={ref}
            className="page-name-input"
            aria-label="페이지 이름"
            defaultValue={name}
            size={Math.max(name.length + 2, 6)}
            onBlur={(event) => finish(event.currentTarget.value)}
            onKeyDown={(event) => {
                if (event.nativeEvent.isComposing)
                    return;

                if (event.key === 'Enter')
                    finish(event.currentTarget.value);
                else if (event.key === 'Escape')
                    finish(null);
            }}
        />
    );
}

interface PageContextMenuProps {
    menu: PageMenu;
    onRename: () => void;
    onClose: () => void;
}

function PageContextMenu({ menu, onRename, onClose }: PageContextMenuProps) {
    const ref = useRef<HTMLDivElement>(null);
    const pages = useEditorStore((state) => state.pages);
    const index = pages.findIndex((page) => page.id === menu.pageId);

    useEffect(() => {
        const handlePointerDown = (event: PointerEvent): void => {
            if (!ref.current?.contains(event.target as Node))
                onClose();
        };

        const handleEscape = (event: KeyboardEvent): void => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                onClose();
            }
        };

        window.addEventListener('pointerdown', handlePointerDown);
        window.addEventListener('keydown', handleEscape, true);
        return () => {
            window.removeEventListener('pointerdown', handlePointerDown);
            window.removeEventListener('keydown', handleEscape, true);
        };
    }, [onClose]);

    const items = [
        { label: '이름 바꾸기', isDisabled: false, action: onRename },
        { label: '복제', isDisabled: false, action: () => duplicatePage(menu.pageId) },
        { label: '삭제', isDisabled: pages.length < 2, action: () => deletePage(menu.pageId) },
        null,
        { label: '왼쪽으로 옮기기', isDisabled: index <= 0, action: () => movePage(menu.pageId, -1) },
        { label: '오른쪽으로 옮기기', isDisabled: index >= pages.length - 1, action: () => movePage(menu.pageId, 1) },
    ];

    return (
        <div
            ref={ref}
            className="menu page-menu"
            role="menu"
            style={{ left: menu.x, bottom: window.innerHeight - menu.y }}
        >
            {items.map((item, i) => item === null
                ? <div key={i} className="menu-separator" />
                : (
                    <button
                        key={item.label}
                        type="button"
                        role="menuitem"
                        className="menu-item"
                        disabled={item.isDisabled}
                        onClick={() => {
                            onClose();
                            item.action();
                        }}
                    >
                        {item.label}
                    </button>
                ))}
        </div>
    );
}
