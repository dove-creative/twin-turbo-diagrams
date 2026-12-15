import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { getMarkerInset, MarkerShape } from '../canvas/lineMarkers';
import { joinClassNames } from '../dom';
import {
    DEFAULT_LINE_COLOR,
    FILL_SWATCHES,
    LINE_MARKER_LABELS,
    LINE_MARKERS,
    MARKER_SIZE_RANGE,
    MARKER_SIZES,
    NODE_TYPE_LABELS,
    TEXT_COLOR_SWATCHES,
    TRANSPARENT_FILL,
} from '../model/constants';
import { updateNode } from '../model/diagram';
import {
    getCellIndexesInRange,
    getColumnCount,
    getRowCount,
    hasGrid,
    type CellRange,
} from '../model/grid';
import {
    DEFAULT_TEXT_COLOR,
    FONT_SIZES,
    getNextFontSize,
    getTextRuns,
    LINE_SPACINGS,
    type TextStyleName,
} from '../model/richText';
import { describeNode } from '../model/selectionReference';
import type { DiagramLine, DiagramNode, LineMarker, LineStyle, TextAlign, VerticalAlign } from '../model/types';
import {
    addGridLine,
    beginGesture,
    copyLineStyle,
    endGesture,
    getCommonLineStyle,
    getSelectedBoxPair,
    getSelectedCells,
    getSeparableLines,
    getStyleValues,
    getTargetCells,
    hasLineStyle,
    hasMergedCells,
    isArrow,
    mergeSelectedBoxes,
    mergeSelectedCells,
    openNodeLink,
    pasteLineStyle,
    previewLineColor,
    previewNodeFill,
    previewTextColor,
    removeSelectedGridLines,
    removesEveryLine,
    separateSelectedCells,
    setFontSize,
    setDefaultLineStyle,
    setLineSpacing,
    setNodeFill,
    setPropertyPanelWidth,
    setStyle,
    setTextAlign,
    setTextColor,
    setVerticalAlign,
    splitSelectedCells,
    startLinkPick,
    stepFontSize,
    togglePropertyPanel,
    updateGesture,
    updateLineProperties,
    useEditorStore,
} from '../store/editorStore';
import { clampSize, PROPERTY_PANEL_WIDTH } from '../store/preferences';
import { IconButton } from './IconButton';
import { MemoField } from './MemoField';
import { ResizeHandle } from './ResizeHandle';
import {
    AlignBottomIcon,
    AlignCenterIcon,
    AlignLeftIcon,
    AlignMiddleIcon,
    AlignRightIcon,
    AlignTopIcon,
    ChevronRightIcon,
    CloseIcon,
    LinkIcon,
    MinusIcon,
    PlusIcon,
    TargetIcon,
} from './icons';

export function PropertyPanel() {
    const diagram = useEditorStore((state) => state.diagram);
    const selection = useEditorStore((state) => state.selection);
    const nodes = diagram.nodes.filter((node) => selection.nodeIds.includes(node.id));
    const lines = diagram.lines.filter((line) => selection.lineIds.includes(line.id));
    const width = useEditorStore((state) => state.propertyPanelWidth);
    const panelRef = useRef<HTMLElement>(null);

    let content;

    if (nodes.length === 1 && lines.length === 0) {
        const range = getSelectedCells(diagram, selection)?.range ?? null;
        content = <NodeProperties key={nodes[0].id} node={nodes[0]} nodes={diagram.nodes} range={range} />;
    }
    else if (lines.length > 0 && nodes.length === 0)
        content = <LineProperties lines={lines} nodes={diagram.nodes} />;
    else if (nodes.length > 0)
        content = <MultipleProperties nodes={nodes} lines={lines} />;
    else
        content = <EmptyProperties />;

    return (
        <aside ref={panelRef} className="side-panel property-panel" style={{ width }}>
            <ResizeHandle
                dimension="width"
                direction={-1}
                label="속성 패널 너비"
                className="panel-resize-handle"
                getSize={() => panelRef.current?.getBoundingClientRect().width ?? width}
                // The canvas keeps at least half of the space beside the panel.
                getMaxSize={() => Math.min(
                    PROPERTY_PANEL_WIDTH.max,
                    Math.max(PROPERTY_PANEL_WIDTH.min, (panelRef.current?.parentElement?.clientWidth ?? 0) / 2),
                )}
                minSize={PROPERTY_PANEL_WIDTH.min}
                onResize={setPropertyPanelWidth}
                onReset={() => setPropertyPanelWidth(PROPERTY_PANEL_WIDTH.default, true)}
            />
            <div className="panel-header">
                <h2>속성</h2>
                <IconButton label="속성 패널 닫기 (])" onClick={togglePropertyPanel}>
                    <CloseIcon size={16} />
                </IconButton>
            </div>
            <div className="panel-body">{content}</div>
        </aside>
    );
}

function EmptyProperties() {
    return (
        <div className="empty-state">
            <p>상자를 선택하면 메모와 링크를 편집할 수 있습니다.</p>
            <p>메모와 링크는 저장 파일에 함께 기록되어, 에이전트가 다이어그램을 해석할 때 참고합니다.</p>
        </div>
    );
}

