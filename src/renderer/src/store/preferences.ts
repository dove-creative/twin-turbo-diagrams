import { isLanguageSetting, type LanguageSetting } from '../../../shared/language';
import { DEFAULT_LINE_COLOR, DEFAULT_MARKER_SIZE, GRID_SIZE, LINE_MARKERS, MAX_CELL_PADDING } from '../model/constants';
import type { LineMarker, LineStyle } from '../model/types';

// Settings of the app rather than of a document. They stay in the renderer's local storage, which every window of the
// app shares, and never go into a file.

/** Style of a new arrow until the user sets another. */
export const DEFAULT_LINE_STYLE: LineStyle = {
    startMarker: 'none',
    endMarker: 'arrow',
    markerSize: DEFAULT_MARKER_SIZE,
    dashed: false,
    double: false,
    color: DEFAULT_LINE_COLOR,
    straight: false,
};

/** Style of a new plain line, one without end markers, until the user sets another. */
export const DEFAULT_PLAIN_LINE_STYLE: LineStyle = { ...DEFAULT_LINE_STYLE, endMarker: 'none' };

/** Width that the property panel may take, which the user sets by dragging its left edge. */
export const PROPERTY_PANEL_WIDTH = { default: 300, min: 280, max: 720 };

/** Height that the detail box of the memo may take, which the user sets by dragging its bottom edge. */
export const MEMO_HEIGHT = { min: 80, max: 1600 };

/** Height that the bottom panel over the canvas may take, which the user sets by dragging its top edge. */
export const BOTTOM_PANEL_HEIGHT = { default: 280, min: 120, max: 1600 };

/** Width of the file explorer in the bottom panel, which the user sets by dragging the line beside it. */
export const FILE_EXPLORER_WIDTH = { default: 260, min: 160, max: 1600 };

/** Padding of a new box until the user sets another: two grid steps. */
export const DEFAULT_BOX_PADDING = GRID_SIZE * 2;

export interface Preferences {
    /** Language of the editor's own text. Every window of the app follows it. */
    language: LanguageSetting;
    /** Style of new arrows, which always has an end marker. */
    lineStyle: LineStyle;
    /** Style of new plain lines, which has no end markers. */
    plainLineStyle: LineStyle;
    /** Padding of a new box in pixels, or `null` for none. */
    boxPaddingX: number | null;
    boxPaddingY: number | null;
    /** Whether the canvas draws its grid. Shapes snap to the grid either way. */
    isGridVisible: boolean;
    propertyPanelWidth: number;
    /** Height of the detail box of the memo, or `null` while it grows with its text. */
    memoHeight: number | null;
    bottomPanelHeight: number;
    fileExplorerWidth: number;
    // Panels that were open when the user last opened or closed one. A new window opens them.
    isShapePanelOpen: boolean;
    isPropertyPanelOpen: boolean;
    isBottomPanelOpen: boolean;
}

const STORAGE_KEY = 'twin-turbo-diagrams.preferences';

