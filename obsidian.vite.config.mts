import { readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { build, defineConfig, type Plugin } from 'vite';
import { describeNotices, getPackageNotices, writeIfChanged } from './scripts/thirdPartyNotices.mts';

// Builds the Obsidian plugin into a folder that goes into `.obsidian/plugins` of a vault as it is.

const OUTPUT_FOLDER = resolve('dist/obsidian/twin-turbo-diagrams');
const NOTICES_FILE = resolve('src/obsidian/THIRD-PARTY-LICENSES.md');
const NOTICES_INTRODUCTION = 'The Obsidian plugin of Twin Turbo Diagrams is distributed with the open source packages '
    + 'below. Each package follows its own license.';
const PAGE_MODULE = 'virtual:editor-page';
/** Oldest Chromium to run in, that of the Obsidian installers around the plugin's minimum version. */
const TARGET = 'chrome130';

const define = { 'process.env.NODE_ENV': JSON.stringify('production') };

/** Modules in the page of the editor, which the build of the plugin sees only as text. */
const pageModules = new Set<string>();

function collectPageModules(): Plugin {
    return {
        name: 'collect-page-modules',
        generateBundle() {
            for (const moduleId of this.getModuleIds())
                pageModules.add(moduleId);
        },
    };
}

/** Builds the page of the editor, and gives the plugin its script and styles as text. */
function editorPage(): Plugin {
    const resolvedId = `\0${PAGE_MODULE}`;

    return {
        name: 'editor-page',
        resolveId: (id) => id === PAGE_MODULE ? resolvedId : null,
        async load(id) {
            if (id !== resolvedId)
                return null;

            const result = await build({
                configFile: false,
                logLevel: 'warn',
                publicDir: false,
                define,
                plugins: [react(), collectPageModules()],
                build: {
                    target: TARGET,
                    write: false,
                    cssCodeSplit: false,
                    lib: {
                        entry: resolve('src/obsidian/page/index.tsx'),
                        name: 'TwinTurboDiagrams',
                        formats: ['iife'],
                        cssFileName: 'page',
                        fileName: 'page',
                    },
                },
            });
            const files = [result].flat().flatMap((entry) => 'output' in entry ? entry.output : []);
            const script = files.find((file) => file.type === 'chunk')?.code;
            const styles = files.find((file) => file.type === 'asset' && file.fileName.endsWith('.css'));

            if (script === undefined || styles?.type !== 'asset')
                throw new Error('The page of the editor has no script or no styles.');

            return [
                `export const script = ${JSON.stringify(script)};`,
                `export const styles = ${JSON.stringify(String(styles.source))};`,
            ].join('\n');
        },
    };
}

/** Adds the files that Obsidian reads besides the script. */
function pluginFiles(): Plugin {
    return {
        name: 'plugin-files',
        generateBundle() {
            const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
            const manifest = JSON.parse(readFileSync('src/obsidian/manifest.json', 'utf8')) as object;
            this.emitFile({
                type: 'asset',
                fileName: 'manifest.json',
                source: `${JSON.stringify({ ...manifest, version }, null, 2)}\n`,
            });
            this.emitFile({
                type: 'asset',
                fileName: 'styles.css',
                source: readFileSync('src/obsidian/styles.css', 'utf8'),
            });
        },
    };
}

/**
 * Keeps the notices of the bundled packages beside the source, and puts them with the license of the plugin at the top
 * of the script. Obsidian installs only the script, the manifest and the styles, so a separate file would be left out.
 */
function licenseNotices(): Plugin {
    return {
        name: 'license-notices',
        generateBundle(_, bundle) {
            const notices = describeNotices(
                getPackageNotices([...pageModules, ...this.getModuleIds()]),
                NOTICES_INTRODUCTION,
            );
            writeIfChanged(NOTICES_FILE, notices);

            const license = readFileSync('LICENSE.md', 'utf8').replace(/\r\n/g, '\n');
            // No text may close the comment that holds it.
            const comment = `Twin Turbo Diagrams\n\n${license}\n${notices}`.replaceAll('*/', '* /');

            for (const file of Object.values(bundle)) {
                if (file.type === 'chunk')
                    file.code = `/*!\n${comment}*/\n${file.code}`;
            }
        },
    };
}

export default defineConfig({
    publicDir: false,
    define,
    plugins: [editorPage(), pluginFiles(), licenseNotices()],
    build: {
        target: TARGET,
        outDir: OUTPUT_FOLDER,
        emptyOutDir: true,
        chunkSizeWarningLimit: 4096,
        lib: {
            entry: resolve('src/obsidian/main.ts'),
            formats: ['cjs'],
            fileName: () => 'main.js',
        },
        rollupOptions: {
            // Obsidian gives these to its plugins.
            external: ['obsidian', 'electron', /^node:/, ...builtinModules],
        },
    },
});
