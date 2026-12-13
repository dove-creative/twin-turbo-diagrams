import { useEffect, useRef, useState } from 'react';
import { importDrawio, type DrawioImport } from '../model/drawio/importDrawio';
import { readPageModel } from '../model/drawio/xml';
import { getErrorMessage, importDrawioDocument, type DrawioSource } from '../store/fileActions';
import { IconButton } from './IconButton';
import { CloseIcon } from './icons';

interface Props {
    source: DrawioSource;
    onClose: () => void;
}

export function DrawioImportDialog({ source, onClose }: Props) {
    const ref = useRef<HTMLDialogElement>(null);
    const [index, setIndex] = useState(0);
    const [mergeTouching, setMergeTouching] = useState(true);
    const [recoverTtc, setRecoverTtc] = useState(false);
    const [result, setResult] = useState<DrawioImport | null>(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const page = result?.diagram.page;

    useEffect(() => {
        const dialog = ref.current!;
        dialog.showModal();
        return () => dialog.close();
    }, []);

    useEffect(() => {
        let current = true;
        setError('');

        void readPageModel(source.pages[index]).then((model) => {
            if (current)
                setResult(importDrawio(model, { mergeTouching, recoverTtc }));
        }).catch((reason: unknown) => {
            if (current)
                setError(getErrorMessage(reason));
        });

        return () => { current = false; };
    }, [source, index, mergeTouching, recoverTtc]);

    const confirm = async () => {
        if (!result || busy)
            return;

        setBusy(true);

        try {
            if (await importDrawioDocument(result.diagram, source.path))
                onClose();
        } finally {
            setBusy(false);
        }
    };

    return (
        <dialog
            ref={ref}
            className="dialog drawio-dialog"
            aria-labelledby="drawio-title"
            onKeyDown={(event) => event.stopPropagation()}
            onCancel={(event) => {
                event.preventDefault();

                if (!busy)
                    onClose();
            }}
        >
            <div className="panel-header">
                <h2 id="drawio-title">draw.io 파일 가져오기</h2>
                <IconButton label="닫기 (Esc)" isDisabled={busy} onClick={onClose}>
                    <CloseIcon size={16} />
                </IconButton>
            </div>
            <div className="dialog-body">
                <p className="drawio-name">{source.path.split(/[\\/]/).pop()}</p>
                <label className="select-row">
                    페이지
                    <select
                        className="select"
                        value={index}
                        disabled={busy || source.pages.length < 2}
                        onChange={(event) => {
                            setResult(null);
                            setIndex(Number(event.target.value));
                        }}
                    >
                        {source.pages.map((entry, i) => (
                            <option key={i} value={i}>{i + 1}. {entry.name}</option>
                        ))}
                    </select>
                </label>
                <label className="checkbox-row">
                    <input
                        type="checkbox"
                        checked={mergeTouching || recoverTtc}
                        disabled={busy || recoverTtc}
                        onChange={(event) => {
                            setResult(null);
                            setMergeTouching(event.target.checked);
                        }}
                    />
                    붙어 있는 상자를 한 상자의 칸으로 합치기
                </label>
                <p className="hint">변 하나를 통째로 맞댄 상자를 칸으로 합칩니다. 위아래로 붙인 카드는 이름 칸이 쌓인 한 상자가 됩니다.</p>
                <label className="checkbox-row">
                    <input
                        type="checkbox"
                        checked={recoverTtc}
                        disabled={busy}
                        onChange={(event) => {
                            setResult(null);
                            setRecoverTtc(event.target.checked);
                        }}
                    />
                    TTC 포함관계 복원
                </label>
                <p className="hint">제목 칸이 있는 상자의 본문에 그린 도형을 자식으로 묶고, 제목 칸을 30px로 맞춥니다.</p>
                <div className="drawio-summary" aria-live="polite">
                    {error && <div role="alert">{error}</div>}
                    {!error && !result && '페이지를 읽는 중입니다…'}
                    {result && (
                        <>
                            <strong>상자 {result.diagram.nodes.length}개 · 선 {result.diagram.lines.length}개</strong>
                            {page && <span> · 원본 용지 {page.width} × {page.height}px</span>}
                            {result.changes.size === 0
                                ? <p className="hint">대체하거나 생략할 항목이 없습니다.</p>
                                : (
                                    <ul className="help-list">
                                        {Array.from(result.changes, ([message, count]) => (
                                            <li key={message}>{message} ({count}건)</li>
                                        ))}
                                    </ul>
                                )}
                        </>
                    )}
                </div>
                <p className="hint">
                    선택한 페이지를 새 문서로 열고 선의 경로를 다시 계산합니다. 저장할 때 .ttd 파일을 만듭니다.
                </p>
            </div>
            <div className="button-row">
                <button className="button" disabled={busy} onClick={onClose}>취소</button>
                <button className="button primary" disabled={!result || busy} onClick={() => void confirm()}>
                    가져오기
                </button>
            </div>
        </dialog>
    );
}
