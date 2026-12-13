import { useEffect, useRef, useState } from 'react';
import { importDrawio } from '../model/drawio/importDrawio';
import { readPageModel } from '../model/drawio/xml';
import { createPage, isEmptyDiagram } from '../model/pages';
import type { Diagram } from '../model/types';
import {
    importPages,
    pastePage,
    useEditorStore,
    type ImportRequest,
    type ImportSource,
} from '../store/editorStore';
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
 * brings the chosen pages as new pages after the active one, where an empty active page takes the first of them. A
 * single chosen page can instead go onto the active page.
 */
export function ImportDialog({ request, onClose }: Props) {
    const { mode, source } = request;
    const ref = useRef<HTMLDialogElement>(null);
    const pageCount = source.kind === 'drawio' ? source.pages.length : source.document.pages.length;
    // Indexes of the pages to import, in the file's order.
    const [chosen, setChosen] = useState<number[]>(() => Array.from({ length: pageCount }, (_, i) => i));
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

    // Every page is read once for each conversion, so that choosing pages needs no new reading.
    useEffect(() => {
        let current = true;
        const indices = Array.from({ length: pageCount }, (_, i) => i);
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
    }, [source, pageCount, conversion]);

    const chosenPreviews = mode === 'open' ? previews : previews?.filter((_, i) => chosen.includes(i)) ?? null;
    const canPaste = chosenPreviews?.length === 1;
    const willPaste = isPaste && canPaste && !isPageEmpty;
    const toggleChosen = (index: number): void => {
        setChosen(chosen.includes(index)
            ? chosen.filter((item) => item !== index)
            : [...chosen, index].sort((a, b) => a - b));
    };

    const confirm = async () => {
        if (!chosenPreviews || chosenPreviews.length === 0 || busy)
            return;

        setBusy(true);

        try {
            if (mode === 'open') {
                const pages = chosenPreviews.map((preview) => createPage(preview.name, preview.diagram));

                if (await importDrawioDocument({ pages }, source.path))
                    onClose();
            } else {
                if (willPaste)
                    pastePage(chosenPreviews[0]);
                else
                    importPages(chosenPreviews);

                onClose();
            }
        } finally {
            setBusy(false);
        }
    };

    const nodeCount = chosenPreviews?.reduce((sum, preview) => sum + preview.diagram.nodes.length, 0) ?? 0;
    const lineCount = chosenPreviews?.reduce((sum, preview) => sum + preview.diagram.lines.length, 0) ?? 0;
    const paper = chosenPreviews?.length === 1 ? chosenPreviews[0].diagram.paper : undefined;
    const changes = new Map<string, number>();

    for (const preview of chosenPreviews ?? []) {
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
                    <div role="group" aria-labelledby="import-pages-label">
                        <div className="select-row">
                            <span id="import-pages-label">페이지</span>
                            {pageCount > 1 && (
                                <button
                                    type="button"
                                    className="button"
                                    disabled={busy}
                                    onClick={() => setChosen(chosen.length === pageCount
                                        ? []
                                        : Array.from({ length: pageCount }, (_, i) => i))}
                                >
                                    {chosen.length === pageCount ? '모두 해제' : '모두 선택'}
                                </button>
                            )}
                        </div>
                        <div className="page-checklist">
                            {pageNames.map((name, i) => (
                                <label key={i} className="checkbox-row">
                                    <input
                                        type="checkbox"
                                        checked={chosen.includes(i)}
                                        disabled={busy || pageCount === 1}
                                        onChange={() => toggleChosen(i)}
                                    />
                                    {i + 1}. {name}
                                </label>
                            ))}
                        </div>
                    </div>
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
                    {!error && !chosenPreviews && '페이지를 읽는 중입니다…'}
                    {chosenPreviews?.length === 0 && '불러올 페이지를 고르세요.'}
                    {chosenPreviews && chosenPreviews.length > 0 && (
                        <>
                            <strong>
                                {(mode === 'open' || chosenPreviews.length > 1) && `페이지 ${chosenPreviews.length}개 · `}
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
                {mode === 'import' && isPageEmpty && (
                    <p className="hint">
                        {chosen.length > 1
                            ? '현재 페이지가 비어 있어 첫 페이지는 이 페이지에, 나머지는 그 뒤에 새 페이지로 불러옵니다.'
                            : '현재 페이지가 비어 있어 이 페이지에 불러옵니다.'}
                    </p>
                )}
                {mode === 'import' && !isPageEmpty && (
                    <div role="radiogroup" aria-label="불러올 곳">
                        <label className="checkbox-row">
                            <input
                                type="radio"
                                name="placement"
                                checked={!willPaste}
                                disabled={busy}
                                onChange={() => setIsPaste(false)}
                            />
                            새 페이지로 추가
                        </label>
                        <label className="checkbox-row">
                            <input
                                type="radio"
                                name="placement"
                                checked={willPaste}
                                disabled={busy || !canPaste}
                                onChange={() => setIsPaste(true)}
                            />
                            현재 페이지에 붙여넣기
                        </label>
                        <p className="hint">
                            {canPaste
                                ? '붙여넣은 도형은 화면 가운데에 놓이고 선택됩니다.'
                                : '붙여넣기는 페이지를 하나만 골랐을 때 할 수 있습니다.'}
                        </p>
                    </div>
                )}
            </div>
            <div className="button-row">
                <button className="button" disabled={busy} onClick={onClose}>취소</button>
                <button
                    className="button primary"
                    disabled={!chosenPreviews || chosenPreviews.length === 0 || busy}
                    onClick={() => void confirm()}
                >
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
