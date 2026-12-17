import type { LineMarker, LineSide, NodeType } from './types';

export const GRID_SIZE = 10;
export const TITLE_HEIGHT = 30;
export const MIN_NODE_SIZE = 20;
/** Narrowest column and lowest row that dragging a grid line or an edge of a box leaves. */
export const MIN_CELL_SIZE = 20;

/** Size of text whose cell names none in a file, in pixels. Changing it resizes the text of saved files. */
export const FONT_SIZE = 14;
/** Height of a line of text in that size. Text of another size scales it. */
export const LINE_HEIGHT = 20;
export const FONT_FAMILY = '"Segoe UI", "Malgun Gothic", sans-serif';
export const TEXT_PADDING = 4;

export const DEFAULT_NODE_SIZES: Record<NodeType, { width: number; height: number }> = {
    box: { width: 120, height: 40 },
    text: { width: 60, height: LINE_HEIGHT + TEXT_PADDING * 2 },
};

/** A titled box is a box with a title row above its body row. */
export const DEFAULT_TITLED_BOX_SIZE = { width: 200, height: 120 };

/** Text of a new node. A box starts empty; a text node has no outline, so it needs text to be seen. */
export const DEFAULT_NODE_TEXTS: Record<NodeType, string> = {
    box: '',
    text: '텍스트',
};

/** Text size of a new node, in pixels. */
export const DEFAULT_NODE_FONT_SIZES: Record<NodeType, number> = {
    box: 12,
    text: FONT_SIZE,
};

export const DEFAULT_TITLE_TEXT = '제목';

export const NODE_TYPE_LABELS: Record<NodeType, string> = {
    box: '상자',
    text: '텍스트',
};

/** Background of a new node. A text node has no background. */
export const DEFAULT_NODE_FILLS: Record<NodeType, string> = {
    box: '#ffffff',
    text: 'none',
};

export const TRANSPARENT_FILL = 'none';

export const FILL_SWATCHES: { color: string; label: string }[] = [
    { color: '#ffffff', label: '흰색' },
    { color: '#f5f5f5', label: '회색' },
    { color: '#dae8fc', label: '파랑' },
    { color: '#d5e8d4', label: '초록' },
    { color: '#fff2cc', label: '노랑' },
    { color: '#ffe6cc', label: '주황' },
    { color: '#f8cecc', label: '빨강' },
    { color: '#e1d5e7', label: '보라' },
];

/** Text colors that read well on the background swatches. The first is the default ink. */
export const TEXT_COLOR_SWATCHES: { color: string; label: string }[] = [
    { color: '#111111', label: '검정' },
    { color: '#6b7280', label: '회색' },
    { color: '#dc2626', label: '빨강' },
    { color: '#ea580c', label: '주황' },
    { color: '#ca8a04', label: '노랑' },
    { color: '#16a34a', label: '초록' },
    { color: '#2563eb', label: '파랑' },
    { color: '#4338ca', label: '남색' },
    { color: '#9333ea', label: '보라' },
];

export const LINE_MARKERS: readonly LineMarker[] = [
    'none',
    'arrow',
    'triangle',
    'hollow-triangle',
    'diamond',
    'hollow-diamond',
    'circle',
    'hollow-circle',
];

export const LINE_MARKER_LABELS: Record<LineMarker, string> = {
    none: '없음',
    arrow: '열린 화살표',
    triangle: '채운 삼각형',
    'hollow-triangle': '빈 삼각형',
    diamond: '채운 마름모',
    'hollow-diamond': '빈 마름모',
    circle: '채운 원',
    'hollow-circle': '빈 원',
};

export const LINE_SIDES: readonly LineSide[] = ['top', 'right', 'bottom', 'left'];

export const DEFAULT_MARKER_SIZE = 100;
/** Color of a line and its end markers until the user picks another. */
export const DEFAULT_LINE_COLOR = '#111111';
export const MARKER_SIZES: readonly number[] = [50, 75, 100, 125, 150, 200, 300];
/** Sizes in percent that the user can type for end markers. */
export const MARKER_SIZE_RANGE = { min: 10, max: 500 };

/** Length of a line added from the shape panel. */
export const DEFAULT_LINE_LENGTH = 400;

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;
