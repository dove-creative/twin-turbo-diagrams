import { useEffect, useState } from 'react';
import type { RecentFile } from '../../../shared/desktopApi';
import { openDocument } from '../store/fileActions';
import { CloseIcon } from './icons';

export function RecentFilesMenu({ onClose }: { onClose: () => void }) {
    const [files, setFiles] = useState<RecentFile[]>([]);

    useEffect(() => {
        void window.desktopApi.getRecentFiles().then(setFiles);
    }, []);

    const remove = async (id: string | null): Promise<void> => {
        try {
            setFiles(await window.desktopApi.removeRecentFile(id));
        } catch {
            await window.desktopApi.showError('최근 파일 목록을 변경할 수 없습니다.');
        }
    };

    return (
        <div className="recent-files" role="group" aria-label="최근 파일">
            <div className="menu-separator" />
            <div className="recent-header">
                <span>최근 파일</span>
                {files.length > 0 && (
                    <button
                        type="button"
                        role="menuitem"
                        className="recent-clear"
                        title="원본 파일을 유지하고 최근 파일 목록만 비웁니다."
                        onClick={() => void remove(null)}
                    >
                        목록 비우기
                    </button>
                )}
            </div>
            <div className="recent-list">
                {files.length === 0 && <div className="recent-empty">최근 파일이 없습니다.</div>}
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
                                aria-label={`${name} 최근 파일 목록에서 지우기`}
                                title="최근 파일 목록에서 지우기"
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
