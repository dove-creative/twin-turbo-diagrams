import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

// Writes the licenses of the packages that a build bundles into one text file of the build, because their licenses
// ask that copies of the software keep their notices. The list comes from the modules of the build, so it follows
// the dependencies without upkeep.

export const NOTICES_FILE_NAME = 'THIRD_PARTY_NOTICES.txt';

const NODE_MODULES = '/node_modules/';
const LICENSE_FILE_PATTERN = /^(licen[cs]e|copying)(\.(md|txt))?$/i;
const RULE = '='.repeat(80);

const HEADER = [
    'Third-party software in Twin Turbo Diagrams',
    '',
    'Twin Turbo Diagrams includes the open source packages below, each under its own license.',
    'Electron and Chromium list their licenses in LICENSE.electron.txt and LICENSES.chromium.html.',
].join('\n');

interface PackageJson {
    name: string;
    version: string;
    license?: string | { type: string };
    homepage?: string;
    repository?: string | { url: string };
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

function describePackage(folder: string): { name: string; text: string } {
    const json = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as PackageJson;
    const license = typeof json.license === 'object' ? json.license.type : json.license ?? 'unknown';
    const repository = typeof json.repository === 'object' ? json.repository.url : json.repository;
    const source = json.homepage ?? repository?.replace(/^git\+/, '');
    const licenseFile = readdirSync(folder).find((file) => LICENSE_FILE_PATTERN.test(file));
    const licenseText = licenseFile === undefined
        ? `The package has no license file. Its package.json gives the license as ${license}.`
        : readFileSync(join(folder, licenseFile), 'utf8').replace(/\r\n/g, '\n').trim();
    const lines = [`${json.name} ${json.version}`, `License: ${license}`];

    if (source !== undefined)
        lines.push(source);

    return { name: json.name, text: [...lines, '', licenseText].join('\n') };
}

/** Vite plugin that adds the notices of the bundled packages to the build as `THIRD_PARTY_NOTICES.txt`. */
export function thirdPartyNotices(): Plugin {
    return {
        name: 'third-party-notices',
        apply: 'build',
        generateBundle() {
            const folders = new Set<string>();

            for (const moduleId of this.getModuleIds()) {
                const folder = getPackageFolder(moduleId);

                if (folder !== null)
                    folders.add(folder);
            }

            const packages = [...folders].map(describePackage).sort((a, b) => a.name.localeCompare(b.name));
            const source = [HEADER, ...packages.map((entry) => `${RULE}\n${entry.text}`)].join('\n\n') + '\n';
            this.emitFile({ type: 'asset', fileName: NOTICES_FILE_NAME, source });
        },
    };
}
