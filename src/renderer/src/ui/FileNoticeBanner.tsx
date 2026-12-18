import { useMessages } from '../i18n/useMessages';
import { useEditorStore } from '../store/editorStore';
import { overwriteDocument, saveDocument } from '../store/fileActions';
import { reloadFromDisk } from '../store/fileSync';

/** Tells about a problem with keeping the editor and its file in step, and offers the ways out. */
export function FileNoticeBanner() {
    const messages = useMessages();
    const notice = useEditorStore((state) => state.fileNotice);

    if (notice === null)
        return null;

    switch (notice.kind) {
        case 'conflict':
            return (
                <div className="file-notice" role="alert">
                    <p>
                        {messages.fileNotice.conflict}
                    </p>
                    <div className="button-row">
                        <button type="button" className="button" onClick={() => reloadFromDisk(notice.content)}>
                            {messages.fileNotice.reload}
                        </button>
                        <button type="button" className="button" onClick={() => void overwriteDocument()}>
                            {messages.fileNotice.overwrite}
                        </button>
                    </div>
                </div>
            );

        case 'unreadable':
            return (
                <div className="file-notice" role="alert">
                    <p>{messages.fileNotice.unreadable}</p>
                    <p className="file-notice-detail">{notice.message}</p>
                </div>
            );

        case 'save-failed':
            return (
                <div className="file-notice" role="alert">
                    <p>{messages.fileNotice.saveFailed}</p>
                    <p className="file-notice-detail">{notice.message}</p>
                    <div className="button-row">
                        <button type="button" className="button" onClick={() => void saveDocument()}>
                            {messages.fileNotice.saveAgain}
                        </button>
                    </div>
                </div>
            );
    }
}
