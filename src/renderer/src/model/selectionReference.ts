import { NODE_TYPE_LABELS } from './constants';
import { getCellIndexesInRange, getNodeName, type CellRange } from './grid';
import type { Diagram, DiagramNode } from './types';

// Text that tells an agent which shapes the user copied. It names the file and page to open, and the ids that find
// each shape there, since ids are unique only within a page.

/** Line above and below the text, which sets it apart from the rest of a chat message. */
const REFERENCE_RULE = '-'.repeat(30);

/** Selected shapes of a page, and the file that holds the page. */
export interface SelectionSource {
    /** Path of the saved document, or `null` while it has no .ttd file. */
    filePath: string | null;
    page: { id: string; name: string };
    diagram: Diagram;
    nodeIds: readonly string[];
    lineIds: readonly string[];
    /** Selected cells of the only selected node. */
    cellRange?: CellRange;
}

/** Name of a node on one line: the text of its first cell with text, or its type and id. */
export function describeNode(node: DiagramNode): string {
    const text = collapseSpaces(getNodeName(node));
    return text === '' ? `${NODE_TYPE_LABELS[node.type]} ${node.id}` : text;
}

/**
 * Lists the selected nodes and lines in document order, under the file and page that hold them, between two rules.
 * The text ends with a list item, so that Markdown reads the closing rule as a rule rather than a heading underline.
 */
export function describeSelection(source: SelectionSource): string {
    const { filePath, page, diagram, cellRange } = source;
    const nodeIds = new Set(source.nodeIds);
    const lineIds = new Set(source.lineIds);
    const nodeMap = new Map(diagram.nodes.map((node) => [node.id, node]));
    const nodes = diagram.nodes.filter((node) => nodeIds.has(node.id));
    const lines = diagram.lines.filter((line) => lineIds.has(line.id));
    const describeEnd = (nodeId: string | null): string => {
        const node = nodeId === null ? undefined : nodeMap.get(nodeId);
        return node === undefined ? '연결 안 됨' : describeNode(node);
    };
    const text = [
        REFERENCE_RULE,
        'Twin Turbo Diagrams 선택 항목',
        `파일: ${filePath ?? '저장하지 않은 새 문서 (에이전트가 읽으려면 먼저 저장해야 합니다)'}`,
        `페이지: ${page.name} (id: ${page.id})`,
    ];

    if (nodes.length > 0)
        text.push('', `상자 ${nodes.length}개`);

    for (const node of nodes) {
        // The parent tells apart boxes of the same name, and the type marks what is no box.
        const parent = node.parentId === null ? undefined : nodeMap.get(node.parentId);
        const details = [
            ...(node.type === 'box' ? [] : [NODE_TYPE_LABELS[node.type]]),
            `id: ${node.id}`,
            ...(parent === undefined ? [] : [`부모: ${describeNode(parent)}`]),
        ];
        text.push(`- ${describeNode(node)} (${details.join(', ')})`);

        if (cellRange === undefined || nodes.length !== 1)
            continue;

        for (const index of getCellIndexesInRange(node, cellRange)) {
            const cell = node.cells[index];
            text.push(`  - 칸 [${cell.row}, ${cell.column}]: ${collapseSpaces(cell.text) || '(빈 칸)'}`);
        }
    }

    if (lines.length > 0)
        text.push('', `선 ${lines.length}개`);

    for (const line of lines)
        text.push(`- id ${line.id}: ${describeEnd(line.start.nodeId)} → ${describeEnd(line.end.nodeId)}`);

    text.push(REFERENCE_RULE);
    return text.join('\n');
}

function collapseSpaces(text: string): string {
    return text.replace(/\s+/g, ' ').trim();
}
