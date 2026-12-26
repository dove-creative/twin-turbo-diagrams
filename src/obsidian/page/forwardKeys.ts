const FUNCTION_KEY_PATTERN = /^F\d+$/;

/**
 * Passes shortcuts that the editor has no use for on to Obsidian, which sees no keys pressed in a frame. Returns a
 * function that stops passing them.
 */
export function forwardKeys(): () => void {
    const handleKeyDown = (event: KeyboardEvent): void => {
        const isShortcut = event.ctrlKey || event.metaKey || event.altKey || FUNCTION_KEY_PATTERN.test(event.key);

        if (!isShortcut || event.defaultPrevented || event.isComposing)
            return;

        // The event belongs to the window around the frame, which listens for it.
        const outerWindow = window.parent as Window & typeof globalThis;
        const isUnused = outerWindow.document.body.dispatchEvent(new outerWindow.KeyboardEvent('keydown', {
            key: event.key,
            code: event.code,
            keyCode: event.keyCode,
            location: event.location,
            ctrlKey: event.ctrlKey,
            shiftKey: event.shiftKey,
            altKey: event.altKey,
            metaKey: event.metaKey,
            repeat: event.repeat,
            bubbles: true,
            cancelable: true,
        }));

        if (!isUnused)
            event.preventDefault();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
}
