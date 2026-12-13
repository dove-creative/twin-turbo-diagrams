import { DEFAULT_MARKER_SIZE, LINE_MARKERS } from '../model/constants';
import type { LineMarker, LineStyle } from '../model/types';

// Settings of the app rather than of a document. They stay in the renderer's local storage, which every window of the
// app shares, and never go into a file.

/** Style of a new arrow until the user sets another. */
export const DEFAULT_LINE_STYLE: LineStyle = {
    startMarker: 'none',
    endMarker: 'arrow',
    markerSize: DEFAULT_MARKER_SIZE,
    dashed: false,
};

export interface Preferences {
    /** Style of new arrows. A new plain line takes only its marker size. */
    lineStyle: LineStyle;
    /** Whether the canvas draws its grid. Shapes snap to the grid either way. */
    isGridVisible: boolean;
}

const STORAGE_KEY = 'twin-turbo-diagrams.preferences';

const DEFAULT_PREFERENCES: Preferences = { lineStyle: DEFAULT_LINE_STYLE, isGridVisible: true };

/** Saved preferences. A missing or damaged value falls back to its default. */
export function loadPreferences(): Preferences {
    let saved: Record<string, unknown> = {};

    try {
        const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');

        if (isRecord(value))
            saved = value;
    } catch {
        // A damaged value is as good as none.
    }

    const { isGridVisible } = saved;
    return {
        lineStyle: readLineStyle(saved.lineStyle),
        isGridVisible: typeof isGridVisible === 'boolean' ? isGridVisible : DEFAULT_PREFERENCES.isGridVisible,
    };
}

export function savePreferences(preferences: Preferences): void {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch {
        // Preferences that cannot be kept still hold until the window closes.
    }
}

/** Calls `listener` with the preferences whenever another window of the app changes them. */
export function watchPreferences(listener: (preferences: Preferences) => void): () => void {
    const handleStorage = (event: StorageEvent): void => {
        if (event.key === STORAGE_KEY)
            listener(loadPreferences());
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
}

function readLineStyle(value: unknown): LineStyle {
    if (!isRecord(value))
        return DEFAULT_LINE_STYLE;

    const readMarker = (marker: unknown, fallback: LineMarker): LineMarker => {
        return LINE_MARKERS.includes(marker as LineMarker) ? marker as LineMarker : fallback;
    };
    const { markerSize } = value;

    return {
        startMarker: readMarker(value.startMarker, DEFAULT_LINE_STYLE.startMarker),
        endMarker: readMarker(value.endMarker, DEFAULT_LINE_STYLE.endMarker),
        markerSize: typeof markerSize === 'number' && Number.isFinite(markerSize) && markerSize > 0
            ? markerSize
            : DEFAULT_LINE_STYLE.markerSize,
        dashed: typeof value.dashed === 'boolean' ? value.dashed : DEFAULT_LINE_STYLE.dashed,
    };
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
