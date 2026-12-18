import { useMessages } from '../i18n/useMessages';
import { useEffect, useState } from 'react';
import type { RecentFile } from '../../../shared/desktopApi';
import { openDocument } from '../store/fileActions';
import { CloseIcon } from './icons';

export function RecentFilesMenu({ onClose }: { onClose: () => void }) {
    const messages = useMessages();
    const [files, setFiles] = useState<RecentFile[]>([]);

    useEffect(() => {
        void window.desktopApi.getRecentFiles().then(setFiles);
    }, []);

    const remove = async (id: string | null): Promise<void> => {
        try {
            setFiles(await window.desktopApi.removeRecentFile(id));
        } catch {
            await window.desktopApi.showError(messages.recentFiles.cannotChange);
        }
    };

    return (
        <div className="recent-files" role="group" aria-label={messages.recentFiles.title}>
            <div className="menu-separator" />
            <div className="recent-header">
                <span>{messages.recentFiles.title}</span>
                {files.length > 0 && (
                    <button
                        type="button"
                        role="menuitem"
                        className="recent-clear"
                        title={messages.recentFiles.clearTitle}
                        onClick={() => void remove(null)}
                    >
                        {messages.recentFiles.clear}
                    </button>
                )}
            </div>
            <div className="recent-list">
                {files.length === 0 && <div className="recent-empty">{messages.recentFiles.empty}</div>}
                {files.map(({ id, path }) => {
                    const split = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
                    const name = path.slice(split + 1);

                    return (
                        <div key={id} className="recent-row">
                            <button
                                type="button"
                                role="menuitem"
                                className="recent-open"
                                title={path}
                                onClick={() => {
                                    onClose();
                                    void openDocument({ recentId: id });
                                }}
                            >
                                <span className="recent-name">{name}</span>
                                <span className="recent-directory">
                                    <bdi dir="ltr">{path.slice(0, split + 1)}</bdi>
                                </span>
                            </button>
                            <button
                                type="button"
                                role="menuitem"
                                className="recent-remove"
                                aria-label={messages.recentFiles.removeLabel(name)}
                                title={messages.recentFiles.remove}
                                onClick={() => void remove(id)}
                            >
                                <CloseIcon size={15} />
                            </button>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
