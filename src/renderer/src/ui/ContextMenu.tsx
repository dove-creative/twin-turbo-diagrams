import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { Point } from '../model/types';

export interface ContextMenuItem {
    label: string;
    isDisabled?: boolean;
    action: () => void;
}

interface ContextMenuProps {
    /** Where the pointer opened the menu, in the window. */
    point: Point;
    label: string;
    /** Commands in order, where `null` separates groups. */
    items: (ContextMenuItem | null)[];
    onClose: () => void;
}

/**
 * Menu at the pointer, which opens up or to the left where the window has no room below or to the right. A command,
 * Escape, the wheel or a press elsewhere closes it.
 */
export function ContextMenu({ point, label, items, onClose }: ContextMenuProps) {
    const ref = useRef<HTMLDivElement>(null);
    const [style, setStyle] = useState<CSSProperties>({ left: point.x, top: point.y });

    useLayoutEffect(() => {
        const { offsetWidth: width, offsetHeight: height } = ref.current!;
        setStyle({
            left: Math.max(0, point.x + width > window.innerWidth ? point.x - width : point.x),
            ...(point.y + height > window.innerHeight ? { bottom: window.innerHeight - point.y } : { top: point.y }),
        });
    }, [point]);

    useEffect(() => {
        const handlePress = (event: Event): void => {
            if (!ref.current?.contains(event.target as Node))
                onClose();
        };

        const handleEscape = (event: KeyboardEvent): void => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                onClose();
            }
        };

        window.addEventListener('pointerdown', handlePress);
        window.addEventListener('wheel', handlePress);
        window.addEventListener('keydown', handleEscape, true);
        return () => {
            window.removeEventListener('pointerdown', handlePress);
            window.removeEventListener('wheel', handlePress);
            window.removeEventListener('keydown', handleEscape, true);
        };
    }, [onClose]);

    return (
        <div
            ref={ref}
            className="menu context-menu"
            role="menu"
            aria-label={label}
            style={style}
            onContextMenu={(event) => event.preventDefault()}
        >
            {items.map((item, index) => item === null
                ? <div key={index} className="menu-separator" />
                : (
                    <button
                        key={item.label}
                        type="button"
                        role="menuitem"
                        className="menu-item"
                        disabled={item.isDisabled}
                        onClick={() => {
                            onClose();
                            item.action();
                        }}
                    >
                        {item.label}
                    </button>
                ))}
        </div>
    );
}
