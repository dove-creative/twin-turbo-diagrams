import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { getMessages } from '../src/renderer/src/i18n/messages';
import { RELATIONSHIP_MARKERS, TITLE_HEIGHT } from '../src/renderer/src/model/constants';
import { buildChildrenMap, buildNodeMap } from '../src/renderer/src/model/diagram';
import { isFigure } from '../src/renderer/src/model/figures';
import { parseDocument } from '../src/renderer/src/model/fileFormat';
import { getBottom, getCenter, getRight } from '../src/renderer/src/model/geometry';
import { getChildCellIndex, getColumnCount, getNodeName } from '../src/renderer/src/model/grid';
import type { Diagram, DiagramNode, GridCell, LineMarker } from '../src/renderer/src/model/types';
import { FILE_EXTENSION } from '../src/shared/diagramFile';

const HELP = [
    'class  도서 대출 클래스 다이어그램 읽기',
    'state  소장본 상태 다이어그램 읽기',
    'erd    도서 대출 ERD 읽기',
    'ttc    도서 대출 TTC 다이어그램을 Rack 구획과 관계로 읽기',
    'help   명령 목록 보기',
    'exit   종료',
].join('\n');

const INDENT = '    ';

/** Names of line end markers and of the kinds of boxes. The sample writes Korean, whatever the system's language. */
const { lineMarkers: MARKER_NAMES, nodeTypes: NODE_TYPE_NAMES } = getMessages('ko');

/** Reads a sample. Each sample has one page, and a page is read on its own like a separate diagram. */
function readSample(name: 'class' | 'state' | 'erd' | 'ttc'): { file: string; diagram: Diagram } {
    const file = join('samples', `${name}${FILE_EXTENSION}`);
    return { file, diagram: parseDocument(readFileSync(file, 'utf8')).pages[0].diagram };
}

/** Prints the boxes in their containment tree and the lines between boxes, without reading their meaning. */
function showStructure(sample: 'class' | 'state' | 'erd'): void {
    const { file, diagram } = readSample(sample);
    const children = buildChildrenMap(diagram);
    const paths = new Map<string, string>();

    // Keep the parent path so that boxes with the same name can be told apart.
    const printNodes = (parentId: string | null, indent: string): void => {
        for (const node of children.get(parentId) ?? []) {
            const prefix = parentId === null ? '' : `${paths.get(parentId)} / `;
            // Marks where a flow starts and ends have no text.
            const name = getNodeName(node) || NODE_TYPE_NAMES[node.type];
            paths.set(node.id, prefix + name);
            console.log(indent + name.replaceAll('\n', '\n' + indent) + describeFigure(node));
            printNodes(node.id, indent + INDENT);
        }
    };

    console.log(file);
    printNodes(null, '');
    console.log('\n상자 사이의 연결');

    for (const { start, end, startMarker, endMarker, labels } of diagram.lines) {
        if (start.nodeId === null || end.nodeId === null)
            continue;

        const isArrow = endMarker !== 'none' && !RELATIONSHIP_MARKERS.includes(endMarker);
        const connection = [
            paths.get(start.nodeId),
            labels?.start?.text,
            describeCount(startMarker),
            isArrow ? '→' : '─',
            describeCount(endMarker),
            labels?.end?.text,
            paths.get(end.nodeId),
        ].filter((part) => part !== undefined).join(' ');
        const label = labels?.middle === undefined ? '' : `: ${labels.middle.text}`;
        const marker = isArrow ? ` (${MARKER_NAMES[endMarker]})` : '';
        console.log(connection + label + marker);
    }
}

/** Shape and styles of an ellipse or a diamond, which tell what it is in an entity-relationship diagram. */
function describeFigure(node: DiagramNode): string {
    if (!isFigure(node))
        return '';

    const [cell] = node.cells;
    return formatNotes([NODE_TYPE_NAMES[node.type], ...getStyleNotes(cell), ...(cell.dashed ? ['점선'] : [])]);
}

/** How many take part in a relationship at an end of a line, without the shape of its marker. */
function describeCount(marker: LineMarker): string | undefined {
    return RELATIONSHIP_MARKERS.includes(marker) ? `[${MARKER_NAMES[marker].replace(/ \(.*\)$/, '')}]` : undefined;
}

/**
 * Reads the diagram as Rack and TTC describe it. The file only records shapes, so each meaning below comes from
 * positions: horizontal lines split Rack sections, the left and right body cells split properties from actions, and
 * the direction of an arrow tells refinement, order, and inheritance apart.
 */
