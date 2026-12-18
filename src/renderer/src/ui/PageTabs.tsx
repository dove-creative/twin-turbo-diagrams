import { useMessages } from '../i18n/useMessages';
import { useEffect, useRef, useState } from 'react';
import { joinClassNames } from '../dom';
import type { Point } from '../model/types';
import {
    addPage,
    deletePage,
    duplicatePage,
    movePage,
    renamePage,
    switchPage,
    useEditorStore,
} from '../store/editorStore';
import { ContextMenu } from './ContextMenu';
import { IconButton } from './IconButton';
import { PlusIcon } from './icons';
import { useBottomPanelLift } from './BottomPanel';

interface PageMenu {
    pageId: string;
    point: Point;
}

/**
 * Tabs of the document's pages. A double click or F2 renames a page, and the context menu holds the other page
 * commands.
 */
export function PageTabs() {
    const messages = useMessages();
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
        <div className="page-tabs" role="tablist" aria-label={messages.pageTabs.label} style={liftStyle}>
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
                            title={messages.pageTabs.tabTitle(page.name)}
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
                                setMenu({ pageId: page.id, point: { x: event.clientX, y: event.clientY } });
                            }}
                        >
                            {page.name}
                        </button>
                    ))}
            </div>
            <IconButton label={messages.pageTabs.add} onClick={addPage}>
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
    const messages = useMessages();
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
            aria-label={messages.pageTabs.name}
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
    const text = useMessages().pageTabs;
    const pages = useEditorStore((state) => state.pages);
    const index = pages.findIndex((page) => page.id === menu.pageId);

    return (
        <ContextMenu
            point={menu.point}
            label={text.label}
            items={[
                { label: text.rename, action: onRename },
                { label: text.duplicate, action: () => duplicatePage(menu.pageId) },
                { label: text.delete, isDisabled: pages.length < 2, action: () => deletePage(menu.pageId) },
                null,
                { label: text.moveLeft, isDisabled: index <= 0, action: () => movePage(menu.pageId, -1) },
                {
                    label: text.moveRight,
                    isDisabled: index >= pages.length - 1,
                    action: () => movePage(menu.pageId, 1),
                },
            ]}
            onClose={onClose}
        />
    );
}
