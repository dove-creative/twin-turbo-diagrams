import { useEffect, useRef, useState } from 'react';
import type { ExportTarget } from '../../../shared/desktopApi';
import { EXPORT_FORMAT_LABELS, writeExport, type ExportScope } from '../store/fileActions';
import { IconButton } from './IconButton';
import { CloseIcon } from './icons';

interface Props {
    target: ExportTarget;
    onClose: () => void;
}

/** Asks whether an image takes the active page or all pages of the document. */
export function ExportDialog({ target, onClose }: Props) {
    const { format, path } = target;
    const ref = useRef<HTMLDialogElement>(null);
    const [scope, setScope] = useState<ExportScope>('page');
    const fileName = path.split(/[\\/]/).pop() ?? path;
    const extension = fileName.slice(fileName.lastIndexOf('.'));

    useEffect(() => {
        const dialog = ref.current!;
        dialog.showModal();
        // Enter exports at once.
        dialog.querySelector<HTMLButtonElement>('.primary')?.focus();
        return () => dialog.close();
    }, []);

    const confirm = () => {
        onClose();
        void writeExport(format, scope);
    };

    return (
        <dialog
            ref={ref}
            className="dialog file-dialog"
            aria-labelledby="export-title"
            onKeyDown={(event) => event.stopPropagation()}
            onCancel={(event) => {
                event.preventDefault();
                onClose();
            }}
        >
            <div className="panel-header">
                <h2 id="export-title">{EXPORT_FORMAT_LABELS[format]}로 내보내기</h2>
                <IconButton label="닫기 (Esc)" onClick={onClose}>
                    <CloseIcon size={16} />
                </IconButton>
            </div>
            <div className="dialog-body">
                <p className="file-dialog-name">{fileName}</p>
                <div role="radiogroup" aria-label="내보낼 페이지">
                    <label className="checkbox-row">
                        <input type="radio" name="scope" checked={scope === 'page'} onChange={() => setScope('page')} />
                        현재 페이지
                    </label>
                    <label className="checkbox-row">
                        <input type="radio" name="scope" checked={scope === 'all'} onChange={() => setScope('all')} />
                        모든 페이지
                    </label>
                </div>
                <p className="hint">
                    {format === 'pdf'
                        ? '모든 페이지를 고르면 페이지마다 그림 크기의 PDF 페이지를 만들어 한 문서에 담습니다.'
                        : `모든 페이지를 고르면 페이지마다 ‘${fileName.slice(0, -extension.length)} - 페이지 이름${extension}’`
                            + ' 파일을 만들고, 같은 이름의 파일은 덮어씁니다.'}
                    {' 빈 페이지는 건너뜁니다.'}
                </p>
            </div>
            <div className="button-row">
                <button className="button" onClick={onClose}>취소</button>
                <button className="button primary" onClick={confirm}>내보내기</button>
            </div>
        </dialog>
    );
}