function showComposition(): void {
    const { file, diagram } = readSample('ttc');
    const children = buildChildrenMap(diagram);
    const nodeMap = buildNodeMap(diagram);
    const topLevel = children.get(null) ?? [];
    const getMembers = (node: DiagramNode): DiagramNode[] => children.get(node.id) ?? [];
    // A unit is a box at the top level. Its name rows hold its own name and the names of units attached on top of it.
    const units = new Map(topLevel.filter((node) => node.type === 'box').map((node) => {
        return [node.id, { node, names: getNameCells(node, getMembers(node)) }];
    }));
    const getName = (node: DiagramNode): string => units.get(node.id)?.names.at(-1)!.text ?? getNodeName(node);

    // A Rack boundary is a free horizontal line outside every box. Sections are counted from the top.
    const isInsideBox = (x: number, y: number): boolean => diagram.nodes.some((node) => node.type === 'box'
        && x > node.x && x < getRight(node) && y > node.y && y < getBottom(node));
    const boundaries = diagram.lines
        .filter(({ start, end }) => start.nodeId === null && end.nodeId === null && start.y === end.y)
        .filter(({ start, end }) => !isInsideBox((start.x + end.x) / 2, start.y))
        .map(({ start }) => start.y)
        .sort((first, second) => first - second);
    const getSection = (node: DiagramNode): number => boundaries.filter((y) => y < getCenter(node).y).length;
    const sectionNames = boundaries.concat(Infinity).map((_, index) => {
        const label = topLevel
            .filter((node) => node.type === 'text' && getSection(node) === index)
            .sort((first, second) => first.y - second.y)[0];
        return label === undefined ? `구획 ${index + 1}` : getNodeName(label);
    });

    // A dashed name shows a unit defined elsewhere: the unit with the same name and a solid name.
    const describeName = (cell: GridCell): string => {
        const notes = getStyleNotes(cell);

        if (cell.dashed) {
            const definition = [...units.values()].find(({ names }) => {
                return !names.at(-1)!.dashed && names.at(-1)!.text === cell.text;
            });
            const place = definition === undefined ? '' : `${sectionNames[getSection(definition.node)]}의 `;
            notes.push(`점선, ${place}정의를 다시 표시`);
        }

        return cell.text + formatNotes(notes);
    };

    // A unit placed right below another box with no gap inherits from it.
    const getAttachedBase = (unit: DiagramNode): DiagramNode | undefined => [...units.values()].find(({ node }) => {
        return node !== unit && getBottom(node) === unit.y && node.x < getRight(unit) && unit.x < getRight(node);
    })?.node;
    const getPath = (node: DiagramNode): string => {
        const parent = node.parentId === null ? undefined : nodeMap.get(node.parentId);
        return parent === undefined ? getName(node) : `${getPath(parent)} / ${getName(node)}`;
    };

    console.log(file);
    console.log('위쪽 구획이 하위이고, 하위는 아래쪽의 모든 상위 구획을 사용할 수 있다.');

    sectionNames.forEach((name, index) => {
        const uppers = sectionNames.slice(index + 1);
        console.log(`\n[${index + 1}] ${name} (사용하는 구획: ${uppers.length === 0 ? '없음' : uppers.join(', ')})`);

        const sectionUnits = [...units.values()]
            .filter(({ node }) => getSection(node) === index)
            .sort((first, second) => first.node.y - second.node.y || first.node.x - second.node.x);

        for (const { node, names } of sectionUnits) {
            console.log(INDENT + describeName(names.at(-1)!));

            for (const base of names.slice(0, -1))
                console.log(`${INDENT.repeat(2)}기반: ${describeName(base)}`);

            printUnitBody(node, getMembers(node), names.length);
        }
    });

    const relations = new Map<string, string[]>([['구체화', []], ['선후·의존관계', []], ['상속', []]]);

    for (const { start, end, endMarker } of diagram.lines) {
        const source = start.nodeId === null ? undefined : nodeMap.get(start.nodeId);
        const target = end.nodeId === null ? undefined : nodeMap.get(end.nodeId);

        if (endMarker !== 'arrow' || source === undefined || target === undefined)
            continue;

        const isDownward = end.y - start.y > Math.abs(end.x - start.x);
        const isRightward = end.x - start.x > Math.abs(end.y - start.y);

        if (isDownward && target.parentId === null)
            relations.get('구체화')!.push(`${getPath(source)} ↓ ${getName(target)}`);
        else if (isRightward && source.parentId !== null && source.parentId === target.parentId)
            relations.get('선후·의존관계')!.push(`${getPath(source)} → ${getName(target)}`);
        else if (isRightward && source.parentId === null && target.parentId === null)
            relations.get('상속')!.push(`${getName(source)} → ${getName(target)} (화살표)`);
    }

    for (const { node, names } of units.values()) {
        const base = getAttachedBase(node);
        const bases = [...(base === undefined ? [] : [getName(base)]), ...names.slice(0, -1).map((cell) => cell.text)];

        for (const name of bases)
            relations.get('상속')!.push(`${name} → ${names.at(-1)!.text} (붙여 배치)`);
    }

    for (const [kind, lines] of relations) {
        console.log(`\n${kind}`);
        lines.forEach((line) => console.log(INDENT + line));
    }
}