interface NodePropertiesProps {
    node: DiagramNode;
    nodes: DiagramNode[];
    /** Selected block of cells, or `null` when the whole node is selected. */
    range: CellRange | null;
}

function NodeProperties({ node, nodes, range }: NodePropertiesProps) {
    const parent = node.parentId === null ? undefined : nodes.find((candidate) => candidate.id === node.parentId);
    // The bottom panel over the canvas shows the memo instead.
    const isBottomPanelOpen = useEditorStore((state) => state.isBottomPanelOpen);

    const editLive = (patch: Partial<DiagramNode>): void => {
        updateGesture(updateNode(useEditorStore.getState().diagram, node.id, patch));
    };

    return (
        <>
            <div className="node-identity">
                <span className="node-type">{NODE_TYPE_LABELS[node.type]}</span>
                <span className="node-id" title="저장 파일에서 이 상자를 가리키는 id">{node.id}</span>
            </div>
            <p className="hint">
                {parent === undefined ? '최상위에 있습니다.' : `‘${describeNode(parent)}’ 안에 있습니다.`}
            </p>

            {/* The summary stands above the detail. */}
            {!isBottomPanelOpen && (
                <>
                    <MemoField key={`${node.id}-summary`} node={node} part="summary" editLive={editLive} />
                    <MemoField key={`${node.id}-detail`} node={node} part="detail" editLive={editLive} />
                </>
            )}

            <LinkSection node={node} nodes={nodes} editLive={editLive} />

            {node.type === 'box' && <CellSection node={node} range={range} />}

            <section className="panel-section">
                <h3 className="panel-section-title">글자 스타일</h3>
                <TextStyleControls />
            </section>

            <section className="panel-section">
                <h3 className="panel-section-title">칸 스타일</h3>
                <CellStyleControls />
            </section>

            <section className="panel-section">
                <h3 className="panel-section-title">{range === null ? '배경' : '칸 배경'}</h3>
                <FillPicker nodes={[node]} range={range ?? undefined} />
            </section>
        </>
    );
}

/** Whether the link section is open. It starts folded and stays as the user leaves it while the app runs. */
let isLinkSectionOpen = false;

interface LinkSectionProps {
    node: DiagramNode;
    nodes: DiagramNode[];
    editLive: (patch: Partial<DiagramNode>) => void;
}

/** Link of a node, in a section that starts folded. A folded section still shows the link. */
function LinkSection({ node, nodes, editLive }: LinkSectionProps) {
    const [isOpen, setIsOpen] = useState(isLinkSectionOpen);
    const linkTargetId = node.link.startsWith('#') ? node.link.slice(1) : null;
    const linkTarget = linkTargetId === null ? undefined : nodes.find((candidate) => candidate.id === linkTargetId);

    return (
        <section className="panel-section">
            <button
                type="button"
                className={joinClassNames('section-toggle', isOpen && 'is-open')}
                aria-expanded={isOpen}
                aria-controls="node-link-section"
                onClick={() => {
                    isLinkSectionOpen = !isOpen;
                    setIsOpen(!isOpen);
                }}
            >
                <ChevronRightIcon size={12} />
                <span className="field-label">링크</span>
                {!isOpen && node.link !== '' && <span className="section-summary">{node.link}</span>}
            </button>
            {isOpen && (
                <div id="node-link-section">
                    <input
                        className="text-input"
                        aria-label="링크"
                        value={node.link}
                        placeholder="https://, 파일 경로, 또는 상자 선택"
                        spellCheck={false}
                        onFocus={beginGesture}
                        onBlur={endGesture}
                        onChange={(event) => editLive({ link: event.target.value })}
                    />
                    {linkTargetId !== null && (
                        <p className="hint">
                            {linkTarget === undefined
                                ? '연결된 상자를 찾을 수 없습니다.'
                                : `다이어그램 안의 ‘${describeNode(linkTarget)}’ 상자로 연결됩니다.`}
                        </p>
                    )}
                    <div className="button-row">
                        <button
                            type="button"
                            className="button"
                            disabled={node.link.trim() === ''}
                            onClick={() => void openNodeLink(node.id)}
                        >
                            <LinkIcon size={14} />
                            열기
                        </button>
                        <button type="button" className="button" onClick={() => startLinkPick(node.id)}>
                            <TargetIcon size={14} />
                            상자 선택
                        </button>
                    </div>
                    <p className="hint">
                        파일 경로는 다이어그램 파일이 있는 폴더를 기준으로 한 상대 경로도 쓸 수 있습니다.
                    </p>
                </div>
            )}
        </section>
    );
}

