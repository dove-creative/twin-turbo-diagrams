// Languages of the editor's own text: menus, dialogs, messages and the names of new shapes and pages. The text of a
// diagram belongs to the user and never changes with them.

export type Language = 'ko' | 'en';

/** Language that the user chose, where `system` follows the languages of the operating system. */
export type LanguageSetting = Language | 'system';

export const LANGUAGES: readonly Language[] = ['ko', 'en'];

/** Name of each language in that language, as a language menu shows it whatever the editor's language is. */
export const LANGUAGE_NAMES: Record<Language, string> = {
    ko: '한국어',
    en: 'English',
};

/** Language that the editor uses for anything other than these. */
export const FALLBACK_LANGUAGE: Language = 'en';

export function isLanguage(value: unknown): value is Language {
    return LANGUAGES.includes(value as Language);
}

export function isLanguageSetting(value: unknown): value is LanguageSetting {
    return value === 'system' || isLanguage(value);
}

/**
 * Language of a setting. `system` takes the first of the preferred languages, such as `ko-KR` or `en-US`, that the
 * editor has, and English when it has none of them.
 */
export function resolveLanguage(setting: LanguageSetting, preferredLanguages: readonly string[]): Language {
    if (setting !== 'system')
        return setting;

    for (const tag of preferredLanguages) {
        const language = tag.toLowerCase().split(/[-_]/)[0];

        if (isLanguage(language))
            return language;
    }

    return FALLBACK_LANGUAGE;
}
