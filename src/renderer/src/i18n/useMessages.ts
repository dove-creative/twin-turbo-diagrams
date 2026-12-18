import { useSyncExternalStore } from 'react';
import { getMessages, subscribeLanguage, type Messages } from './messages';

/** Text of the editor in its current language. The component redraws when the language changes. */
export function useMessages(): Messages {
    return useSyncExternalStore(subscribeLanguage, getMessages);
}