/** Grid of a box: its size, the selected cells and the changes that apply to them. */
function CellSection({ node, range }: { node: DiagramNode; range: CellRange | null }) {
    const rowCount = getRowCount(node);
    const columnCount = getColumnCount(node);
    const selectedCount = range === null ? 0 : getCellIndexesInRange(node, range).length;

    return (
        <section className="panel-section">
            <h3 className="panel-section-title">칸</h3>
            <p className="hint">
                {rowCount}행 {columnCount}열
                {range === null ? '' : ` 중 ${selectedCount}칸을 선택했습니다.`}
            </p>
            <div className="button-row">
                <button type="button" className="button" onClick={() => addGridLine(node.id, 'column', columnCount)}>
                    열 추가
                </button>
                <button type="button" className="button" onClick={() => addGridLine(node.id, 'row', rowCount)}>
                    행 추가
                </button>
            </div>
            {range !== null && (
                <>
                    <div className="button-row">
                        <button
                            type="button"
                            className="button"
                            disabled={selectedCount < 2}
                            onClick={mergeSelectedCells}
                        >
                            칸 합치기
                        </button>
                        <button
                            type="button"
                            className="button"
                            disabled={!hasMergedCells(node, range)}
                            onClick={splitSelectedCells}
                        >
                            칸 나누기
                        </button>
                    </div>
                    <div className="button-row">
                        <button
                            type="button"
                            className="button"
                            disabled={removesEveryLine(node, range, 'column')}
                            onClick={() => removeSelectedGridLines('column')}
                        >
                            열 삭제
                        </button>
                        <button
                            type="button"
                            className="button"
                            disabled={removesEveryLine(node, range, 'row')}
                            onClick={() => removeSelectedGridLines('row')}
                        >
                            행 삭제
                        </button>
                    </div>
                    <div className="button-row">
                        <button
                            type="button"
                            className="button"
                            disabled={getSeparableLines(node, range) === null}
                            onClick={separateSelectedCells}
                        >
                            칸 분리하기
                        </button>
                    </div>
                </>
            )}
            {hasGrid(node) && (
                <p className="hint">
                    선택한 상자의 칸을 클릭하면 칸을 선택하고, Shift+클릭으로 여러 칸을 선택합니다. 칸 사이의 선을 끌어
                    크기를 바꿉니다. 행이나 열 전체를 고르고 ‘칸 분리하기’를 누르면 그 칸을 같은 자리의 새 상자로
                    떼어 냅니다.
                </p>
            )}
        </section>
    );
}

/**
 * Makes the style of the selected lines the style of new arrows, as draw.io's 'Set as Default Style' does. Only lines
 * that share one style with an end marker can give it.
 */
function DefaultLineStyleButton({ lines }: { lines: DiagramLine[] }) {
    const lineStyle = useEditorStore((state) => state.lineStyle);
    const style = getCommonLineStyle(lines);
    const isDefault = style !== null && hasLineStyle(style, lineStyle);
    let hint = '새로 그리는 화살표가 이 끝 모양, 크기, 점선과 색을 따릅니다. 선 도구로 그리는 선은 크기만 따릅니다.';

    if (style === null)
        hint = '스타일이 같은 선을 고르면 기본 스타일로 정할 수 있습니다.';
    else if (!isArrow(style))
        hint = '끝 모양이 있는 선만 기본 스타일로 정할 수 있습니다.';
    else if (isDefault)
        hint = '지금 기본 스타일입니다. 새로 그리는 화살표가 이 스타일을 따릅니다.';

    return (
        <>
            <div className="button-row">
                <button
                    type="button"
                    className="button"
                    disabled={style === null || !isArrow(style) || isDefault}
                    onClick={() => style !== null && setDefaultLineStyle(style)}
                >
                    기본 스타일로 설정
                </button>
            </div>
            <p className="hint">{hint}</p>
        </>
    );
}

/** Describes a line style in a few words, such as the copied style under the copy and paste buttons. */
function describeLineStyle(style: LineStyle): string {
    const { startMarker, endMarker, markerSize, dashed, color } = style;
    return [
        `시작 ${LINE_MARKER_LABELS[startMarker]}`,
        `끝 ${LINE_MARKER_LABELS[endMarker]}`,
        `${markerSize}%`,
        dashed ? '점선' : '실선',
        TEXT_COLOR_SWATCHES.find((swatch) => swatch.color === color)?.label ?? color,
    ].join(' · ');
}

/**
 * Copies the style of the lines and pastes a copied style onto them, as format painting does. The lines are the ones
 * that `copyLineStyle` and `pasteLineStyle` take from the selection.
 */
function LineStyleClipboard({ lines }: { lines: DiagramLine[] }) {
    const copiedLineStyle = useEditorStore((state) => state.copiedLineStyle);
    const style = getCommonLineStyle(lines);

    return (
        <>
            <div className="button-row">
                <button
                    type="button"
                    className="button"
                    title="스타일 복사 (Ctrl+Shift+C)"
                    disabled={style === null}
                    onClick={copyLineStyle}
                >
                    스타일 복사
                </button>
                <button
                    type="button"
                    className="button"
                    title="스타일 붙여넣기 (Ctrl+Shift+V)"
                    disabled={copiedLineStyle === null}
                    onClick={pasteLineStyle}
                >
                    스타일 붙여넣기
                </button>
            </div>
            <p className="hint">
                {copiedLineStyle === null
                    ? '끝 모양, 크기, 점선과 색을 복사해 다른 선에 붙여 넣습니다.'
                    : `복사한 스타일: ${describeLineStyle(copiedLineStyle)}`}
            </p>
        </>
    );
}

