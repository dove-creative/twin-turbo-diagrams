import { useEditorStore } from '../store/editorStore';
import { overwriteDocument, saveDocument } from '../store/fileActions';
import { reloadFromDisk } from '../store/fileSync';

/** Tells about a problem with keeping the editor and its file in step, and offers the ways out. */
export function FileNoticeBanner() {
    const notice = useEditorStore((state) => state.fileNotice);

    if (notice === null)
        return null;

    switch (notice.kind) {
        case 'conflict':
            return (
                <div className="file-notice" role="alert">
                    <p>
                        다른 프로그램이 파일을 바꿨습니다. 저장하지 않은 변경 사항이 있어 자동 저장을 멈췄습니다.
                    </p>
                    <div className="button-row">
                        <button type="button" className="button" onClick={() => reloadFromDisk(notice.content)}>
                            파일 내용 불러오기
                        </button>
                        <button type="button" className="button" onClick={() => void overwriteDocument()}>
                            내 변경으로 덮어쓰기
                        </button>
                    </div>
                </div>
            );

        case 'unreadable':
            return (
                <div className="file-notice" role="alert">
                    <p>바뀐 파일을 읽을 수 없어 마지막으로 읽은 내용을 보여 줍니다. 파일이 고쳐지면 다시 읽습니다.</p>
                    <p className="file-notice-detail">{notice.message}</p>
                </div>
            );

        case 'save-failed':
            return (
                <div className="file-notice" role="alert">
                    <p>자동으로 저장하지 못했습니다.</p>
                    <p className="file-notice-detail">{notice.message}</p>
                    <div className="button-row">
                        <button type="button" className="button" onClick={() => void saveDocument()}>
                            다시 저장
                        </button>
                    </div>
                </div>
            );
    }
}
