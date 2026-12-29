import { create } from 'zustand';
import { findCellIndex, getCellRect, getColumnEdges, getRowEdges } from '../model/grid';
import { getMovedCells, type GridAxis, type MovableLines } from '../model/gridEditing';
import type { CellRef, DiagramNode, Point } from '../model/types';

// Rows and columns that change places slide there on the screen, and those that the pointer drags follow it. Only the
// view moves: the diagram holds the new places at once, and the offsets here tell how far each cell still is from its
// own.

/** Cells of a box on their way to their places. */
export interface GridSlide {
    /** The box as the diagram holds it. Once the diagram holds another version of it, the slide is over. */
    node: DiagramNode;
    axis: GridAxis;
    /** Distances along the axis from the places of the cells to where they show. Other cells are in their places. */
    offsets: ReadonlyMap<string, number>;
    /** Cells of the rows or columns that the user moves, which show above the others. */
    movedCells: ReadonlySet<string>;
    /** Whether the pointer still holds the moved rows or columns. */
    isHeld: boolean;
}

/** A box with the moved rows or columns at an index. */
export interface GridPlacement {
    node: DiagramNode;
    index: number;
}

/** Time in milliseconds in which a sliding cell covers about two thirds of the way that is left. */
const SLIDE_TIME = 50;
/** Distance from its place at which a cell stops sliding. */
const SLIDE_END_DISTANCE = 0.5;

export const useGridSlide = create<{ slide: GridSlide | null }>(() => ({ slide: null }));

export function getCellKey({ row, column }: CellRef): string {
    return `${row}-${column}`;
}

/** Where a cell shows, from its place. */
export function getCellOffset(slide: GridSlide, cell: CellRef): Point {
    const offset = slide.offsets.get(getCellKey(cell)) ?? 0;
    return slide.axis === 'column' ? { x: offset, y: 0 } : { x: 0, y: offset };
}

/**
 * Lets the cells of a box slide from one placement of its rows or columns to another. Cells that were still sliding go
 * on from where they show. `base` is the box before the move that `lines` tells of, and `dragged` how far the pointer
 * has dragged the lines from there while it holds them. Held lines follow the pointer as far as the ends of the box.
 */
export function slideGridLines(
    base: DiagramNode,
    lines: MovableLines,
    from: GridPlacement,
    to: GridPlacement,
    dragged: number | null = null,
): void {
    const { axis, start, end } = lines;
    const isColumn = axis === 'column';
    const { slide } = useGridSlide.getState();
    const getPlace = (node: DiagramNode, cell: CellRef): number => {
        const rect = getCellRect(node, node.cells[findCellIndex(node, cell)]);
        return isColumn ? rect.x : rect.y;
    };
    const earlier = slide !== null && slide.node === from.node && slide.axis === axis ? slide.offsets : null;
    const fromCells = getMovedCells(base, lines, from.index);
    const toCells = getMovedCells(base, lines, to.index);
    const offsets = new Map<string, number>();
    const movedCells = new Set<string>();
    let movedPlace = Infinity;

    for (const [index, cell] of base.cells.entries()) {
        const [first, span] = isColumn ? [cell.column, cell.columnSpan] : [cell.row, cell.rowSpan];
        const key = getCellKey(toCells[index]);
        const place = getPlace(to.node, toCells[index]);
        const shown = getPlace(from.node, fromCells[index]) + (earlier?.get(getCellKey(fromCells[index])) ?? 0);

        if (shown !== place)
            offsets.set(key, shown - place);

        if (first >= start && first + span <= end) {
            movedCells.add(key);
            movedPlace = Math.min(movedPlace, place);
        }
    }

    if (dragged !== null) {
        const edges = isColumn ? getColumnEdges(base) : getRowEdges(base);
        const shownEdges = isColumn ? getColumnEdges(to.node) : getRowEdges(to.node);
        const lastPlace = shownEdges[shownEdges.length - 1] - (edges[end] - edges[start]);
        const place = Math.min(lastPlace, Math.max(shownEdges[0], edges[start] + dragged));

        for (const key of movedCells)
            offsets.set(key, place - movedPlace);
    }

    useGridSlide.setState({ slide: { node: to.node, axis, offsets, movedCells, isHeld: dragged !== null } });
    startSliding();
}

/** Lets the rows or columns that the pointer held slide to their places. */
export function releaseGridLines(): void {
    const { slide } = useGridSlide.getState();

    if (slide === null)
        return;

    useGridSlide.setState({ slide: { ...slide, isHeld: false } });
    startSliding();
}

/** The slide some milliseconds later, or `null` once every cell is in its place. Held cells stay at the pointer. */
export function advanceSlide(slide: GridSlide, elapsed: number): GridSlide | null {
    const rest = Math.exp(-elapsed / SLIDE_TIME);
    const offsets = new Map<string, number>();

    for (const [key, offset] of slide.offsets) {
        const isHeld = slide.isHeld && slide.movedCells.has(key);
        const next = isHeld ? offset : offset * rest;

        if (isHeld || Math.abs(next) >= SLIDE_END_DISTANCE)
            offsets.set(key, next);
    }

    return offsets.size === 0 && !slide.isHeld ? null : { ...slide, offsets };
}

let frameId: number | null = null;

function startSliding(): void {
    if (frameId !== null)
        return;

    let lastTime = performance.now();

    const step = (time: number): void => {
        const { slide } = useGridSlide.getState();
        frameId = null;

        if (slide === null)
            return;

        // Systems set to reduce motion show the cells in their places at once.
        const isReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const elapsed = isReduced ? Infinity : Math.max(0, time - lastTime);
        const next = advanceSlide(slide, elapsed);
        lastTime = time;
        useGridSlide.setState({ slide: next });

        // Held cells move with the pointer, which starts the slide again.
        if (next !== null && [...next.offsets.keys()].some((key) => !next.isHeld || !next.movedCells.has(key)))
            frameId = requestAnimationFrame(step);
    };

    frameId = requestAnimationFrame(step);
}