/** End markers, marker size and dash of lines, which apply to every line given. */
function LineStyleSections({ lines }: { lines: DiagramLine[] }) {
    const lineIds = lines.map((line) => line.id);

    return (
        <>
            <section className="panel-section">
                <h3 className="panel-section-title">시작 모양</h3>
                <MarkerPicker
                    which="start"
                    value={getCommonValue(lines.map((line) => line.startMarker))}
                    onChange={(marker) => updateLineProperties(lineIds, { startMarker: marker })}
                />
            </section>
            <section className="panel-section">
                <h3 className="panel-section-title">끝 모양</h3>
                <MarkerPicker
                    which="end"
                    value={getCommonValue(lines.map((line) => line.endMarker))}
                    onChange={(marker) => updateLineProperties(lineIds, { endMarker: marker })}
                />
            </section>
            <section className="panel-section">
                <h3 className="panel-section-title">스타일</h3>
                <div className="field-label">선 색</div>
                <LineColorPicker lines={lines} />
                <MarkerSizeField
                    value={getCommonValue(lines.map((line) => line.markerSize))}
                    onChange={(size) => updateLineProperties(lineIds, { markerSize: size })}
                />
                <label className="checkbox-row">
                    <input
                        type="checkbox"
                        checked={lines.every((line) => line.dashed)}
                        onChange={(event) => updateLineProperties(lineIds, { dashed: event.target.checked })}
                    />
                    점선
                </label>
                <LineStyleClipboard lines={lines} />
                <DefaultLineStyleButton lines={lines} />
            </section>
        </>
    );
}

function LineProperties({ lines, nodes }: { lines: DiagramLine[]; nodes: DiagramNode[] }) {
    const lineIds = lines.map((line) => line.id);
    const describeEnd = (nodeId: string | null): string => {
        const node = nodeId === null ? undefined : nodes.find((candidate) => candidate.id === nodeId);
        return node === undefined ? '연결 안 됨' : describeNode(node);
    };

    return (
        <>
            <div className="node-identity">
                <span className="node-type">{lines.length === 1 ? '선' : `선 ${lines.length}개`}</span>
                {lines.length === 1 && <span className="node-id">{lines[0].id}</span>}
            </div>
            {lines.length === 1 && (
                <p className="hint">
                    시작: {describeEnd(lines[0].start.nodeId)}
                    <br />
                    끝: {describeEnd(lines[0].end.nodeId)}
                </p>
            )}
            <LineStyleSections lines={lines} />
            <section className="panel-section">
                <h3 className="panel-section-title">경로</h3>
                <p className="hint">선을 선택하고 선분 가운데의 점을 끌면 경로를 격자 단위로 옮깁니다.</p>
                <div className="button-row">
                    <button
                        type="button"
                        className="button"
                        disabled={!lines.some((line) => line.manualRoute)}
                        onClick={() => updateLineProperties(lineIds, { manualRoute: undefined })}
                    >
                        자동 경로로 되돌리기
                    </button>
                </div>
            </section>
        </>
    );
}

/**
 * Properties of nodes selected with other shapes, as when everything is selected. The line styles apply only to the
 * selected arrows, so that the plain lines keep their look.
 */
function MultipleProperties({ nodes, lines }: { nodes: DiagramNode[]; lines: DiagramLine[] }) {
    const arrows = lines.filter(isArrow);

    return (
        <>
            <div className="node-identity">
                <span className="node-type">{nodes.length + lines.length}개 선택됨</span>
            </div>
            {nodes.length === 2 && lines.length === 0 && <BoxMergeSection />}
            <section className="panel-section">
                <h3 className="panel-section-title">글자 스타일</h3>
                <TextStyleControls />
            </section>
            <section className="panel-section">
                <h3 className="panel-section-title">{lines.length > 0 ? '칸과 선 스타일' : '칸 스타일'}</h3>
                <CellStyleControls />
            </section>
            <section className="panel-section">
                <h3 className="panel-section-title">배경</h3>
                <FillPicker nodes={nodes} />
            </section>
            {arrows.length > 0 && (
                <>
                    <div className="node-identity arrow-identity">
                        <span className="node-type">화살표 {arrows.length}개</span>
                    </div>
                    <p className="hint">아래 설정은 선택한 화살표에만 적용합니다. 상자와 끝 모양이 없는 선은 그대로입니다.</p>
                    <LineStyleSections lines={arrows} />
                </>
            )}
        </>
    );
}

/** Merges two selected boxes that share a whole side into one box. */
function BoxMergeSection() {
    const canMerge = useEditorStore((state) => getSelectedBoxPair(state.diagram, state.selection) !== null);

    return (
        <section className="panel-section">
            <h3 className="panel-section-title">상자</h3>
            <div className="button-row">
                <button type="button" className="button" disabled={!canMerge} onClick={mergeSelectedBoxes}>
                    상자 합치기
                </button>
            </div>
            <p className="hint">
                {canMerge
                    ? '두 상자를 칸이 나뉜 한 상자로 합칩니다. 메모가 한쪽에만 있으면 그 메모를, 둘 다 있으면 먼저 고른 '
                        + '상자의 메모를 남깁니다. 두 상자를 함께 골랐으면 남길 메모를 묻습니다.'
                    : '같은 칸 안에서 너비나 높이가 같은 변이 맞닿은 두 상자만 합칠 수 있습니다.'}
            </p>
        </section>
    );
}

