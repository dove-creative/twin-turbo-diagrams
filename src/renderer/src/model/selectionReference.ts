import { getMessages } from '../i18n/messages';
import { LABEL_PLACES } from './constants';
import { getCellIndexesInRange, getNodeName, type CellRange } from './grid';
import { getPictureName } from './pictures';
import type { Diagram, DiagramLine, DiagramNode } from './types';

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

/** Name of a node on one line: the text of its first cell with text, the file of an image, or its type and id. */
export function describeNode(node: DiagramNode): string {
    const [{ picture }] = node.cells;
    const text = node.type === 'image' && picture !== undefined
        ? getPictureName(picture)
        : collapseSpaces(getNodeName(node));
    return text === '' ? `${getMessages().nodeTypes[node.type]} ${node.id}` : text;
}

/** Names of the nodes at both ends of a line. */
export function describeLine(line: DiagramLine, nodeMap: ReadonlyMap<string, DiagramNode>): string {
    const describeEnd = (nodeId: string | null): string => {
        const node = nodeId === null ? undefined : nodeMap.get(nodeId);
        return node === undefined ? getMessages().common.notConnected : describeNode(node);
    };
    return `${describeEnd(line.start.nodeId)} → ${describeEnd(line.end.nodeId)}`;
}

/**
 * Lists the selected nodes and lines in document order, under the file and page that hold them, between two rules.
 * The text ends with a list item, so that Markdown reads the closing rule as a rule rather than a heading underline.
 */
export function describeSelection(source: SelectionSource): string {
    const { filePath, page, diagram, cellRange } = source;
    const messages = getMessages();
    const reference = messages.selectionReference;
    const nodeIds = new Set(source.nodeIds);
    const lineIds = new Set(source.lineIds);
    const nodeMap = new Map(diagram.nodes.map((node) => [node.id, node]));
    const nodes = diagram.nodes.filter((node) => nodeIds.has(node.id));
    const lines = diagram.lines.filter((line) => lineIds.has(line.id));
    const text = [
        REFERENCE_RULE,
        reference.title,
        reference.file(filePath ?? reference.unsavedFile),
        reference.page(page.name, page.id),
    ];

    if (nodes.length > 0)
        text.push('', reference.boxCount(nodes.length));

    for (const node of nodes) {
        // The parent tells apart boxes of the same name, and the type marks what is no box.
        const parent = node.parentId === null ? undefined : nodeMap.get(node.parentId);
        const details = [
            ...(node.type === 'box' ? [] : [messages.nodeTypes[node.type]]),
            `id: ${node.id}`,
            ...(parent === undefined ? [] : [reference.parent(describeNode(parent))]),
        ];
        text.push(`- ${describeNode(node)} (${details.join(', ')})`);

        if (cellRange === undefined || nodes.length !== 1)
            continue;

        for (const index of getCellIndexesInRange(node, cellRange)) {
            const cell = node.cells[index];
            const content = [
                collapseSpaces(cell.text),
                cell.picture === undefined ? '' : reference.picture(cell.picture.path),
            ].filter((part) => part !== '').join(', ');
            text.push(`  - ${reference.cell(cell.row, cell.column, content || reference.emptyCell)}`);
        }
    }

    if (lines.length > 0)
        text.push('', reference.lineCount(lines.length));

    for (const line of lines) {
        const labels = LABEL_PLACES.flatMap((place) => {
            const label = collapseSpaces(line.labels?.[place]?.text ?? '');
            return label === '' ? [] : [`${messages.lineLabels[place]}: ${label}`];
        });
        text.push(`- id ${line.id}: ${describeLine(line, nodeMap)}`
            + (labels.length === 0 ? '' : ` (${labels.join(', ')})`));
    }

    text.push(REFERENCE_RULE);
    return text.join('\n');
}

function collapseSpaces(text: string): string {
    return text.replace(/\s+/g, ' ').trim();
}