/**
 * Name rows of a unit, from the top: rows of one cell across the unit, no higher than a title, with text and without
 * components. The last one names the unit, and the ones above it name the units that it inherits from by being
 * attached right below them. A unit without such a row is named by its first cell.
 */
function getNameCells(unit: DiagramNode, members: DiagramNode[]): GridCell[] {
    const rowEdges = [0, ...unit.rowLines, unit.height];
    const memberCells = new Set(members.map((member) => getChildCellIndex(unit, member)));
    const names: GridCell[] = [];

    for (let row = 0; row < rowEdges.length - 1; row++) {
        const cells = unit.cells.filter((cell) => cell.row === row);
        const [cell] = cells;
        const isName = cells.length === 1 && cell.rowSpan === 1 && cell.columnSpan === getColumnCount(unit)
            && rowEdges[row + 1] - rowEdges[row] <= TITLE_HEIGHT && cell.text.trim() !== ''
            && !memberCells.has(unit.cells.indexOf(cell));

        if (!isName)
            break;

        names.push(cell);
    }

    return names.length > 0 ? names : [unit.cells[0]];
}

/**
 * Prints a unit's body below its name rows. With two body cells, the left one holds properties and the right one
 * actions.
 */
function printUnitBody(unit: DiagramNode, members: DiagramNode[], firstRow: number): void {
    const bodyCells = unit.cells.filter((cell) => cell.row >= firstRow);
    const isSplit = bodyCells.filter((cell) => cell.row === firstRow).length > 1;
    const groups = new Map<string, string[]>();
    const add = (group: string, item: string): void => {
        groups.set(group, [...(groups.get(group) ?? []), item]);
    };
    const addValues = (text: string): void => {
        text.split('\n').filter((value) => value.trim() !== '').forEach((value) => add('값', value));
    };

    // Values may be written in a body cell itself or in text inside it.
    for (const cell of bodyCells)
        addValues(cell.text);

    for (const member of [...members].sort((first, second) => first.y - second.y || first.x - second.x)) {
        const label = getNodeName(member) + formatNotes(getStyleNotes(member.cells[0]));

        if (member.type === 'text')
            addValues(getNodeName(member));
        else if (!isSplit)
            add('구성', label);
        else
            add(unit.cells[getChildCellIndex(unit, member)].column === 0 ? '속성' : '동작', label);
    }

    for (const group of ['속성', '동작', '구성', '값']) {
        const items = groups.get(group);

        if (items !== undefined)
            console.log(`${INDENT.repeat(2)}${group}: ${items.join(', ')}`);
    }
}

/** Styles of a name. */
function getStyleNotes(cell: GridCell): string[] {
    const notes: string[] = [];

    if (cell.bold)
        notes.push('굵게');

    if (cell.underline)
        notes.push('밑줄');

    return notes;
}

function formatNotes(notes: string[]): string {
    return notes.length === 0 ? '' : ` (${notes.join(', ')})`;
}

function runCommand([command, ...args]: string[]): number {
    try {
        if (args.length > 0)
            throw new Error(`추가 인자를 받지 않는 명령입니다.\n${HELP}`);

        if (command === 'class' || command === 'state' || command === 'erd')
            showStructure(command);
        else if (command === 'ttc')
            showComposition();
        else if (command === 'help')
            console.log(HELP);
        else if (command !== 'exit')
            throw new Error(`알 수 없는 명령입니다.\n${HELP}`);

        return 0;
    } catch (error) {
        console.error(error instanceof Error ? error.message : error);
        return 1;
    }
}

const args = process.argv.slice(2);

if (args.length > 0) {
    process.exitCode = runCommand(args);
} else {
    const input = createInterface({ input: process.stdin, output: process.stdout, prompt: 'sample> ' });
    console.log(HELP);
    input.prompt();

    input.on('line', (line) => {
        const command = line.trim();

        if (command === 'exit') {
            input.close();
            return;
        }

        if (command !== '')
            runCommand(command.split(/\s+/));

        input.prompt();
    });
}