const TEXT_STYLE_TOGGLES: { style: TextStyleName; label: string; title: string }[] = [
    { style: 'bold', label: '굵게', title: '굵게 (Ctrl+B)' },
    { style: 'italic', label: '기울임', title: '기울임 (Ctrl+I)' },
    { style: 'underline', label: '밑줄', title: '밑줄 (Ctrl+U)' },
];

const ALIGN_OPTIONS: { align: TextAlign; label: string; icon: ReactNode }[] = [
    { align: 'left', label: '왼쪽 정렬', icon: <AlignLeftIcon size={16} /> },
    { align: 'center', label: '가운데 정렬', icon: <AlignCenterIcon size={16} /> },
    { align: 'right', label: '오른쪽 정렬', icon: <AlignRightIcon size={16} /> },
];

const VERTICAL_ALIGN_OPTIONS: { align: VerticalAlign; label: string; icon: ReactNode }[] = [
    { align: 'top', label: '위쪽 정렬', icon: <AlignTopIcon size={16} /> },
    { align: 'middle', label: '중간 정렬', icon: <AlignMiddleIcon size={16} /> },
    { align: 'bottom', label: '아래쪽 정렬', icon: <AlignBottomIcon size={16} /> },
];

/** Keeps the focus in the open text editor, so that a style applies to its selected text. */
function keepEditorFocus(event: MouseEvent): void {
    event.preventDefault();
}

/** Listed values with a value that the list lacks, such as a size read from draw.io, in order. */
function withValue(values: readonly number[], value: number | null): readonly number[] {
    return value === null || values.includes(value) ? values : [...values, value].sort((a, b) => a - b);
}

/**
 * Text style buttons for the selection: the styles, alignment, size, line spacing and color of the selected cells, or
 * of every cell of the selected nodes. While the text editor is open, the styles and colors apply to its selected
 * text.
 */
function TextStyleControls() {
    const diagram = useEditorStore((state) => state.diagram);
    const selection = useEditorStore((state) => state.selection);
    const editorStyle = useEditorStore((state) => state.textEditorStyle);
    const cells = getTargetCells(diagram, selection);
    const align = getCommonValue(cells.map((cell) => cell.align));
    const verticalAlign = getCommonValue(cells.map((cell) => cell.verticalAlign));
    const sizes = cells.map((cell) => cell.fontSize);
    const fontSize = getCommonValue(sizes);
    const canShrink = sizes.some((size) => getNextFontSize(size, -1) < size);
    const canGrow = sizes.some((size) => getNextFontSize(size, 1) > size);
    const lineSpacing = getCommonValue(cells.map((cell) => cell.lineSpacing));
    const color = editorStyle?.color
        ?? getCommonValue(cells.flatMap((cell) => getTextRuns(cell).map((run) => run.color)));

    return (
        <>
            <div className="toggle-row">
                {TEXT_STYLE_TOGGLES.map(({ style, label, title }) => {
                    const values = getStyleValues(diagram, selection, style);
                    const isActive = editorStyle === null
                        ? values.length > 0 && values.every(Boolean)
                        : editorStyle[style];
                    return (
                        <button
                            key={style}
                            type="button"
                            className={joinClassNames('button', isActive && 'is-active', `style-${style}`)}
                            title={title}
                            aria-pressed={isActive}
                            onMouseDown={keepEditorFocus}
                            onClick={() => setStyle(style, !isActive)}
                        >
                            {label}
                        </button>
                    );
                })}
            </div>
            <div className="toggle-row align-row" role="group" aria-label="정렬">
                {ALIGN_OPTIONS.map((option) => (
                    <button
                        key={option.align}
                        type="button"
                        className={joinClassNames('button', 'icon-only', align === option.align && 'is-active')}
                        title={option.label}
                        aria-label={option.label}
                        aria-pressed={align === option.align}
                        onMouseDown={keepEditorFocus}
                        onClick={() => setTextAlign(option.align)}
                    >
                        {option.icon}
                    </button>
                ))}
                {VERTICAL_ALIGN_OPTIONS.map((option, index) => (
                    <button
                        key={option.align}
                        type="button"
                        className={joinClassNames('button', 'icon-only', index === 0 && 'group-start',
                            verticalAlign === option.align && 'is-active')}
                        title={option.label}
                        aria-label={option.label}
                        aria-pressed={verticalAlign === option.align}
                        onMouseDown={keepEditorFocus}
                        onClick={() => setVerticalAlign(option.align)}
                    >
                        {option.icon}
                    </button>
                ))}
            </div>
            <div className="select-row spacing-row">
                <span>글자 크기</span>
                <div className="font-size-control">
                    <button
                        type="button"
                        className="button icon-only"
                        title="글자 작게 (Ctrl+Shift+<)"
                        aria-label="글자 작게"
                        disabled={!canShrink}
                        onClick={() => stepFontSize(-1)}
                    >
                        <MinusIcon size={14} />
                    </button>
                    <select
                        className="select"
                        aria-label="글자 크기"
                        value={fontSize ?? ''}
                        onChange={(event) => setFontSize(Number(event.target.value))}
                    >
                        {fontSize === null && <option value="" disabled>여러 값</option>}
                        {withValue(FONT_SIZES, fontSize).map((size) => (
                            <option key={size} value={size}>{size}px</option>
                        ))}
                    </select>
                    <button
                        type="button"
                        className="button icon-only"
                        title="글자 크게 (Ctrl+Shift+>)"
                        aria-label="글자 크게"
                        disabled={!canGrow}
                        onClick={() => stepFontSize(1)}
                    >
                        <PlusIcon size={14} />
                    </button>
                </div>
            </div>
            <label className="select-row spacing-row">
                행간
                <select
                    className="select"
                    value={lineSpacing ?? ''}
                    onChange={(event) => setLineSpacing(Number(event.target.value))}
                >
                    {lineSpacing === null && <option value="" disabled>여러 값</option>}
                    {withValue(LINE_SPACINGS, lineSpacing).map((spacing) => (
                        <option key={spacing} value={spacing}>{(spacing / 100).toFixed(1)}배</option>
                    ))}
                </select>
            </label>
            <div className="field-label">글자 색</div>
            <TextColorPicker color={color} />
        </>
    );
}

