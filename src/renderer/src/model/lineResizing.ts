import { GRID_SIZE } from './constants';
import { buildNodeMap } from './diagram';
import { snapToGrid } from './geometry';
import { routeLine } from './routing';
import type { Diagram, DiagramLine, Point } from './types';

// Several selected lines change length together, as several selected boxes change size together: the ends that point the
// same way move by the same amount along the lines.

export type LineEndKey = 'start' | 'end';

/** Free end of a horizontal or vertical line that moves along the line. */
interface MovableEnd {
    lineId: string;
    which: LineEndKey;
    /** Where the end is along the line. */
    position: number;
    /** Where the other end of the line is. */
    otherPosition: number;
}

export interface LineResize {
    /** Axis that the lines run along, which their ends stay on. */
    axis: 'x' | 'y';
    /** Direction along the axis in which the lines get longer. */
    direction: 1 | -1;
    /** Where the dragged end is along the axis. */
    position: number;
    ends: MovableEnd[];
}

/** Axis and ends of a line whose route is a single horizontal or vertical stretch, or `null` for any other line. */
function getStretch(route: Point[]): { axis: 'x' | 'y'; start: number; end: number } | null {
    const first = route[0];
    const last = route[route.length - 1];

    for (const [axis, across] of [['x', 'y'], ['y', 'x']] as const) {
        if (route.every((point) => Math.abs(point[across] - first[across]) < 0.001) && first[axis] !== last[axis])
            return { axis, start: first[axis], end: last[axis] };
    }

    return null;
}

/**
 * The ends that move with a dragged line end, or `null` when it moves alone. They are the free ends of the selected lines
 * that run along the same axis, on the side of the dragged end whichever way each line was drawn.
 */
export function getLineResize(
    diagram: Diagram,
    selectedLineIds: readonly string[],
    lineId: string,
    which: LineEndKey,
): LineResize | null {
    const dragged = diagram.lines.find((line) => line.id === lineId);

    if (selectedLineIds.length < 2 || dragged === undefined || dragged[which].nodeId !== null)
        return null;

    const nodeMap = buildNodeMap(diagram);
    const stretch = getStretch(routeLine(dragged, nodeMap));

    if (stretch === null)
        return null;

    const { axis } = stretch;
    const position = stretch[which];
    const direction = position > stretch[which === 'end' ? 'start' : 'end'] ? 1 : -1;
    const selectedIds = new Set(selectedLineIds);

    const getMovableEnd = (line: DiagramLine): MovableEnd | null => {
        const other = getStretch(routeLine(line, nodeMap));

        if (other === null || other.axis !== axis)
            return null;

        const key: LineEndKey = Math.sign(other.end - other.start) === direction ? 'end' : 'start';
        return line[key].nodeId !== null
            ? null
            : {
                lineId: line.id,
                which: key,
                position: other[key],
                otherPosition: other[key === 'end' ? 'start' : 'end'],
            };
    };

    const ends = diagram.lines
        .filter((line) => selectedIds.has(line.id))
        .map(getMovableEnd)
        .filter((end) => end !== null);
    return ends.length < 2 ? null : { axis, direction, position, ends };
}

/**
 * Moves the ends by as much as the dragged end moves to reach the grid step at `point`. A line stops at the length of one
 * grid step, or at its own length when that is shorter, while the others go on.
 */
export function resizeLines(diagram: Diagram, resize: LineResize, point: Point): Diagram {
    const { axis, direction, position, ends } = resize;
    const moved = snapToGrid(point[axis]) - position;

    if (moved === 0)
        return diagram;

    const endMap = new Map(ends.map((end) => [end.lineId, end]));
    return {
        ...diagram,
        lines: diagram.lines.map((line) => {
            const end = endMap.get(line.id);

            if (end === undefined)
                return line;

            const length = Math.abs(end.position - end.otherPosition);
            const nextLength = Math.max(length + moved * direction, Math.min(length, GRID_SIZE));

            if (nextLength === length)
                return line;

            // A line end that moves gives up the route the user shaped.
            return {
                ...line,
                [end.which]: { ...line[end.which], [axis]: end.otherPosition + nextLength * direction },
                manualRoute: undefined,
            };
        }),
    };
}
