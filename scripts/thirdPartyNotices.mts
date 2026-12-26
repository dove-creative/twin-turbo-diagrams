import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

// Gathers the licenses of the packages that a build bundles, because their licenses ask that copies of the software
// keep their notices. The list comes from the modules of the build, so it follows the dependencies without upkeep.
//
// The desktop app keeps a folder of Markdown files, with an index in English and in Korean, and one file per package
// with its license text, which is in English. The Obsidian plugin keeps all of its notices in one document.

const INDEX_FILE_NAME = 'README.md';
const KOREAN_INDEX_FILE_NAME = 'README.ko.md';
const PLUGIN_NOTICES_URL = 'https://github.com/dove-creative/twin-turbo-diagrams/blob/main/src/obsidian/'
    + 'THIRD-PARTY-LICENSES.md';
const NODE_MODULES = '/node_modules/';
const LICENSE_FILE_PATTERN = /^(licen[cs]e|copying)(\.(md|txt))?$/i;

interface PackageJson {
    name: string;
    version: string;
    license?: string | { type: string };
    homepage?: string;
    repository?: string | { url: string };
}

interface PackageNotice {
    name: string;
    version: string;
    license: string;
    fileName: string;
    /** License, source and license text in Markdown, without a heading. */
    body: string;
}

/** Folder of the package that holds a module, or `null` for a module of the app itself. */
function getPackageFolder(moduleId: string): string | null {
    // Rollup marks some module ids with a leading NUL or a query.
    const path = moduleId.replace(/^\0/, '').replace(/\?.*$/, '').replace(/\\/g, '/');
    // A package may sit in the node_modules of another, so the last node_modules holds it.
    const start = path.lastIndexOf(NODE_MODULES);

    if (start < 0)
        return null;

    const parts = path.slice(start + NODE_MODULES.length).split('/');
    const name = parts[0].startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0];
    return path.slice(0, start + NODE_MODULES.length) + name;
}

function getSource(json: PackageJson): string | undefined {
    const repository = typeof json.repository === 'object' ? json.repository.url : json.repository;
    const source = json.homepage ?? repository;

    if (source === undefined)
        return undefined;

    // package.json may give a repository as git+https://... or as the GitHub shorthand owner/name.
    const url = source.replace(/^git\+/, '').replace(/^github:/, '').replace(/\.git$/, '');
    return /^[\w.-]+\/[\w.-]+$/.test(url) ? `https://github.com/${url}` : url;
}

/** Fence that no run of backticks in the text can close. */
function getFence(text: string): string {
    const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
    return '`'.repeat(Math.max(3, longest + 1));
}

function describePackage(folder: string): PackageNotice {
    const json = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as PackageJson;
    const license = typeof json.license === 'object' ? json.license.type : json.license ?? 'Unknown';
    const source = getSource(json);
    const licenseFile = readdirSync(folder).find((file) => LICENSE_FILE_PATTERN.test(file));
    const lines = [`- License: ${license}`];

    if (source !== undefined)
        lines.push(`- Source: ${source}`);

    lines.push('');

    if (licenseFile === undefined) {
        lines.push(`The package has no license file. Its package.json gives the license as ${license}.`);
    } else {
        const licenseText = readFileSync(join(folder, licenseFile), 'utf8').replace(/\r\n/g, '\n').trim();
        const fence = getFence(licenseText);
        lines.push(`${fence}text`, licenseText, fence);
    }

    return {
        name: json.name,
        version: json.version,
        license,
        fileName: `${json.name.replace(/^@/, '').replace('/', '-')}.md`,
        body: lines.join('\n'),
    };
}

/** Notices of the packages that hold the modules, in the order of their names. */
export function getPackageNotices(moduleIds: Iterable<string>): PackageNotice[] {
    const folders = new Set<string>();

    for (const moduleId of moduleIds) {
        const packageFolder = getPackageFolder(moduleId);

        if (packageFolder !== null)
            folders.add(packageFolder);
    }

    return [...folders].map(describePackage).sort((a, b) => a.name.localeCompare(b.name));
}