/** Text color swatches and a custom color. The custom picker keeps the text editor open while it chooses. */
function TextColorPicker({ color }: { color: string | null }) {
    const isCustom = color !== null && !TEXT_COLOR_SWATCHES.some((swatch) => swatch.color === color);
    const colorInputRef = useRef<HTMLInputElement>(null);

    // The picker reports each color while it is open; its native change event marks the final choice.
    useEffect(() => {
        const input = colorInputRef.current!;
        input.addEventListener('change', endGesture);
        return () => input.removeEventListener('change', endGesture);
    }, []);

    return (
        <div className="fill-picker">
            {TEXT_COLOR_SWATCHES.map((swatch) => (
                <button
                    key={swatch.color}
                    type="button"
                    className={joinClassNames('fill-swatch', 'text-color-swatch',
                        color === swatch.color && 'is-active')}
                    style={{ color: swatch.color }}
                    title={swatch.label}
                    aria-label={`글자 색 ${swatch.label}`}
                    aria-pressed={color === swatch.color}
                    onMouseDown={keepEditorFocus}
                    onClick={() => setTextColor(swatch.color)}
                >
                    가
                </button>
            ))}
            <label
                className={joinClassNames('fill-swatch', 'is-custom', isCustom && 'is-active')}
                style={isCustom ? { background: color } : undefined}
                title="다른 색"
            >
                <input
                    ref={colorInputRef}
                    type="color"
                    aria-label="다른 글자 색"
                    data-keeps-text-editor=""
                    value={color ?? DEFAULT_TEXT_COLOR}
                    onChange={(event) => previewTextColor(event.target.value)}
                    onBlur={endGesture}
                />
            </label>
        </div>
    );
}

/** Line color swatches, the same colors as the text colors, and a custom color. */
function LineColorPicker({ lines }: { lines: DiagramLine[] }) {
    const lineIds = lines.map((line) => line.id);
    const color = getCommonValue(lines.map((line) => line.color));
    const isCustom = color !== null && !TEXT_COLOR_SWATCHES.some((swatch) => swatch.color === color);
    const colorInputRef = useRef<HTMLInputElement>(null);

    // The picker reports each color while it is open; its native change event marks the final choice.
    useEffect(() => {
        const input = colorInputRef.current!;
        input.addEventListener('change', endGesture);
        return () => input.removeEventListener('change', endGesture);
    }, []);

    return (
        <div className="fill-picker line-color-picker">
            {TEXT_COLOR_SWATCHES.map((swatch) => (
                <button
                    key={swatch.color}
                    type="button"
                    className={joinClassNames('fill-swatch', 'line-color-swatch',
                        color === swatch.color && 'is-active')}
                    style={{ color: swatch.color }}
                    title={swatch.label}
                    aria-label={`선 색 ${swatch.label}`}
                    aria-pressed={color === swatch.color}
                    onClick={() => updateLineProperties(lineIds, { color: swatch.color })}
                />
            ))}
            <label
                className={joinClassNames('fill-swatch', 'is-custom', isCustom && 'is-active')}
                style={isCustom ? { background: color } : undefined}
                title="다른 색"
            >
                <input
                    ref={colorInputRef}
                    type="color"
                    aria-label="다른 선 색"
                    value={color ?? DEFAULT_LINE_COLOR}
                    onChange={(event) => previewLineColor(lineIds, event.target.value)}
                    onBlur={endGesture}
                />
            </label>
        </div>
    );
}

