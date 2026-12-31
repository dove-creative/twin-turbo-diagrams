import type { Messages } from '../i18n/messages';
import type { LabelPlace, LineMarker, LineSide, NodeType } from './types';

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
/** Widest space that the user can set inside the edges of a cell, in pixels. */
export const MAX_CELL_PADDING = 200;

export const DEFAULT_NODE_SIZES: Record<NodeType, { width: number; height: number }> = {
    box: { width: 120, height: 40 },
    ellipse: { width: 120, height: 60 },
    diamond: { width: 120, height: 60 },
    arrow: { width: 120, height: 60 },
    text: { width: 60, height: LINE_HEIGHT + TEXT_PADDING * 2 },
    // An image takes the size of its picture. This size is for a picture whose size is unknown.
    image: { width: 160, height: 120 },
    start: { width: 20, height: 20 },
    end: { width: 20, height: 20 },
    choice: { width: 20, height: 20 },
};

/** A titled box is a box with a title row above its body row. */
export const DEFAULT_TITLED_BOX_SIZE = { width: 200, height: 120 };

/** Text size of a new node, in pixels. */
export const DEFAULT_NODE_FONT_SIZES: Record<NodeType, number> = {
    box: 12,
    ellipse: 12,
    diamond: 12,
    arrow: 12,
    text: FONT_SIZE,
    image: FONT_SIZE,
    start: FONT_SIZE,
    end: FONT_SIZE,
    choice: FONT_SIZE,
};

/** Background of a new node. Only boxes and figures have one. */
export const DEFAULT_NODE_FILLS: Record<NodeType, string> = {
    box: '#ffffff',
    ellipse: '#ffffff',
    diamond: '#ffffff',
    arrow: '#ffffff',
    text: 'none',
    image: 'none',
    start: 'none',
    end: 'none',
    choice: 'none',
};

export const TRANSPARENT_FILL = 'none';

/** Color of a swatch, with the name that the editor's text gives it. */
export interface ColorSwatch {
    color: string;
    name: keyof Messages['colors'];
}

export const FILL_SWATCHES: ColorSwatch[] = [
    { color: '#ffffff', name: 'white' },
    { color: '#f5f5f5', name: 'gray' },
    { color: '#dae8fc', name: 'blue' },
    { color: '#d5e8d4', name: 'green' },
    { color: '#fff2cc', name: 'yellow' },
    { color: '#ffe6cc', name: 'orange' },
    { color: '#f8cecc', name: 'red' },
    { color: '#e1d5e7', name: 'purple' },
];

/** Text colors that read well on the background swatches. The first is the default ink. */
export const TEXT_COLOR_SWATCHES: ColorSwatch[] = [
    { color: '#111111', name: 'black' },
    { color: '#6b7280', name: 'gray' },
    { color: '#dc2626', name: 'red' },
    { color: '#ea580c', name: 'orange' },
    { color: '#ca8a04', name: 'yellow' },
    { color: '#16a34a', name: 'green' },
    { color: '#2563eb', name: 'blue' },
    { color: '#4338ca', name: 'indigo' },
    { color: '#9333ea', name: 'purple' },
];

/** Markers that tell how many entities take part in a relationship, as in crow's foot notation. */
export const RELATIONSHIP_MARKERS: readonly LineMarker[] = [
    'one',
    'exactly-one',
    'many',
    'zero-or-one',
    'one-or-many',
    'zero-or-many',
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
    ...RELATIONSHIP_MARKERS,
];

export const LINE_SIDES: readonly LineSide[] = ['top', 'right', 'bottom', 'left'];

/** Places of the labels of a line, along the line. */
export const LABEL_PLACES: readonly LabelPlace[] = ['start', 'middle', 'end'];
/** Size of the text of a line's labels, in pixels. */
export const LABEL_FONT_SIZE = 12;

/** Length of a marker along the line and half of its width across it, at a marker size of 100%. */
export const MARKER_DIMENSIONS: Record<Exclude<LineMarker, 'none'>, { length: number; halfWidth: number }> = {
    arrow: { length: 20, halfWidth: 10 },
    triangle: { length: 20, halfWidth: 10 },
    'hollow-triangle': { length: 20, halfWidth: 10 },
    diamond: { length: 24, halfWidth: 9 },
    'hollow-diamond': { length: 24, halfWidth: 9 },
    circle: { length: 14, halfWidth: 7 },
    'hollow-circle': { length: 14, halfWidth: 7 },
    one: { length: 7, halfWidth: 7 },
    'exactly-one': { length: 14, halfWidth: 7 },
    many: { length: 14, halfWidth: 7 },
    'zero-or-one': { length: 24, halfWidth: 7 },
    'one-or-many': { length: 18, halfWidth: 7 },
    'zero-or-many': { length: 24, halfWidth: 7 },
};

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
