import { memo, type CSSProperties } from 'react';
import { joinClassNames } from '../dom';
import { TRANSPARENT_FILL } from '../model/constants';
import { getBorderSegments, hasGrid, isSameCell } from '../model/grid';
import type { CellRef, DiagramNode, GridCell } from '../model/types';
import { LinkIcon, MemoIcon } from '../ui/icons';

interface NodeViewProps {
    node: DiagramNode;
    /** Cell whose text is being edited, which hides its label under the editor. */
    editingCell: CellRef | null;
}

function toCssColor(fill: string): string {
    return fill === TRANSPARENT_FILL ? 'transparent' : fill;
}

function CellLabel({ cell, isEditing }: { cell: GridCell; isEditing: boolean }) {
    return (
        <span
            className={joinClassNames(
                'node-label',
                cell.bold && 'is-bold',
                cell.underline && 'is-underlined',
                isEditing && 'is-hidden',
            )}
        >
            {cell.text}
        </span>
    );
}

/** Places a cell inside the node's border. The border lines are drawn over the cells. */
function getCellStyle(node: DiagramNode, cell: GridCell): CSSProperties {
    const columns = [0, ...node.columnLines, node.width];
    const rows = [0, ...node.rowLines, node.height];

    // Offsets inside the border, which is one pixel wide.
    const left = Math.max(0, columns[cell.column] - 1);
    const top = Math.max(0, rows[cell.row] - 1);
    const right = Math.min(node.width - 2, columns[cell.column + cell.columnSpan] - 1);
    const bottom = Math.min(node.height - 2, rows[cell.row + cell.rowSpan] - 1);

    return {
        left,
        top,
        width: Math.max(0, right - left),
        height: Math.max(0, bottom - top),
        background: toCssColor(cell.fill),
    };
}

/**
 * Draws the border and the lines between cells. Each line is one pixel wide and lies just inside the cell before it,
 * as the node's own right and bottom border lie inside the node.
 */
function NodeBorder({ node }: { node: DiagramNode }) {
    const toPixel = (offset: number): number => (offset === 0 ? 0.5 : offset - 0.5);

    return (
        <svg className="node-border" width={node.width} height={node.height} aria-hidden="true">
            {getBorderSegments(node).map((segment) => {
                const position = toPixel(segment.offset);
                const isColumn = segment.axis === 'column';
                return (
                    <line
                        key={`${segment.axis}-${segment.offset}-${segment.from}`}
                        className={segment.dashed ? 'is-dashed' : undefined}
                        x1={isColumn ? position : segment.from}
                        y1={isColumn ? segment.from : position}
                        x2={isColumn ? position : segment.to}
                        y2={isColumn ? segment.to : position}
                    />
                );
            })}
        </svg>
    );
}

export const NodeView = memo(function NodeView({ node, editingCell }: NodeViewProps) {
    const isGrid = hasGrid(node);
    const style: CSSProperties = {
        left: node.x,
        top: node.y,
        width: node.width,
        height: node.height,
        background: isGrid ? 'transparent' : toCssColor(node.cells[0].fill),
    };
    const isEditing = (cell: GridCell): boolean => editingCell !== null && isSameCell(cell, editingCell);

    return (
        <div
            className={joinClassNames(
                'node',
                `node-${node.type}`,
                isGrid && 'has-grid',
                node.type === 'text' && node.cells[0].dashed && 'is-dashed',
            )}
            style={style}
            title={node.memo === '' ? undefined : node.memo}
        >
            {isGrid
                ? node.cells.map((cell) => (
                    <div key={`${cell.row}-${cell.column}`} className="node-cell" style={getCellStyle(node, cell)}>
                        <CellLabel cell={cell} isEditing={isEditing(cell)} />
                    </div>
                ))
                : <CellLabel cell={node.cells[0]} isEditing={isEditing(node.cells[0])} />}
            {node.type === 'box' && <NodeBorder node={node} />}
            {(node.memo !== '' || node.link !== '') && (
                <span className="node-badges">
                    {node.memo !== '' && <MemoIcon size={10} />}
                    {node.link !== '' && <LinkIcon size={10} />}
                </span>
            )}
        </div>
    );
});
