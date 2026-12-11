import { NODE_DRAG_TYPE } from '../canvas/Canvas';
import { NODE_TYPE_LABELS } from '../model/constants';
import type { NodeType } from '../model/types';
import { getViewportCenter, insertNode, toggleShapePanel } from '../store/editorStore';
import { IconButton } from './IconButton';
import { CloseIcon } from './icons';

const SHAPES: { type: NodeType; description: string }[] = [
    { type: 'titled-box', description: '제목 영역과 내용 영역이 있는 상자' },
    { type: 'box', description: '글자가 가운데 놓이는 상자' },
    { type: 'text', description: '테두리 없는 글자' },
];

export function ShapePanel() {
    return (
        <aside className="side-panel shape-panel">
            <div className="panel-header">
                <h2>도형</h2>
                <IconButton label="도형 패널 닫기" onClick={toggleShapePanel}>
                    <CloseIcon size={16} />
                </IconButton>
            </div>
            <div className="panel-body">
                <div className="shape-grid">
                    {SHAPES.map(({ type, description }) => (
                        <button
                            key={type}
                            type="button"
                            className="shape-item"
                            title={`${description}\n끌어서 놓거나 눌러서 추가합니다.`}
                            draggable
                            onDragStart={(event) => {
                                event.dataTransfer.setData(NODE_DRAG_TYPE, type);
                                event.dataTransfer.effectAllowed = 'copy';
                            }}
                            onClick={() => insertNode(type, getViewportCenter(), null)}
                        >
                            <ShapePreview type={type} />
                            <span>{NODE_TYPE_LABELS[type]}</span>
                        </button>
                    ))}
                </div>
                <section className="panel-section">
                    <h3 className="panel-section-title">사용법</h3>
                    <ul className="help-list">
                        <li>상자를 다른 상자 안에 놓으면 그 상자에 포함됩니다. <kbd>Alt</kbd>를 누른 채 옮기면 포함관계와 맞춤을 무시합니다.</li>
                        <li>상자에 마우스를 올리면 나타나는 점을 끌어 화살표를 연결합니다.</li>
                        <li>빈 곳이나 제목 상자의 내용 영역을 두 번 누르면 텍스트를 추가합니다.</li>
                        <li>상자를 두 번 누르거나 <kbd>Enter</kbd>를 누르면 글자를 고칩니다.</li>
                        <li><kbd>Ctrl</kbd>을 누른 채 상자를 누르면 링크를 엽니다.</li>
                        <li>선을 그릴 때 <kbd>Shift</kbd>를 누르면 수평·수직으로 맞춥니다.</li>
                    </ul>
                </section>
            </div>
        </aside>
    );
}

function ShapePreview({ type }: { type: NodeType }) {
    return (
        <svg width="56" height="36" viewBox="0 0 56 36" aria-hidden="true">
            {type === 'titled-box' && (
                <>
                    <rect x="4.5" y="3.5" width="47" height="29" fill="#fff" stroke="#111" />
                    <line x1="4.5" y1="12.5" x2="51.5" y2="12.5" stroke="#111" />
                </>
            )}
            {type === 'box' && <rect x="4.5" y="9.5" width="47" height="17" fill="#fff" stroke="#111" />}
            {type === 'text' && (
                <text x="28" y="23" textAnchor="middle" fontSize="13" fill="#111">가 Aa</text>
            )}
        </svg>
    );
}
