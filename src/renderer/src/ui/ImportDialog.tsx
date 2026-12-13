import { useEffect, useRef, useState } from 'react';
import { importDrawio } from '../model/drawio/importDrawio';
import { readPageModel } from '../model/drawio/xml';
import { createPage, isEmptyDiagram } from '../model/pages';
import type { Diagram } from '../model/types';
import { importPage, useEditorStore, type ImportRequest, type ImportSource } from '../store/editorStore';
import { getErrorMessage, importDrawioDocument } from '../store/fileActions';
import { IconButton } from './IconButton';
import { CloseIcon } from './icons';

interface Props {
    request: ImportRequest;
    onClose: () => void;
}

interface DrawioOptions {
    mergeTouching: boolean;
    recoverTtc: boolean;
}

/**
 * How a draw.io page becomes boxes: shape by shape, or as TTC cards, whose touching boxes become cells of one box and
 * which hold the shapes drawn on their bodies.
 */
type Conversion = 'none' | 'ttc';

const CONVERSIONS: { value: Conversion; label: string; hint: string }[] = [
    {
        value: 'none',
        label: '도형을 그대로 가져오기',
        hint: 'draw.io의 도형을 하나씩 상자로 가져오고, 명시된 포함관계만 읽습니다.',
    },
    {
        value: 'ttc',
        label: 'TTC 포함관계 복원',
        hint: '변 하나를 통째로 맞댄 상자를 한 상자의 칸으로 합친 뒤, 이름 칸이 있는 카드의 본문에 완전히 들어간 '
            + '도형을 그 칸의 자식으로 묶습니다. 도형의 위치와 크기는 바꾸지 않습니다.',
    },
];

/** A page of the file as it would come into the editor, with what the import had to change. */
interface PagePreview {
    name: string;
    diagram: Diagram;
    changes: Map<string, number>;
}

/**
 * Shows what a file brings before it comes in. Opening a draw.io file makes all its pages a new document. Importing
 * brings one page: an empty active page takes it, and otherwise it becomes a new page or goes onto the active page.
 */
