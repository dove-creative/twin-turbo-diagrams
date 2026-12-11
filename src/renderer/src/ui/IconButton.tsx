import type { ReactNode } from 'react';
import { joinClassNames } from '../dom';

interface IconButtonProps {
    label: string;
    onClick: () => void;
    isActive?: boolean;
    isDisabled?: boolean;
    children: ReactNode;
}

export function IconButton({ label, onClick, isActive = false, isDisabled = false, children }: IconButtonProps) {
    return (
        <button
            type="button"
            className={joinClassNames('icon-button', isActive && 'is-active')}
            title={label}
            aria-label={label}
            aria-pressed={isActive}
            disabled={isDisabled}
            onClick={onClick}
        >
            {children}
        </button>
    );
}
