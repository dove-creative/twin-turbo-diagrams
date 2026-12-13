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

/** Width that the property panel may take, which the user sets by dragging its left edge. */
export const PROPERTY_PANEL_WIDTH = { default: 300, min: 280, max: 720 };

/** Height that the memo box may take, which the user sets by dragging its bottom edge. */
export const MEMO_HEIGHT = { min: 80, max: 1600 };

export interface Preferences {
    /** Style of new arrows. A new plain line takes only its marker size. */
    lineStyle: LineStyle;
    /** Whether the canvas draws its grid. Shapes snap to the grid either way. */
    isGridVisible: boolean;
    propertyPanelWidth: number;
    /** Height of the memo box, or `null` while it grows with its text. */
    memoHeight: number | null;
}

const STORAGE_KEY = 'twin-turbo-diagrams.preferences';

const DEFAULT_PREFERENCES: Preferences = {
    lineStyle: DEFAULT_LINE_STYLE,
    isGridVisible: true,
    propertyPanelWidth: PROPERTY_PANEL_WIDTH.default,
    memoHeight: null,
};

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

    const { isGridVisible, memoHeight } = saved;
    return {
        lineStyle: readLineStyle(saved.lineStyle),
        isGridVisible: typeof isGridVisible === 'boolean' ? isGridVisible : DEFAULT_PREFERENCES.isGridVisible,
        propertyPanelWidth: readSize(saved.propertyPanelWidth, PROPERTY_PANEL_WIDTH) ?? PROPERTY_PANEL_WIDTH.default,
        memoHeight: memoHeight === null ? null : readSize(memoHeight, MEMO_HEIGHT),
    };
}

/** Limits a size to its range and rounds it to whole pixels. */
export function clampSize(size: number, range: { min: number; max: number }): number {
    return Math.round(Math.min(range.max, Math.max(range.min, size)));
}

/** Saved size limited to its range, or `null` for a value that is no size. */
function readSize(value: unknown, range: { min: number; max: number }): number | null {
    return typeof value === 'number' && Number.isFinite(value) ? clampSize(value, range) : null;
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