const DEFAULT_PREFERENCES: Preferences = {
    language: 'system',
    lineStyle: DEFAULT_LINE_STYLE,
    plainLineStyle: DEFAULT_PLAIN_LINE_STYLE,
    boxPaddingX: DEFAULT_BOX_PADDING,
    boxPaddingY: DEFAULT_BOX_PADDING,
    isGridVisible: true,
    propertyPanelWidth: PROPERTY_PANEL_WIDTH.default,
    memoHeight: null,
    bottomPanelHeight: BOTTOM_PANEL_HEIGHT.default,
    fileExplorerWidth: FILE_EXPLORER_WIDTH.default,
    // The shape panel starts closed. The top bar button and the number keys still reach its shapes.
    isShapePanelOpen: false,
    isPropertyPanelOpen: true,
    isBottomPanelOpen: false,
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

    const readFlag = (name: keyof Preferences & `is${string}`): boolean => {
        const value = saved[name];
        return typeof value === 'boolean' ? value : DEFAULT_PREFERENCES[name];
    };
    const { memoHeight } = saved;
    const lineStyle = readLineStyle(saved.lineStyle, DEFAULT_LINE_STYLE);

    return {
        language: isLanguageSetting(saved.language) ? saved.language : DEFAULT_PREFERENCES.language,
        lineStyle,
        // Plain lines once took only the marker size of the arrow style, which they keep until the user sets theirs.
        plainLineStyle: {
            ...readLineStyle(saved.plainLineStyle, { ...DEFAULT_PLAIN_LINE_STYLE, markerSize: lineStyle.markerSize }),
            startMarker: 'none',
            endMarker: 'none',
        },
        boxPaddingX: readPadding(saved.boxPaddingX),
        boxPaddingY: readPadding(saved.boxPaddingY),
        isGridVisible: readFlag('isGridVisible'),
        propertyPanelWidth: readSize(saved.propertyPanelWidth, PROPERTY_PANEL_WIDTH) ?? PROPERTY_PANEL_WIDTH.default,
        memoHeight: memoHeight === null ? null : readSize(memoHeight, MEMO_HEIGHT),
        bottomPanelHeight: readSize(saved.bottomPanelHeight, BOTTOM_PANEL_HEIGHT) ?? BOTTOM_PANEL_HEIGHT.default,
        fileExplorerWidth: readSize(saved.fileExplorerWidth, FILE_EXPLORER_WIDTH) ?? FILE_EXPLORER_WIDTH.default,
        isShapePanelOpen: readFlag('isShapePanelOpen'),
        isPropertyPanelOpen: readFlag('isPropertyPanelOpen'),
        isBottomPanelOpen: readFlag('isBottomPanelOpen'),
    };
}

/** The preferences among the fields of `source`, such as the editor state, without the other fields. */
export function pickPreferences(source: Preferences): Preferences {
    const {
        language, lineStyle, plainLineStyle, boxPaddingX, boxPaddingY, isGridVisible, propertyPanelWidth, memoHeight,
        bottomPanelHeight, fileExplorerWidth, isShapePanelOpen, isPropertyPanelOpen, isBottomPanelOpen,
    } = source;
    return {
        language, lineStyle, plainLineStyle, boxPaddingX, boxPaddingY, isGridVisible, propertyPanelWidth, memoHeight,
        bottomPanelHeight, fileExplorerWidth, isShapePanelOpen, isPropertyPanelOpen, isBottomPanelOpen,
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

/** Saved padding of new boxes, where `null` is none and a missing or damaged value is the default one. */
function readPadding(value: unknown): number | null {
    return value === null ? null : readSize(value, { min: 0, max: MAX_CELL_PADDING }) ?? DEFAULT_BOX_PADDING;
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

/** Saved line style, where a missing or damaged field takes its value from `fallback`. */
function readLineStyle(value: unknown, fallback: LineStyle): LineStyle {
    if (!isRecord(value))
        return fallback;

    const readMarker = (marker: unknown, fallback: LineMarker): LineMarker => {
        return LINE_MARKERS.includes(marker as LineMarker) ? marker as LineMarker : fallback;
    };
    const { markerSize } = value;

    return {
        startMarker: readMarker(value.startMarker, fallback.startMarker),
        endMarker: readMarker(value.endMarker, fallback.endMarker),
        markerSize: typeof markerSize === 'number' && Number.isFinite(markerSize) && markerSize > 0
            ? markerSize
            : fallback.markerSize,
        dashed: typeof value.dashed === 'boolean' ? value.dashed : fallback.dashed,
        double: typeof value.double === 'boolean' ? value.double : fallback.double,
        // Styles saved before lines had colors take the default color.
        color: typeof value.color === 'string' && /^#[0-9a-f]{6}$/.test(value.color)
            ? value.color
            : fallback.color,
        straight: typeof value.straight === 'boolean' ? value.straight : fallback.straight,
    };
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
