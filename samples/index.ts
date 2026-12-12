import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { LINE_MARKER_LABELS } from '../src/renderer/src/model/constants';
import { buildChildrenMap, buildNodeMap } from '../src/renderer/src/model/diagram';
import { parseDiagram } from '../src/renderer/src/model/fileFormat';
import { getBottom, getCenter, getRight } from '../src/renderer/src/model/geometry';
import type { Diagram, DiagramNode } from '../src/renderer/src/model/types';
import { FILE_EXTENSION } from '../src/shared/diagramFile';

const HELP = [
    'class  도서 대출 클래스 다이어그램 읽기',
    'ttc    도서 대출 TTC 다이어그램을 Rack 구획과 관계로 읽기',
    'help   명령 목록 보기',
    'exit   종료',
].join('\n');

const INDENT = '    ';

function readSample(name: 'class' | 'ttc'): { file: string; diagram: Diagram } {
    const file = join('samples', `${name}${FILE_EXTENSION}`);
    return { file, diagram: parseDiagram(readFileSync(file, 'utf8')) };
}

/** Prints the boxes in their containment tree and the lines between boxes, without reading their meaning. */
function showStructure(): void {
    const { file, diagram } = readSample('class');
    const children = buildChildrenMap(diagram);
    const paths = new Map<string, string>();

    // Keep the parent path so that boxes with the same name can be told apart.
    const printNodes = (parentId: string | null, indent: string): void => {
        for (const node of children.get(parentId) ?? []) {
            // Standalone labels such as UML multiplicities need their canvas positions.
            if (parentId === null && node.type === 'text')
                continue;

            const prefix = parentId === null ? '' : `${paths.get(parentId)} / `;
            paths.set(node.id, prefix + node.text);
            console.log(indent + node.text.replaceAll('\n', '\n' + indent));
            printNodes(node.id, indent + INDENT);
        }
    };

    console.log(file);
    printNodes(null, '');
    console.log('\n상자 사이의 연결');

    for (const { start, end, endMarker } of diagram.lines) {
        if (start.nodeId === null || end.nodeId === null)
            continue;

        const symbol = endMarker === 'none' ? '─' : '→';
        const marker = endMarker === 'none' ? '' : ` (${LINE_MARKER_LABELS[endMarker]})`;
        console.log(`${paths.get(start.nodeId)} ${symbol} ${paths.get(end.nodeId)}${marker}`);
    }
}

/**
 * Reads the diagram as Rack and TTC describe it. The file only records shapes, so each meaning below comes from
 * positions: horizontal lines split Rack sections, the divider splits properties from actions, and the direction of
 * an arrow tells refinement, order, and inheritance apart.
 */
function showComposition(): void {
    const { file, diagram } = readSample('ttc');
    const children = buildChildrenMap(diagram);
    const nodeMap = buildNodeMap(diagram);
    const topLevel = children.get(null) ?? [];
    const units = topLevel.filter((node) => node.type === 'titled-box');

    // A Rack boundary is a free horizontal line outside every box. Sections are counted from the top.
    const isInsideBox = (x: number, y: number): boolean => diagram.nodes.some((node) => node.type !== 'text'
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
        return label?.text ?? `구획 ${index + 1}`;
    });

    // A unit placed right below another with no gap inherits from it.
    const getAttachedBase = (unit: DiagramNode): DiagramNode | undefined => units.find((other) => other !== unit
        && getBottom(other) === unit.y && other.x < getRight(unit) && unit.x < getRight(other));
    const getPath = (node: DiagramNode): string => {
        const parent = node.parentId === null ? undefined : nodeMap.get(node.parentId);
        return parent === undefined ? node.text : `${getPath(parent)} / ${node.text}`;
    };

    console.log(file);
    console.log('위쪽 구획이 하위이고, 하위는 아래쪽의 모든 상위 구획을 사용할 수 있다.');

    sectionNames.forEach((name, index) => {
        const uppers = sectionNames.slice(index + 1);
        console.log(`\n[${index + 1}] ${name} (사용하는 구획: ${uppers.length === 0 ? '없음' : uppers.join(', ')})`);

        const sectionUnits = units
            .filter((unit) => getSection(unit) === index)
            .sort((first, second) => first.y - second.y || first.x - second.x);

        for (const unit of sectionUnits) {
            const notes = getStyleNotes(unit);

            if (unit.dashed) {
                const definition = units.find((other) => !other.dashed && other.text === unit.text);
                const place = definition === undefined ? '' : `${sectionNames[getSection(definition)]}의 `;
                notes.push(`점선, ${place}정의를 다시 표시`);
            }

            console.log(INDENT + unit.text + formatNotes(notes));
            printUnitBody(unit, children.get(unit.id) ?? []);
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
            relations.get('구체화')!.push(`${getPath(source)} ↓ ${target.text}`);
        else if (isRightward && source.parentId !== null && source.parentId === target.parentId)
            relations.get('선후·의존관계')!.push(`${getPath(source)} → ${target.text}`);
        else if (isRightward && source.parentId === null && target.parentId === null)
            relations.get('상속')!.push(`${source.text} → ${target.text} (화살표)`);
    }

    for (const unit of units) {
        const base = getAttachedBase(unit);

        if (base !== undefined)
            relations.get('상속')!.push(`${base.text} → ${unit.text} (붙여 배치)`);
    }

    for (const [kind, lines] of relations) {
        console.log(`\n${kind}`);
        lines.forEach((line) => console.log(INDENT + line));
    }
}

function printUnitBody(unit: DiagramNode, members: DiagramNode[]): void {
    const dividerX = unit.dividerOffset === null ? null : unit.x + unit.dividerOffset;
    const groups = new Map<string, string[]>();
    const add = (group: string, item: string): void => {
        groups.set(group, [...(groups.get(group) ?? []), item]);
    };

    for (const member of [...members].sort((first, second) => first.y - second.y || first.x - second.x)) {
        if (member.type === 'text')
            member.text.split('\n').forEach((value) => add('값', value));
        else if (dividerX === null)
            add('구성', member.text + formatNotes(getStyleNotes(member)));
        else
            add(getCenter(member).x < dividerX ? '속성' : '동작', member.text + formatNotes(getStyleNotes(member)));
    }

    for (const group of ['속성', '동작', '구성', '값']) {
        const items = groups.get(group);

        if (items !== undefined)
            console.log(`${INDENT.repeat(2)}${group}: ${items.join(', ')}`);
    }
}

function getStyleNotes(node: DiagramNode): string[] {
    const notes: string[] = [];

    if (node.bold)
        notes.push('굵게');

    if (node.underline)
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

        if (command === 'class')
            showStructure();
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
