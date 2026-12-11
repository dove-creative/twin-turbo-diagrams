/** Whether keyboard input on the target belongs to a text field rather than to the editor. */
export function isTypingTarget(target: EventTarget | null): boolean {
    return target instanceof HTMLElement
        && (target.isContentEditable || target.matches('input, textarea, select'));
}

export function joinClassNames(...names: (string | false | null | undefined)[]): string {
    return names.filter(Boolean).join(' ');
}