export function ImportDialog({ request, onClose }: Props) {
    const { mode, source } = request;
    const ref = useRef<HTMLDialogElement>(null);
    const [index, setIndex] = useState(0);
    const [conversion, setConversion] = useState<Conversion>('ttc');
    const [isPaste, setIsPaste] = useState(false);
    const [previews, setPreviews] = useState<PagePreview[] | null>(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const isPageEmpty = useEditorStore((state) => isEmptyDiagram(state.diagram));
    const pageNames = source.kind === 'drawio'
        ? source.pages.map((page) => page.name)
        : source.document.pages.map((page) => page.name);
    const isDrawio = source.kind === 'drawio';

    useEffect(() => {
        const dialog = ref.current!;
        dialog.showModal();
        return () => dialog.close();
    }, []);

    useEffect(() => {
        let current = true;
        const pageCount = source.kind === 'drawio' ? source.pages.length : source.document.pages.length;
        const indices = mode === 'open' ? Array.from({ length: pageCount }, (_, i) => i) : [index];
        setError('');
        setPreviews(null);

        const isTtc = conversion === 'ttc';
        const options = { mergeTouching: isTtc, recoverTtc: isTtc };

        void Promise.all(indices.map((i) => readPreview(source, i, options))).then((result) => {
            if (current)
                setPreviews(result);
        }).catch((reason: unknown) => {
            if (current)
                setError(getErrorMessage(reason));
        });

        return () => { current = false; };
    }, [mode, source, index, conversion]);

    const confirm = async () => {
        if (!previews || busy)
            return;

        setBusy(true);

        try {
            if (mode === 'open') {
                const pages = previews.map((preview) => createPage(preview.name, preview.diagram));

                if (await importDrawioDocument({ pages }, source.path))
                    onClose();
            } else {
                importPage(previews[0], isPaste);
                onClose();
            }
        } finally {
            setBusy(false);
        }
    };

    const nodeCount = previews?.reduce((sum, preview) => sum + preview.diagram.nodes.length, 0) ?? 0;
    const lineCount = previews?.reduce((sum, preview) => sum + preview.diagram.lines.length, 0) ?? 0;
    const paper = previews?.length === 1 ? previews[0].diagram.paper : undefined;
    const changes = new Map<string, number>();

    for (const preview of previews ?? []) {
        for (const [message, count] of preview.changes)
            changes.set(message, (changes.get(message) ?? 0) + count);
    }

    return (
        <dialog
            ref={ref}
            className="dialog file-dialog"
            aria-labelledby="import-title"
            onKeyDown={(event) => event.stopPropagation()}
            onCancel={(event) => {
                event.preventDefault();

                if (!busy)
                    onClose();
            }}
        >
            <div className="panel-header">
                <h2 id="import-title">{mode === 'open' ? 'draw.io 파일 열기' : '불러오기'}</h2>
                <IconButton label="닫기 (Esc)" isDisabled={busy} onClick={onClose}>
                    <CloseIcon size={16} />
                </IconButton>
            </div>
            <div className="dialog-body">
                <p className="file-dialog-name">{source.path.split(/[\\/]/).pop()}</p>
                {mode === 'import' && (
                    <label className="select-row">
                        페이지
                        <select
                            className="select"
                            value={index}
                            disabled={busy || pageNames.length < 2}
                            onChange={(event) => setIndex(Number(event.target.value))}
                        >
                            {pageNames.map((name, i) => <option key={i} value={i}>{i + 1}. {name}</option>)}
                        </select>
                    </label>
                )}
                {isDrawio && (
                    <div role="radiogroup" aria-label="도형 변환">
                        {CONVERSIONS.map(({ value, label, hint }) => (
                            <div key={value}>
                                <label className="checkbox-row">
                                    <input
                                        type="radio"
                                        name="conversion"
                                        checked={conversion === value}
                                        disabled={busy}
                                        onChange={() => setConversion(value)}
                                    />
                                    {label}
                                </label>
                                <p className="hint">{hint}</p>
                            </div>
                        ))}
                    </div>
                )}
                <div className="import-summary" aria-live="polite">
                    {error && <div role="alert">{error}</div>}
                    {!error && !previews && '페이지를 읽는 중입니다…'}
                    {previews && (
                        <>
                            <strong>
                                {mode === 'open' && `페이지 ${previews.length}개 · `}
                                상자 {nodeCount}개 · 선 {lineCount}개
                            </strong>
                            {paper && <span> · 원본 용지 {paper.width} × {paper.height}px</span>}
                            {isDrawio && (changes.size === 0
                                ? <p className="hint">대체하거나 생략할 항목이 없습니다.</p>
                                : (
                                    <ul className="help-list">
                                        {Array.from(changes, ([message, count]) => (
                                            <li key={message}>{message} ({count}건)</li>
                                        ))}
                                    </ul>
                                ))}
                        </>
                    )}
                </div>
                {mode === 'open' && (
                    <p className="hint">
                        모든 페이지를 새 문서로 열고 선의 경로를 다시 계산합니다. 저장할 때 .ttd 파일을 만듭니다.
                    </p>
                )}
                {mode === 'import' && isPageEmpty && <p className="hint">현재 페이지가 비어 있어 이 페이지에 불러옵니다.</p>}
                {mode === 'import' && !isPageEmpty && (
                    <div role="radiogroup" aria-label="불러올 곳">
                        <label className="checkbox-row">
                            <input
                                type="radio"
                                name="placement"
                                checked={!isPaste}
                                disabled={busy}
                                onChange={() => setIsPaste(false)}
                            />
                            새 페이지로 추가
                        </label>
                        <label className="checkbox-row">
                            <input
                                type="radio"
                                name="placement"
                                checked={isPaste}
                                disabled={busy}
                                onChange={() => setIsPaste(true)}
                            />
                            현재 페이지에 붙여넣기
                        </label>
                        <p className="hint">붙여넣은 도형은 화면 가운데에 놓이고 선택됩니다.</p>
                    </div>
                )}
            </div>
            <div className="button-row">
                <button className="button" disabled={busy} onClick={onClose}>취소</button>
                <button className="button primary" disabled={!previews || busy} onClick={() => void confirm()}>
                    {mode === 'open' ? '열기' : '불러오기'}
                </button>
            </div>
        </dialog>
    );
}

async function readPreview(source: ImportSource, index: number, options: DrawioOptions): Promise<PagePreview> {
    if (source.kind === 'ttd') {
        const { name, diagram } = source.document.pages[index];
        return { name, diagram, changes: new Map() };
    }

    const page = source.pages[index];
    const { diagram, changes } = importDrawio(await readPageModel(page), options);
    return { name: page.name, diagram, changes };
}
