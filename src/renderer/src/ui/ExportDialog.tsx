import { useMessages } from '../i18n/useMessages';
import { useEffect, useRef, useState } from 'react';
import type { ExportTarget } from '../../../shared/desktopApi';
import { writeExport, type ExportScope } from '../store/fileActions';
import { IconButton } from './IconButton';
import { CloseIcon } from './icons';

interface Props {
    target: ExportTarget;
    onClose: () => void;
}

/** Asks whether an image takes the active page or all pages of the document. */
export function ExportDialog({ target, onClose }: Props) {
    const messages = useMessages();
    const text = messages.exportDialog;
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
                <h2 id="export-title">{text.title(messages.document.exportFormats[format])}</h2>
                <IconButton label={messages.common.close} onClick={onClose}>
                    <CloseIcon size={16} />
                </IconButton>
            </div>
            <div className="dialog-body">
                <p className="file-dialog-name">{fileName}</p>
                <div role="radiogroup" aria-label={text.pages}>
                    <label className="checkbox-row">
                        <input type="radio" name="scope" checked={scope === 'page'} onChange={() => setScope('page')} />
                        {text.currentPage}
                    </label>
                    <label className="checkbox-row">
                        <input type="radio" name="scope" checked={scope === 'all'} onChange={() => setScope('all')} />
                        {text.allPages}
                    </label>
                </div>
                <p className="hint">
                    {format === 'pdf'
                        ? text.pdfHint
                        : text.imageHint(fileName.slice(0, -extension.length), extension)}
                    {` ${text.emptyPages}`}
                </p>
            </div>
            <div className="button-row">
                <button className="button" onClick={onClose}>{messages.common.cancel}</button>
                <button className="button primary" onClick={confirm}>{text.export}</button>
            </div>
        </dialog>
    );
}
