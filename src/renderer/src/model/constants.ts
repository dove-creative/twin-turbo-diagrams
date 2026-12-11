import type { NodeType } from './types';

export const GRID_SIZE = 10;
export const TITLE_HEIGHT = 30;
export const MIN_NODE_SIZE = 20;

export const FONT_SIZE = 14;
export const LINE_HEIGHT = 20;
export const FONT_FAMILY = '"Segoe UI", "Malgun Gothic", sans-serif';
export const TEXT_PADDING = 4;

export const DEFAULT_NODE_SIZES: Record<NodeType, { width: number; height: number }> = {
    'titled-box': { width: 200, height: 120 },
    box: { width: 120, height: 40 },
    text: { width: 60, height: LINE_HEIGHT + TEXT_PADDING * 2 },
};

export const DEFAULT_NODE_TEXTS: Record<NodeType, string> = {
    'titled-box': '제목',
    box: '상자',
    text: '텍스트',
};

export const NODE_TYPE_LABELS: Record<NodeType, string> = {
    'titled-box': '제목 상자',
    box: '상자',
    text: '텍스트',
};

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;
