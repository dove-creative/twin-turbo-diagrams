import { memo, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { joinClassNames } from '../dom';
import { FONT_SIZE, TEXT_PADDING, TRANSPARENT_FILL } from '../model/constants';
import { getAttachNode } from '../model/blockArrow';
import { getFigureOutline, isFigure } from '../model/figures';
import { createCell, getBorderSegments, getCellRect, hasGrid, isSameCell } from '../model/grid';
import { getMarkShapes, isMark } from '../model/marks';
import { hasMemo } from '../model/pages';
import { holdsText } from '../model/pictures';
import { DEFAULT_TEXT_COLOR, getTextRuns } from '../model/richText';
import { getLineHeight } from '../model/textMeasure';
import type { CellRef, DiagramNode, GridCell, Picture, Rect } from '../model/types';
import { getCellKey, getCellOffset, type GridSlide } from '../store/gridSlide';
import { usePicture } from '../store/pictureFiles';
import { LinkIcon, MemoIcon } from '../ui/icons';

export const BORDER_DASH_ARRAY = '4 3';
/** Background of a transparent cell while the user moves it. */
const MOVED_CELL_FILL = 'rgba(255, 255, 255, 0.92)';

export interface BorderLine {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    dashed: boolean;
}

interface NodeViewProps {
    node: DiagramNode;
    /** Cell whose text is being edited, which hides its label under the editor. */
    editingCell: CellRef | null;
    /** Cells of the node that are sliding to their places, if any are. */
    slide: GridSlide | null;
}

function toCssColor(fill: string): string {
    return fill === TRANSPARENT_FILL ? 'transparent' : fill;
}

/**
 * How far letters such as g reach below a line as high as their font size, as a share of that size. The highest
 * letters, which are Hangul, start just below the top of such a line.
 */
const DESCENDER_OVERHANG = 0.16;

/**
 * Lines of text that would overflow their cell come closer together, down to the font size, so that as much of the
 * text as possible stays in view. When they still do not fit, the lines that fit share the cell's height and the rest
 * stay hidden, so that no line shows in part. A line too high for the whole cell shows past its edges instead, and so
 * do the lines of a text, which has no outline to stay in. The file keeps the line spacing that the user chose.
 */
function fitLines(label: HTMLElement, lineHeight: number, fontSize: number, showsAllLines: boolean): void {
    const { style: labelStyle } = label;
    labelStyle.lineHeight = `${lineHeight}px`;
    labelStyle.maxHeight = '';
    labelStyle.overflow = '';
    labelStyle.overflowClipMargin = '';
    const container = label.parentElement;

    if (container === null)
        return;

    const style = getComputedStyle(container);
    const available = container.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const lineCount = Math.round(label.scrollHeight / lineHeight);

    if (lineCount === 0 || lineCount * lineHeight <= available + 0.5)
        return;

    const shownCount = showsAllLines
        ? lineCount
        : Math.max(1, Math.min(lineCount, Math.floor((available + 0.5) / fontSize)));
    const hidesLines = shownCount < lineCount;
    const leastHeight = hidesLines && shownCount === 1 ? fontSize * (1 + DESCENDER_OVERHANG) : fontSize;
    const fittedHeight = Math.max(leastHeight, available / shownCount);
    labelStyle.lineHeight = `${fittedHeight}px`;
    labelStyle.maxHeight = `${fittedHeight * shownCount}px`;

    // The clip that hides the other lines leaves the ends of letters below the last line in view, but no part of the
    // next line.
    if (hidesLines) {
        const spread = (fittedHeight - fontSize) / 2;
        labelStyle.overflow = 'clip';
        labelStyle.overflowClipMargin = `${Math.max(0, Math.min(DESCENDER_OVERHANG * fontSize - spread, spread))}px`;
    }
}

interface CellLabelProps {
    cell: GridCell;
    isEditing: boolean;
    /** Whether lines that do not fit show past the edges instead of staying hidden. */
    showsAllLines: boolean;
}

function CellLabel({ cell, isEditing, showsAllLines }: CellLabelProps) {
    const labelRef = useRef<HTMLSpanElement>(null);

    // Every change of the text or of the cell's size may change how the lines fit.
    useLayoutEffect(() => fitLines(labelRef.current!, getLineHeight(cell), cell.fontSize, showsAllLines));

    return (
        <span
            ref={labelRef}
            className={joinClassNames(
                'node-label',
                `align-${cell.align}`,
                `valign-${cell.verticalAlign}`,
                isEditing && 'is-hidden',
            )}
            style={cell.fontSize === FONT_SIZE ? undefined : { fontSize: cell.fontSize }}
        >
            {getTextRuns(cell).map((run, index) => (
                <span
                    key={index}
                    className={joinClassNames(run.bold && 'is-bold', run.italic && 'is-italic',
                        run.underline && 'is-underlined') || undefined}
                    style={run.color === DEFAULT_TEXT_COLOR ? undefined : { color: run.color }}
                >
                    {run.text}
                </span>
            ))}
        </span>
    );
}

/** Picture of a cell or an image, or the path of its file while the file is missing. */
function CellPicture({ path, fit }: Picture) {
    const picture = usePicture(path);

    switch (picture.status) {
        case 'loading':
            return null;

        case 'missing':
            return <span className="missing-picture">{path}</span>;

        case 'ready':
            return (
                <img
                    className={joinClassNames('cell-picture', fit === 'cover' && 'is-cover')}
                    src={picture.url}
                    alt=""
                    draggable={false}
                />
            );
    }
}

/** Box of a cell, relative to the inner edge of the node's border, which is one pixel wide. */
export function getCellBox(node: DiagramNode, cell: GridCell): Rect {
    const columns = [0, ...node.columnLines, node.width];
    const rows = [0, ...node.rowLines, node.height];

    const left = Math.max(0, columns[cell.column] - 1);
    const top = Math.max(0, rows[cell.row] - 1);
    const right = Math.min(node.width - 2, columns[cell.column + cell.columnSpan] - 1);
    const bottom = Math.min(node.height - 2, rows[cell.row + cell.rowSpan] - 1);

    return { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

/** Places a cell inside the node's border. The border lines are drawn over the cells. */
function getCellStyle(node: DiagramNode, cell: GridCell): CSSProperties {
    const box = getCellBox(node, cell);
    return {
        left: box.x,
        top: box.y,
        width: box.width,
        height: box.height,
        background: toCssColor(cell.fill),
    };
}

/** Places a sliding cell where it shows. A moved cell hides the cells that it passes over. */
function getSlidCellStyle(node: DiagramNode, cell: GridCell, slide: GridSlide): CSSProperties {
    const { x, y } = getCellOffset(slide, cell);
    const isSeeThrough = cell.fill === TRANSPARENT_FILL && slide.movedCells.has(getCellKey(cell));
    return {
        ...getCellStyle(node, cell),
        ...(isSeeThrough ? { background: MOVED_CELL_FILL } : {}),
        transform: x === 0 && y === 0 ? undefined : `translate(${x}px, ${y}px)`,
    };
}

/** Middle of a line of one pixel, just inside the cell before it. */
function toPixel(offset: number): number {
    return offset === 0 ? 0.5 : offset - 0.5;
}

/**
 * Border of a box and the lines between its cells, relative to the node. Each line is one pixel wide and lies just
 * inside the cell before it, as the node's own right and bottom border lie inside the node.
 */
export function getBorderLines(node: DiagramNode): BorderLine[] {
    return getBorderSegments(node).map((segment) => {
        const position = toPixel(segment.offset);
        const isColumn = segment.axis === 'column';
        return {
            x1: isColumn ? position : segment.from,
            y1: isColumn ? segment.from : position,
            x2: isColumn ? position : segment.to,
            y2: isColumn ? segment.to : position,
            dashed: segment.dashed,
        };
    });
}

/** Lines around one cell, relative to its box. In its place, they lie on those of the node's border. */
function getCellLines(node: DiagramNode, cell: GridCell): BorderLine[] {
    const box = getCellBox(node, cell);
    const rect = getCellRect(node, cell);
    const left = rect.x - node.x;
    const top = rect.y - node.y;
    const [x1, x2] = [left - box.x, left + rect.width - box.x];
    const [y1, y2] = [top - box.y, top + rect.height - box.y];
    const { dashed } = cell;

    return [
        ...[left, left + rect.width].map((x) => ({ x1: toPixel(x) - box.x, y1, x2: toPixel(x) - box.x, y2, dashed })),
        ...[top, top + rect.height].map((y) => ({ x1, y1: toPixel(y) - box.y, x2, y2: toPixel(y) - box.y, dashed })),
    ];
}

/** While cells slide, each of them takes its lines along, and only the outline of the node stays. */
function getOutlineLines(node: DiagramNode): BorderLine[] {
    return getBorderLines({ ...node, columnLines: [], rowLines: [], cells: [createCell(0, 0)] })
        .map((line) => ({ ...line, dashed: node.cells.every((cell) => cell.dashed) }));
}

function BorderLines({ width, height, lines }: { width: number; height: number; lines: BorderLine[] }) {
    return (
        <svg className="node-border" width={width} height={height} aria-hidden="true">
            {lines.map(({ dashed, ...ends }) => (
                <line
                    key={`${ends.x1},${ends.y1},${ends.x2},${ends.y2}`}
                    strokeDasharray={dashed ? BORDER_DASH_ARRAY : undefined}
                    {...ends}
                />
            ))}
        </svg>
    );
}

/** Background and border of a figure, which its text shows over. */
function FigureShape({ node }: { node: DiagramNode }) {
    const { tag: Shape, attributes } = getFigureOutline(node);
    const [{ fill, dashed }] = node.cells;

    return (
        <svg className="node-border" width={node.width} height={node.height} aria-hidden="true">
            <Shape
                className="figure-shape"
                fill={toCssColor(fill)}
                strokeDasharray={dashed ? BORDER_DASH_ARRAY : undefined}
                {...attributes}
            />
        </svg>
    );
}

function MarkShapes({ node }: { node: DiagramNode }) {
    return (
        <svg className="node-border" width={node.width} height={node.height} aria-hidden="true">
            {getMarkShapes(node).map(({ tag: Shape, attributes, isFilled }, index) => (
                <Shape key={index} className={isFilled ? 'mark-solid' : 'mark-outline'} {...attributes} />
            ))}
        </svg>
    );
}

/** Padding that keeps the text of an arrow at a right angle within its shaft. */
function getShaftPadding(node: DiagramNode): CSSProperties {
    const shaft = getAttachNode(node);
    return { paddingInline: shaft.x - node.x + TEXT_PADDING, paddingBlock: shaft.y - node.y };
}

export const NodeView = memo(function NodeView({ node, editingCell, slide }: NodeViewProps) {
    const isGrid = hasGrid(node);
    const style: CSSProperties = {
        left: node.x,
        top: node.y,
        width: node.width,
        height: node.height,
        background: isGrid || isFigure(node) ? 'transparent' : toCssColor(node.cells[0].fill),
        ...(node.type === 'arrow' ? getShaftPadding(node) : {}),
    };
    const isEditing = (cell: GridCell): boolean => editingCell !== null && isSameCell(cell, editingCell);
    const showsMemoIcon = hasMemo(node);

    return (
        <div
            className={joinClassNames(
                'node',
                `node-${node.type}`,
                isGrid && 'has-grid',
                node.type === 'text' && node.cells[0].dashed && 'is-dashed',
            )}
            style={style}
            // Pointing at the node shows its summary, or the detail when it has no summary.
            title={(node.summary || node.detail) || undefined}
        >
            {isGrid && node.cells.map((cell) => (
                <div
                    key={`${cell.row}-${cell.column}`}
                    className={joinClassNames('node-cell', slide?.movedCells.has(getCellKey(cell)) && 'is-moved',
                        slide?.isHeld && 'is-held')}
                    style={slide === null ? getCellStyle(node, cell) : getSlidCellStyle(node, cell, slide)}
                >
                    {cell.picture !== undefined && <CellPicture {...cell.picture} />}
                    <CellLabel cell={cell} isEditing={isEditing(cell)} showsAllLines={false} />
                    {slide !== null && <BorderLines {...getCellBox(node, cell)} lines={getCellLines(node, cell)} />}
                </div>
            ))}
            {isFigure(node) && <FigureShape node={node} />}
            {!isGrid && node.cells[0].picture !== undefined && <CellPicture {...node.cells[0].picture} />}
            {!isGrid && holdsText(node) && (
                <CellLabel
                    cell={node.cells[0]}
                    isEditing={isEditing(node.cells[0])}
                    showsAllLines={node.type === 'text'}
                />
            )}
            {isMark(node) && <MarkShapes node={node} />}
            {node.type === 'box' && (
                <BorderLines
                    width={node.width}
                    height={node.height}
                    lines={slide === null ? getBorderLines(node) : getOutlineLines(node)}
                />
            )}
            {(showsMemoIcon || node.link !== '') && (
                <span className="node-badges">
                    {showsMemoIcon && <MemoIcon size={10} />}
                    {node.link !== '' && <LinkIcon size={10} />}
                </span>
            )}
        </div>
    );
});
