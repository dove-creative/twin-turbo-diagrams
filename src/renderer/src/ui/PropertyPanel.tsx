import { useEffect, useRef } from 'react';
import { getMarkerInset, MarkerShape } from '../canvas/lineMarkers';
import { joinClassNames } from '../dom';
import {
    FILL_SWATCHES,
    LINE_MARKER_LABELS,
    LINE_MARKERS,
    MARKER_SIZES,
    NODE_TYPE_LABELS,
    TRANSPARENT_FILL,
} from '../model/constants';
import { updateNode } from '../model/diagram';
import type { DiagramLine, DiagramNode, LineMarker } from '../model/types';
import {
    beginGesture,
    endGesture,
    openNodeLink,
    previewNodeFill,
    setDivider,
    setNodeFill,
    setStyle,
    startLinkPick,
    togglePropertyPanel,
    updateGesture,
    updateLineProperties,
    useEditorStore,
    type FillPatch,
    type ToggleStyle,
} from '../store/editorStore';
import { IconButton } from './IconButton';
import { CloseIcon, LinkIcon, TargetIcon } from './icons';

export function PropertyPanel() {
    const diagram = useEditorStore((state) => state.diagram);
    const selection = useEditorStore((state) => state.selection);
    const nodes = diagram.nodes.filter((node) => selection.nodeIds.includes(node.id));
    const lines = diagram.lines.filter((line) => selection.lineIds.includes(line.id));

    let content;

    if (nodes.length === 1 && lines.length === 0)
        content = <NodeProperties key={nodes[0].id} node={nodes[0]} nodes={diagram.nodes} />;
    else if (lines.length > 0 && nodes.length === 0)
        content = <LineProperties lines={lines} nodes={diagram.nodes} />;
    else if (nodes.length > 0)
        content = <MultipleProperties nodes={nodes} lines={lines} />;
    else
        content = <EmptyProperties />;

    return (
        <aside className="side-panel property-panel">
            <div className="panel-header">
                <h2>속성</h2>
                <IconButton label="속성 패널 닫기" onClick={togglePropertyPanel}>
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

function NodeProperties({ node, nodes }: { node: DiagramNode; nodes: DiagramNode[] }) {
    const linkTargetId = node.link.startsWith('#') ? node.link.slice(1) : null;
    const linkTarget = linkTargetId === null ? undefined : nodes.find((candidate) => candidate.id === linkTargetId);
    const parent = node.parentId === null ? undefined : nodes.find((candidate) => candidate.id === node.parentId);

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

            <section className="panel-section">
                <label className="field-label" htmlFor="node-memo">메모</label>
                <textarea
                    id="node-memo"
                    className="text-area"
                    value={node.memo}
                    placeholder="이 상자에 대한 설명을 적습니다. 마크다운을 쓸 수 있습니다."
                    onFocus={beginGesture}
                    onBlur={endGesture}
                    onChange={(event) => editLive({ memo: event.target.value })}
                />
            </section>

            <section className="panel-section">
                <label className="field-label" htmlFor="node-link">링크</label>
                <input
                    id="node-link"
                    className="text-input"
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
                <p className="hint">파일 경로는 다이어그램 파일이 있는 폴더를 기준으로 한 상대 경로도 쓸 수 있습니다.</p>
            </section>

            <section className="panel-section">
                <h3 className="panel-section-title">스타일</h3>
                <StyleToggles values={[node]} />
                {node.type === 'titled-box' && (
                    <label className="checkbox-row">
                        <input
                            type="checkbox"
                            checked={node.dividerOffset !== null}
                            onChange={(event) => setDivider(node.id, event.target.checked)}
                        />
                        내용 영역 세로 구분선
                    </label>
                )}
            </section>

            {node.type === 'titled-box' ? (
                <>
                    <section className="panel-section">
                        <h3 className="panel-section-title">제목 배경</h3>
                        <FillPicker nodes={[node]} part="title" />
                    </section>
                    <section className="panel-section">
                        <h3 className="panel-section-title">내용 배경</h3>
                        <FillPicker nodes={[node]} part="body" />
                    </section>
                </>
            ) : (
                <section className="panel-section">
                    <h3 className="panel-section-title">배경</h3>
                    <FillPicker nodes={[node]} part="whole" />
                </section>
            )}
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
                <label className="select-row">
                    양 끝 모양 크기
                    <select
                        className="select"
                        value={getCommonValue(lines.map((line) => line.markerSize)) ?? ''}
                        onChange={(event) => updateLineProperties(lineIds, { markerSize: Number(event.target.value) })}
                    >
                        {getCommonValue(lines.map((line) => line.markerSize)) === null && (
                            <option value="" disabled>여러 값</option>
                        )}
                        {MARKER_SIZES.map((size) => <option key={size} value={size}>{size}%</option>)}
                    </select>
                </label>
                <label className="checkbox-row">
                    <input
                        type="checkbox"
                        checked={lines.every((line) => line.dashed)}
                        onChange={(event) => updateLineProperties(lineIds, { dashed: event.target.checked })}
                    />
                    점선
                </label>
            </section>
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

function MultipleProperties({ nodes, lines }: { nodes: DiagramNode[]; lines: DiagramLine[] }) {
    return (
        <>
            <div className="node-identity">
                <span className="node-type">{nodes.length + lines.length}개 선택됨</span>
            </div>
            <section className="panel-section">
                <h3 className="panel-section-title">스타일</h3>
                <StyleToggles values={nodes} />
            </section>
            <section className="panel-section">
                <h3 className="panel-section-title">배경</h3>
                <FillPicker nodes={nodes} part="whole" />
            </section>
        </>
    );
}

const STYLE_TOGGLES: { style: ToggleStyle; label: string; title: string }[] = [
    { style: 'bold', label: '굵게', title: '굵은 이름 (Ctrl+B)' },
    { style: 'underline', label: '밑줄', title: '밑줄 친 이름 (Ctrl+U)' },
    { style: 'dashed', label: '점선 테두리', title: '점선 테두리' },
];

function StyleToggles({ values }: { values: DiagramNode[] }) {
    return (
        <div className="toggle-row">
            {STYLE_TOGGLES.map(({ style, label, title }) => {
                const isActive = values.length > 0 && values.every((node) => node[style]);
                return (
                    <button
                        key={style}
                        type="button"
                        className={joinClassNames('button', isActive && 'is-active', `style-${style}`)}
                        title={title}
                        aria-pressed={isActive}
                        onClick={() => setStyle(style, !isActive)}
                    >
                        {label}
                    </button>
                );
            })}
        </div>
    );
}

type FillPart = 'whole' | 'title' | 'body';

function getFillValues(node: DiagramNode, part: FillPart): string[] {
    if (part === 'title')
        return [node.titleFill];

    if (part === 'body' || node.type !== 'titled-box')
        return [node.fill];

    return [node.titleFill, node.fill];
}

function toFillPatch(part: FillPart, color: string): FillPatch {
    if (part === 'title')
        return { titleFill: color };

    return part === 'body' ? { fill: color } : { fill: color, titleFill: color };
}

/** Preset background colors, a transparent choice, and a custom color picker for one part of the nodes. */
function FillPicker({ nodes, part }: { nodes: DiagramNode[]; part: FillPart }) {
    const nodeIds = nodes.map((node) => node.id);
    const fill = getCommonValue(nodes.flatMap((node) => getFillValues(node, part)));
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
                    onClick={() => setNodeFill(nodeIds, toFillPatch(part, color))}
                />
            ))}
            <button
                type="button"
                className={joinClassNames('fill-swatch', 'is-transparent', fill === TRANSPARENT_FILL && 'is-active')}
                title="투명"
                aria-label="투명"
                aria-pressed={fill === TRANSPARENT_FILL}
                onClick={() => setNodeFill(nodeIds, toFillPatch(part, TRANSPARENT_FILL))}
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
                    onChange={(event) => previewNodeFill(nodeIds, toFillPatch(part, event.target.value))}
                    onBlur={endGesture}
                />
            </label>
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

function describeNode(node: DiagramNode): string {
    const text = node.text.replace(/\s+/g, ' ').trim();
    return text === '' ? `${NODE_TYPE_LABELS[node.type]} ${node.id}` : text;
}
