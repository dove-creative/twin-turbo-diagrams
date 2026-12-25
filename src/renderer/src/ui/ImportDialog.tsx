import { useMessages } from '../i18n/useMessages';
import { useEffect, useRef, useState } from 'react';
import type { DrawioChange } from '../model/drawio/cells';
import { importDrawio } from '../model/drawio/importDrawio';
import { readPageModel } from '../model/drawio/xml';
import { createPage, EMPTY_MEMO, isEmptyDiagram } from '../model/pages';
import type { Diagram } from '../model/types';
import {
    importPages,
    pastePage,
    useEditorStore,
    type ImportRequest,
    type ImportSource,
} from '../store/editorStore';
import { getErrorMessage, importDrawioDocument } from '../store/fileActions';
import { bringPagePictures } from '../store/pictureActions';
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

const CONVERSIONS: readonly Conversion[] = ['none', 'ttc'];

/** A page of the file as it would come into the editor, with what the import had to change. */
interface PagePreview {
    name: string;
    diagram: Diagram;
    changes: Map<DrawioChange, number>;
}

/**
 * Shows what a file brings before it comes in. Opening a draw.io file makes all its pages a new document. Importing
 * brings the chosen pages as new pages after the active one, where an empty active page takes the first of them. A
 * single chosen page can instead go onto the active page.
 */
export function ImportDialog({ request, onClose }: Props) {
    const messages = useMessages();
    const text = messages.importDialog;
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

                if (await importDrawioDocument({ ...EMPTY_MEMO, pages }, source.path))
                    onClose();
            } else {
                const pages = await bringPagePictures(chosenPreviews, source.path);

                if (pages === null)
                    return;

                if (willPaste)
                    pastePage(pages[0]);
                else
                    importPages(pages);

                onClose();
            }
        } catch (reason) {
            setError(getErrorMessage(reason));
        } finally {
            setBusy(false);
        }
    };

    const nodeCount = chosenPreviews?.reduce((sum, preview) => sum + preview.diagram.nodes.length, 0) ?? 0;
    const lineCount = chosenPreviews?.reduce((sum, preview) => sum + preview.diagram.lines.length, 0) ?? 0;
    const paper = chosenPreviews?.length === 1 ? chosenPreviews[0].diagram.paper : undefined;
    const changes = new Map<DrawioChange, number>();

    for (const preview of chosenPreviews ?? []) {
        for (const [change, count] of preview.changes)
            changes.set(change, (changes.get(change) ?? 0) + count);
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
                <h2 id="import-title">{mode === 'open' ? text.openTitle : text.importTitle}</h2>
                <IconButton label={messages.common.close} isDisabled={busy} onClick={onClose}>
                    <CloseIcon size={16} />
                </IconButton>
            </div>
            <div className="dialog-body">
                <p className="file-dialog-name">{source.path.split(/[\\/]/).pop()}</p>
                {mode === 'import' && (
                    <div role="group" aria-labelledby="import-pages-label">
                        <div className="select-row">
                            <span id="import-pages-label">{text.pages}</span>
                            {pageCount > 1 && (
                                <button
                                    type="button"
                                    className="button"
                                    disabled={busy}
                                    onClick={() => setChosen(chosen.length === pageCount
                                        ? []
                                        : Array.from({ length: pageCount }, (_, i) => i))}
                                >
                                    {chosen.length === pageCount ? text.deselectAll : text.selectAll}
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
                    <div role="radiogroup" aria-label={text.conversion}>
                        {CONVERSIONS.map((value) => (
                            <div key={value}>
                                <label className="checkbox-row">
                                    <input
                                        type="radio"
                                        name="conversion"
                                        checked={conversion === value}
                                        disabled={busy}
                                        onChange={() => setConversion(value)}
                                    />
                                    {text.conversions[value]}
                                </label>
                                <p className="hint">{text.conversionHints[value]}</p>
                            </div>
                        ))}
                    </div>
                )}
                <div className="import-summary" aria-live="polite">
                    {error && <div role="alert">{error}</div>}
                    {!error && !chosenPreviews && text.reading}
                    {chosenPreviews?.length === 0 && text.choosePages}
                    {chosenPreviews && chosenPreviews.length > 0 && (
                        <>
                            <strong>
                                {[
                                    ...(mode === 'open' || chosenPreviews.length > 1
                                        ? [text.pageCount(chosenPreviews.length)]
                                        : []),
                                    text.boxCount(nodeCount),
                                    text.lineCount(lineCount),
                                ].join(' · ')}
                            </strong>
                            {paper && <span> · {text.paper(paper.width, paper.height)}</span>}
                            {isDrawio && (changes.size === 0
                                ? <p className="hint">{text.noChanges}</p>
                                : (
                                    <ul className="help-list">
                                        {Array.from(changes, ([change, count]) => (
                                            <li key={change}>
                                                {text.changeCount(messages.drawioChanges[change], count)}
                                            </li>
                                        ))}
                                    </ul>
                                ))}
                        </>
                    )}
                </div>
                {mode === 'open' && (
                    <p className="hint">
                        {text.openHint}
                    </p>
                )}
                {mode === 'import' && isPageEmpty && (
                    <p className="hint">
                        {chosen.length > 1
                            ? text.emptyPageHintMany
                            : text.emptyPageHint}
                    </p>
                )}
                {mode === 'import' && !isPageEmpty && (
                    <div role="radiogroup" aria-label={text.destination}>
                        <label className="checkbox-row">
                            <input
                                type="radio"
                                name="placement"
                                checked={!willPaste}
                                disabled={busy}
                                onChange={() => setIsPaste(false)}
                            />
                            {text.asNewPages}
                        </label>
                        <label className="checkbox-row">
                            <input
                                type="radio"
                                name="placement"
                                checked={willPaste}
                                disabled={busy || !canPaste}
                                onChange={() => setIsPaste(true)}
                            />
                            {text.intoCurrentPage}
                        </label>
                        <p className="hint">
                            {canPaste
                                ? text.pasteHint
                                : text.pasteUnavailable}
                        </p>
                    </div>
                )}
            </div>
            <div className="button-row">
                <button className="button" disabled={busy} onClick={onClose}>{messages.common.cancel}</button>
                <button
                    className="button primary"
                    disabled={!chosenPreviews || chosenPreviews.length === 0 || busy}
                    onClick={() => void confirm()}
                >
                    {mode === 'open' ? text.open : text.import}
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