/** Outline button for the selection: the border of the selected cells or nodes, and the selected lines. */
function CellStyleControls() {
    const diagram = useEditorStore((state) => state.diagram);
    const selection = useEditorStore((state) => state.selection);
    const values = getStyleValues(diagram, selection, 'dashed');
    const isActive = values.length > 0 && values.every(Boolean);

    return (
        <div className="toggle-row">
            <button
                type="button"
                className={joinClassNames('button', isActive && 'is-active', 'style-dashed')}
                title="점선 테두리"
                aria-pressed={isActive}
                onClick={() => setStyle('dashed', !isActive)}
            >
                점선 테두리
            </button>
        </div>
    );
}

/** Backgrounds of the cells of a block, or of every cell, in each of the nodes. */
function getFillValues(nodes: DiagramNode[], range: CellRange | undefined): string[] {
    return nodes.flatMap((node) => {
        const indexes = range === undefined ? [...node.cells.keys()] : getCellIndexesInRange(node, range);
        return indexes.map((index) => node.cells[index].fill);
    });
}

/** Preset background colors, a transparent choice, and a custom color picker for a block of cells or every cell. */
function FillPicker({ nodes, range }: { nodes: DiagramNode[]; range?: CellRange }) {
    const nodeIds = nodes.map((node) => node.id);
    const fill = getCommonValue(getFillValues(nodes, range));
    const isCustom = fill !== null && fill !== TRANSPARENT_FILL && !FILL_SWATCHES.some(({ color }) => color === fill);
    const colorInputRef = useRef<HTMLInputElement>(null);

    // The picker reports each color while it is open; its native change event marks the final choice.
    useEffect(() => {
        const input = colorInputRef.current!;
        input.addEventListener('change', endGesture);
        return () => input.removeEventListener('change', endGesture);
    }, []);

    return (
        <div className="fill-picker">
            {FILL_SWATCHES.map(({ color, label }) => (
                <button
                    key={color}
                    type="button"
                    className={joinClassNames('fill-swatch', fill === color && 'is-active')}
                    style={{ background: color }}
                    title={label}
                    aria-label={label}
                    aria-pressed={fill === color}
                    onClick={() => setNodeFill(nodeIds, color, range)}
                />
            ))}
            <button
                type="button"
                className={joinClassNames('fill-swatch', 'is-transparent', fill === TRANSPARENT_FILL && 'is-active')}
                title="투명"
                aria-label="투명"
                aria-pressed={fill === TRANSPARENT_FILL}
                onClick={() => setNodeFill(nodeIds, TRANSPARENT_FILL, range)}
            />
            <label
                className={joinClassNames('fill-swatch', 'is-custom', isCustom && 'is-active')}
                style={isCustom ? { background: fill } : undefined}
                title="다른 색"
            >
                <input
                    ref={colorInputRef}
                    type="color"
                    aria-label="다른 색"
                    value={fill !== null && fill !== TRANSPARENT_FILL ? fill : '#ffffff'}
                    onChange={(event) => previewNodeFill(nodeIds, event.target.value, range)}
                    onBlur={endGesture}
                />
            </label>
        </div>
    );
}

/** Height of one listed marker size, which decides the side that the list opens on. */
const MARKER_SIZE_OPTION_HEIGHT = 26;

/** Reads a typed marker size as whole percent within the range, or `null` for text that is no number. */
function readMarkerSize(text: string): number | null {
    const match = /^\s*(\d+(?:\.\d*)?)\s*%?\s*$/.exec(text);
    return match === null ? null : clampSize(Number(match[1]), MARKER_SIZE_RANGE);
}

/** Typed text that waits to become a marker size, and the lines it goes to. */
interface MarkerSizeDraft {
    text: string;
    value: number | null;
    onChange: (size: number) => void;
}

interface MarkerSizeFieldProps {
    /** Size that the lines share, or `null` when they differ. */
    value: number | null;
    onChange: (size: number) => void;
}

/**
 * Marker size that the user types in whole percent or picks from the listed sizes. Clicking the number selects it to
 * type over, and Enter or leaving the field applies it. A size beyond the range takes the nearest end of the range,
 * and text that is no number keeps the size.
 */
