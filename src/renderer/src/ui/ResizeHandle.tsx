import { useMessages } from '../i18n/useMessages';
import { useRef, type KeyboardEvent, type PointerEvent } from 'react';

// Edge that the user drags to resize a box. Arrow keys resize it too, and a double click gives it back its
// default size.

/** Pixels that one arrow key press moves the edge, or that it moves with Shift held. */
const KEY_STEP = 16;
const LARGE_KEY_STEP = 64;

interface ResizeHandleProps {
    /** `width` for an edge on the left or right side, `height` for one at the top or bottom. */
    dimension: 'width' | 'height';
    /** `-1` for an edge on the left or at the top, where dragging away from the box makes it bigger. */
    direction?: 1 | -1;
    label: string;
    className: string;
    /** Size of the box when a drag or key press starts. */
    getSize: () => number;
    /** Largest size the box may take now. */
    getMaxSize: () => number;
    minSize: number;
    /** Size while the edge moves, and once more with `isDone` when it stops. */
    onResize: (size: number, isDone: boolean) => void;
    onReset: () => void;
}

export function ResizeHandle({
    dimension, direction = 1, label, className, getSize, getMaxSize, minSize, onResize, onReset,
}: ResizeHandleProps) {
    const messages = useMessages();
    const dragRef = useRef<{ pointerId: number; start: number; size: number; lastSize: number } | null>(null);
    const isWidth = dimension === 'width';
    const cursor = isWidth ? 'ew-resize' : 'ns-resize';

    const limit = (size: number) => Math.min(getMaxSize(), Math.max(minSize, Math.round(size)));
    const getPosition = (event: PointerEvent) => isWidth ? event.clientX : event.clientY;

    const finishDrag = (event: PointerEvent) => {
        const drag = dragRef.current;

        if (drag === null || drag.pointerId !== event.pointerId)
            return;

        dragRef.current = null;
        document.body.style.removeProperty('cursor');
        onResize(drag.lastSize, true);
    };

    return (
        <div
            role="separator"
            aria-label={label}
            aria-orientation={isWidth ? 'vertical' : 'horizontal'}
            tabIndex={0}
            title={messages.resizeHandle.title(label)}
            className={`resize-handle ${className}`}
            style={{ cursor }}
            onPointerDown={(event) => {
                if (event.button !== 0)
                    return;

                event.preventDefault();
                const size = getSize();
                dragRef.current = { pointerId: event.pointerId, start: getPosition(event), size, lastSize: size };
                // Keep the resize cursor while the pointer runs ahead of the edge.
                document.body.style.cursor = cursor;

                try {
                    event.currentTarget.setPointerCapture(event.pointerId);
                } catch {
                    // A pointer that is no longer down cannot be captured; its moves still reach the edge.
                }
            }}
            onPointerMove={(event) => {
                const drag = dragRef.current;

                if (drag === null || drag.pointerId !== event.pointerId)
                    return;

                drag.lastSize = limit(drag.size + (getPosition(event) - drag.start) * direction);
                onResize(drag.lastSize, false);
            }}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            onLostPointerCapture={finishDrag}
            onDoubleClick={onReset}
            onKeyDown={(event: KeyboardEvent) => {
                const keys = isWidth ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
                const sign = event.key === keys[1] ? 1 : event.key === keys[0] ? -1 : 0;

                if (sign === 0)
                    return;

                event.preventDefault();
                event.stopPropagation();
                const step = event.shiftKey ? LARGE_KEY_STEP : KEY_STEP;
                onResize(limit(getSize() + sign * step * direction), true);
            }}
        />
    );
}
