import { resolveLanguage, type Language } from '../../../shared/language';
import { en } from './en';
import { ko, type Messages } from './ko';

// Text of the editor in its current language. The model, the store and the console sample read it outside React, so
// this module depends on nothing but the texts themselves. Components read it through `useMessages`.

export type { Messages };

const MESSAGES: Record<Language, Messages> = { ko, en };

const listeners = new Set<() => void>();

/** Languages that the page or Node.js prefers. The editor window sets its language from the preferences at once. */
const preferredLanguages = (globalThis as { navigator?: { languages?: readonly string[] } }).navigator?.languages;

let currentLanguage: Language = resolveLanguage('system', preferredLanguages ?? []);

export function getLanguage(): Language {
    return currentLanguage;
}

export function getMessages(language: Language = currentLanguage): Messages {
    return MESSAGES[language];
}

/** Switches the text of the editor. Listeners redraw what shows it. */
export function setLanguage(language: Language): void {
    if (language === currentLanguage)
        return;

    currentLanguage = language;
    listeners.forEach((listener) => listener());
}

/** Calls `listener` whenever the language changes. Returns a function that stops listening. */
export function subscribeLanguage(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
