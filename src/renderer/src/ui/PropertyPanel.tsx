import { joinClassNames } from '../dom';
import { NODE_TYPE_LABELS } from '../model/constants';
import { updateNode } from '../model/diagram';
import type { DiagramLine, DiagramNode } from '../model/types';
import {
    beginGesture,
    endGesture,
    openNodeLink,
    setDivider,
    setStyle,
    startLinkPick,
    togglePropertyPanel,
    updateGesture,
    updateLineProperties,
    useEditorStore,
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
                <h3 className="panel-section-title">스타일</h3>
                <label className="checkbox-row">
                    <input
                        type="checkbox"
                        checked={lines.every((line) => line.arrowhead)}
                        onChange={(event) => updateLineProperties(lineIds, { arrowhead: event.target.checked })}
                    />
                    끝에 화살촉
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

function describeNode(node: DiagramNode): string {
    const text = node.text.replace(/\s+/g, ' ').trim();
    return text === '' ? `${NODE_TYPE_LABELS[node.type]} ${node.id}` : text;
}
