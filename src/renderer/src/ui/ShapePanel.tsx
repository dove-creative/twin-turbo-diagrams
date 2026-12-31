import { LINE_DRAG_TYPE, NODE_DRAG_TYPE } from '../canvas/Canvas';
import type { Messages } from '../i18n/messages';
import { useMessages } from '../i18n/useMessages';
import {
    getViewportCenter,
    insertLine,
    insertNode,
    PALETTE_KEYS,
    toggleShapePanel,
    type PaletteItem,
} from '../store/editorStore';
import { IconButton } from './IconButton';
import { CloseIcon } from './icons';

/** Name and description of a shape in the editor's language. */
function getShapeTexts(item: PaletteItem, messages: Messages): { label: string; description: string } {
    const { nodeTypes, shapePanel } = messages;

    switch (item) {
        case 'box':
            return { label: nodeTypes.box, description: shapePanel.box };
        case 'titled-box':
            return { label: shapePanel.titledBox, description: shapePanel.titledBoxDescription };
        case 'text':
            return { label: nodeTypes.text, description: shapePanel.text };
        case 'line':
            return { label: shapePanel.line, description: shapePanel.lineDescription };
        case 'start':
            return { label: nodeTypes.start, description: shapePanel.start };
        case 'end':
            return { label: nodeTypes.end, description: shapePanel.end };
        case 'choice':
            return { label: nodeTypes.choice, description: shapePanel.choice };
        case 'ellipse':
            return { label: nodeTypes.ellipse, description: shapePanel.ellipse };
        case 'diamond':
            return { label: nodeTypes.diamond, description: shapePanel.diamond };
        case 'arrow':
            return { label: nodeTypes.arrow, description: shapePanel.arrow };
    }
}

/** Groups of the panel from the top: the shapes, the marks of a flow, the figures, and the text. */
const ITEM_GROUPS: readonly (readonly PaletteItem[])[] = [
    ['box', 'titled-box', 'line'],
    ['start', 'end', 'choice'],
    ['ellipse', 'diamond', 'arrow'],
    ['text'],
];

function insertShape(item: PaletteItem): void {
    if (item === 'line')
        insertLine(getViewportCenter());
    else
        insertNode(item, getViewportCenter(), null);
}

export function ShapePanel() {
    const messages = useMessages();
    return (
        <aside className="side-panel shape-panel">
            <div className="panel-header">
                <h2>{messages.shapePanel.title}</h2>
                <IconButton label={messages.shapePanel.close} onClick={toggleShapePanel}>
                    <CloseIcon size={16} />
                </IconButton>
            </div>
            <div className="panel-body">
                {ITEM_GROUPS.map((items, index) => (
                    <div key={index} className="shape-grid">
                        {items.map((item) => <ShapeItem key={item} item={item} />)}
                    </div>
                ))}
            </div>
        </aside>
    );
}

function ShapeItem({ item }: { item: PaletteItem }) {
    const messages = useMessages();
    const { label, description } = getShapeTexts(item, messages);
    const key = PALETTE_KEYS[item];

    return (
        <button
            type="button"
            className="shape-item"
            title={messages.shapePanel.shapeTitle(description, key)}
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
}

function ShapePreview({ item }: { item: PaletteItem }) {
    const messages = useMessages();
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
            {item === 'start' && <circle cx="28" cy="18" r="8" fill="#111" />}
            {item === 'end' && (
                <>
                    <circle cx="28" cy="18" r="8.5" fill="#fff" stroke="#111" />
                    <circle cx="28" cy="18" r="5" fill="#111" />
                </>
            )}
            {item === 'choice' && <path d="M28 9.5l8.5 8.5l-8.5 8.5l-8.5 -8.5z" fill="#fff" stroke="#111" />}
            {item === 'ellipse' && <ellipse cx="28" cy="18" rx="23.5" ry="11.5" fill="#fff" stroke="#111" />}
            {item === 'diamond' && <path d="M28 5.5l23.5 12.5l-23.5 12.5l-23.5 -12.5z" fill="#fff" stroke="#111" />}
            {item === 'arrow' && (
                <path d="M4.5 11.5h32v-7l15 13.5l-15 13.5v-7h-32z" fill="#fff" stroke="#111" />
            )}
            {item === 'text' && (
                <text x="28" y="23" textAnchor="middle" fontSize="13" fill="#111">
                    {messages.shapePanel.textSample}
                </text>
            )}
        </svg>
    );
}