/** One document with the license texts of all the packages. */
export function describeNotices(notices: PackageNotice[], introduction: string): string {
    const sections = notices.map(({ name, version, body }) => `## ${name} ${version}\n\n${body}\n`);
    return ['# Third-Party Licenses\n', `${introduction}\n`, ...sections].join('\n');
}

/** Texts of an index in one language. The rows of the table are the same in both. */
interface IndexTexts {
    title: string;
    otherLanguage: string;
    introduction: string;
    columns: string;
    runtime: string;
    plugin: string;
}

const INDEX_TEXTS: Record<string, IndexTexts> = {
    [INDEX_FILE_NAME]: {
        title: 'Third-Party Licenses',
        otherLanguage: `[한국어](${KOREAN_INDEX_FILE_NAME})`,
        introduction: 'Twin Turbo Diagrams is distributed with the open source packages below. Each package follows '
            + 'its own license, and the name of a package links to the full text of its license.',
        columns: '| Package | Version | License |',
        runtime: 'The licenses of Electron and Chromium are in LICENSE.electron.txt and LICENSES.chromium.html in the '
            + 'installation folder.',
        plugin: `The licenses of the packages in the Obsidian plugin are in [its own list](${PLUGIN_NOTICES_URL}).`,
    },
    [KOREAN_INDEX_FILE_NAME]: {
        title: '서드파티 라이선스',
        otherLanguage: `[English](${INDEX_FILE_NAME})`,
        introduction: 'Twin Turbo Diagrams는 아래 오픈소스 패키지를 포함해 배포한다. '
            + '각 패키지는 자신의 라이선스를 따르며, 패키지 이름을 누르면 그 라이선스 전문을 볼 수 있다.',
        columns: '| 패키지 | 버전 | 라이선스 |',
        runtime: 'Electron과 Chromium의 라이선스는 설치 폴더의 LICENSE.electron.txt와 '
            + 'LICENSES.chromium.html에 있다.',
        plugin: `옵시디언 플러그인에 포함된 패키지의 라이선스는 [플러그인의 목록](${PLUGIN_NOTICES_URL})에 있다.`,
    },
};

function describeIndex(notices: PackageNotice[], texts: IndexTexts): string {
    const rows = notices.map(({ name, fileName, version, license }) =>
        `| [${name}](${fileName}) | ${version} | ${license} |`);
    return [
        `# ${texts.title}`,
        '',
        texts.otherLanguage,
        '',
        texts.introduction,
        '',
        texts.columns,
        '| --- | --- | --- |',
        ...rows,
        '',
        texts.runtime,
        '',
        texts.plugin,
        '',
    ].join('\n');
}

/** Writes a file only when its text changed, so a build leaves the folder untouched while the packages stay. */
export function writeIfChanged(path: string, text: string): void {
    let current: string | null = null;

    try {
        current = readFileSync(path, 'utf8');
    } catch {
        // The file does not exist yet.
    }

    if (current !== text)
        writeFileSync(path, text);
}

/** Vite plugin that keeps `folder` as the license notices of the packages that the build bundles. */
export function thirdPartyNotices(folder: string): Plugin {
    return {
        name: 'third-party-notices',
        apply: 'build',
        writeBundle() {
            const notices = getPackageNotices(this.getModuleIds());
            const files = new Map(notices.map(({ fileName, name, version, body }) =>
                [fileName, `# ${name} ${version}\n\n${body}\n`]));

            for (const [fileName, texts] of Object.entries(INDEX_TEXTS))
                files.set(fileName, describeIndex(notices, texts));

            mkdirSync(folder, { recursive: true });

            // The folder belongs to this plugin, so a file of a package that the build no longer bundles goes.
            for (const file of readdirSync(folder)) {
                if (!files.has(file))
                    rmSync(join(folder, file), { recursive: true, force: true });
            }

            for (const [file, text] of files)
                writeIfChanged(join(folder, file), text);
        },
    };
}
