import { useCallback, useSyncExternalStore } from 'react';

/** Input types that take no typed text, such as a checkbox that keeps the focus after a click. */
const NON_TEXT_INPUT_TYPES = new Set(['button', 'checkbox', 'color', 'file', 'image', 'radio', 'reset', 'submit']);

/** Whether keyboard input on the target belongs to a text field rather than to the editor. */
export function isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement))
        return false;

    if (target.isContentEditable || target.matches('textarea, select'))
        return true;

    return target instanceof HTMLInputElement && !NON_TEXT_INPUT_TYPES.has(target.type);
}

export function joinClassNames(...names: (string | false | null | undefined)[]): string {
    return names.filter(Boolean).join(' ');
}

/** Whether the window matches a media query, updated as the window changes. */
export function useMediaQuery(query: string): boolean {
    const subscribe = useCallback((onChange: () => void) => {
        const list = window.matchMedia(query);
        list.addEventListener('change', onChange);
        return () => list.removeEventListener('change', onChange);
    }, [query]);

    return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
}

/** Whether the user has selected text outside text fields, such as in a file shown only to read. */
export function hasSelectedText(): boolean {
    return window.getSelection()?.toString() !== '';
}
