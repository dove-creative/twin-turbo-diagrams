import { LINE_DRAG_TYPE, NODE_DRAG_TYPE } from '../canvas/Canvas';
import { NODE_TYPE_LABELS } from '../model/constants';
import {
    getViewportCenter,
    insertLine,
    insertNode,
    PALETTE_ITEMS,
    toggleShapePanel,
    type PaletteItem,
} from '../store/editorStore';
import { IconButton } from './IconButton';
import { CloseIcon } from './icons';

const SHAPE_TEXTS: Record<PaletteItem, { label: string; description: string }> = {
    box: { label: NODE_TYPE_LABELS.box, description: '글자가 가운데 놓이는 상자' },
    'titled-box': { label: NODE_TYPE_LABELS['titled-box'], description: '제목 영역과 내용 영역이 있는 상자' },
    text: { label: NODE_TYPE_LABELS.text, description: '테두리 없는 글자' },
    line: { label: '선', description: '가로선. 양 끝을 끌어 길이와 방향을 바꿉니다.' },
};

function insertShape(item: PaletteItem): void {
    if (item === 'line')
        insertLine(getViewportCenter());
    else
        insertNode(item, getViewportCenter(), null);
}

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
                    {PALETTE_ITEMS.map((item, index) => {
                        const { label, description } = SHAPE_TEXTS[item];
                        const key = String(index + 1);

                        return (
                            <button
                                key={item}
                                type="button"
                                className="shape-item"
                                title={`${description}\n끌어서 놓거나 눌러서 추가합니다. 캔버스에서 ${key} 키를 누르면 `
                                    + '마우스 위치에 추가합니다.'}
                                draggable
                                onDragStart={(event) => {
                                    event.dataTransfer.setData(NODE_DRAG_TYPE, item);

                                    if (item === 'line')
                                        event.dataTransfer.setData(LINE_DRAG_TYPE, '');

                                    event.dataTransfer.effectAllowed = 'copy';
                                }}
                                onClick={() => insertShape(item)}
                            >
                                <kbd className="shape-key">{key}</kbd>
                                <ShapePreview item={item} />
                                <span>{label}</span>
                            </button>
                        );
                    })}
                </div>
            </div>
        </aside>
    );
}

function ShapePreview({ item }: { item: PaletteItem }) {
    return (
        <svg width="56" height="36" viewBox="0 0 56 36" aria-hidden="true">
            {item === 'titled-box' && (
                <>
                    <rect x="4.5" y="3.5" width="47" height="29" fill="#fff" stroke="#111" />
                    <line x1="4.5" y1="12.5" x2="51.5" y2="12.5" stroke="#111" />
                </>
            )}
            {item === 'box' && <rect x="4.5" y="9.5" width="47" height="17" fill="#fff" stroke="#111" />}
            {item === 'line' && <line x1="4" y1="18.5" x2="52" y2="18.5" stroke="#111" />}
            {item === 'text' && (
                <text x="28" y="23" textAnchor="middle" fontSize="13" fill="#111">가 Aa</text>
            )}
        </svg>
    );
}