function MarkerSizeField({ value, onChange }: MarkerSizeFieldProps) {
    const inputId = useId();
    const [text, setText] = useState<string | null>(null);
    const [listSide, setListSide] = useState<'below' | 'above' | null>(null);
    const rootRef = useRef<HTMLDivElement>(null);
    // The typed size goes to the lines that were selected at the first key, even if the selection changes first.
    const draftRef = useRef<MarkerSizeDraft | null>(null);
    const selectsOnMouseUpRef = useRef(false);
    const sizes = withValue(MARKER_SIZES, value);
    const shownText = text ?? (value === null ? '' : String(value));

    const finishTyping = (isApplied: boolean): void => {
        const draft = draftRef.current;
        draftRef.current = null;
        setText(null);

        if (draft === null || !isApplied)
            return;

        const size = readMarkerSize(draft.text);

        if (size !== null && size !== draft.value)
            draft.onChange(size);
    };

    // A field that goes away while the user types, as when a box is selected, still applies the typed size.
    useEffect(() => () => finishTyping(true), []);

    useEffect(() => {
        if (listSide === null)
            return;

        const handlePointerDown = (event: PointerEvent): void => {
            if (!rootRef.current?.contains(event.target as Node))
                setListSide(null);
        };

        const handleEscape = (event: KeyboardEvent): void => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                setListSide(null);
            }
        };

        window.addEventListener('pointerdown', handlePointerDown);
        window.addEventListener('keydown', handleEscape, true);
        return () => {
            window.removeEventListener('pointerdown', handlePointerDown);
            window.removeEventListener('keydown', handleEscape, true);
        };
    }, [listSide]);

    const toggleList = (): void => {
        if (listSide !== null) {
            setListSide(null);
            return;
        }

        // The list opens below the field unless the scrolling panel has more room above it.
        const root = rootRef.current!;
        const bounds = (root.closest('.panel-body') ?? document.body).getBoundingClientRect();
        const { top, bottom } = root.getBoundingClientRect();
        const listHeight = sizes.length * MARKER_SIZE_OPTION_HEIGHT + 10;
        const roomBelow = bounds.bottom - bottom;
        setListSide(roomBelow >= listHeight || roomBelow >= top - bounds.top ? 'below' : 'above');
    };

    return (
        <div className="select-row">
            <label htmlFor={inputId}>양 끝 모양 크기</label>
            <div ref={rootRef} className="number-combo">
                <input
                    id={inputId}
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    spellCheck={false}
                    value={shownText}
                    placeholder="여러 값"
                    title={`${MARKER_SIZE_RANGE.min}에서 ${MARKER_SIZE_RANGE.max} 사이의 정수를 입력합니다.`}
                    onMouseDown={(event) => {
                        selectsOnMouseUpRef.current = document.activeElement !== event.currentTarget;
                    }}
                    onMouseUp={(event) => {
                        // Keeps the text that the focus selected, so that typing replaces the size.
                        if (selectsOnMouseUpRef.current)
                            event.preventDefault();

                        selectsOnMouseUpRef.current = false;
                    }}
                    onFocus={(event) => event.currentTarget.select()}
                    onChange={(event) => {
                        const typedText = event.target.value;

                        if (draftRef.current === null)
                            draftRef.current = { text: typedText, value, onChange };
                        else
                            draftRef.current.text = typedText;

                        setText(typedText);
                    }}
                    onKeyDown={(event) => {
                        if (event.key !== 'Enter' && event.key !== 'Escape')
                            return;

                        event.preventDefault();
                        finishTyping(event.key === 'Enter');
                        event.currentTarget.blur();
                    }}
                    onBlur={() => finishTyping(true)}
                />
                {shownText !== '' && <span className="number-combo-unit">%</span>}
                <button
                    type="button"
                    className="number-combo-toggle"
                    aria-label="양 끝 모양 크기 목록"
                    aria-haspopup="listbox"
                    aria-expanded={listSide !== null}
                    onClick={toggleList}
                >
                    <ChevronRightIcon size={12} />
                </button>
                {listSide !== null && (
                    <div
                        className={joinClassNames('number-combo-list', listSide === 'above' && 'is-above')}
                        role="listbox"
                        aria-label="양 끝 모양 크기"
                    >
                        {sizes.map((size) => (
                            <button
                                key={size}
                                type="button"
                                role="option"
                                className={joinClassNames('number-combo-option', size === value && 'is-active')}
                                aria-selected={size === value}
                                onClick={() => {
                                    setListSide(null);

                                    if (size !== value)
                                        onChange(size);
                                }}
                            >
                                {size}%
                            </button>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

interface MarkerPickerProps {
    which: 'start' | 'end';
    value: LineMarker | null;
    onChange: (marker: LineMarker) => void;
}

/** Marker choices drawn on a short line, pointing the way the line leaves through that end. */
const MARKER_PREVIEW_SIZE = 50;

function MarkerPicker({ which, value, onChange }: MarkerPickerProps) {
    const isStart = which === 'start';
    const tip = { x: isStart ? 4 : 32, y: 11 };
    const tail = isStart ? 32 : 4;

    return (
        <div className="marker-picker" role="radiogroup">
            {LINE_MARKERS.map((marker) => (
                <button
                    key={marker}
                    type="button"
                    role="radio"
                    className={joinClassNames('marker-option', value === marker && 'is-active')}
                    title={LINE_MARKER_LABELS[marker]}
                    aria-label={LINE_MARKER_LABELS[marker]}
                    aria-checked={value === marker}
                    onClick={() => onChange(marker)}
                >
                    <svg width="36" height="22" viewBox="0 0 36 22" aria-hidden="true">
                        {/* Stop the line at the back of a closed shape, as the canvas does. */}
                        <line
                            x1={tail}
                            y1="11"
                            x2={tip.x + Math.sign(tail - tip.x) * getMarkerInset(marker, MARKER_PREVIEW_SIZE)}
                            y2="11"
                            stroke="#111"
                        />
                        <MarkerShape
                            marker={marker}
                            size={MARKER_PREVIEW_SIZE}
                            tip={tip}
                            angle={isStart ? 180 : 0}
                        />
                    </svg>
                </button>
            ))}
        </div>
    );
}

/** The value shared by every item, or `null` when the items differ. */
function getCommonValue<T>(values: T[]): T | null {
    return values.length > 0 && values.every((value) => value === values[0]) ? values[0] : null;
}
