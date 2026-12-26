import { cpSync, readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { build, defineConfig, type Plugin } from 'vite';

// Builds the Obsidian plugin into a folder that goes into `.obsidian/plugins` of a vault as it is.

const OUTPUT_FOLDER = resolve('dist/obsidian/twin-turbo-diagrams');
const PAGE_MODULE = 'virtual:editor-page';
/** Oldest Chromium to run in, that of the Obsidian installers around the plugin's minimum version. */
const TARGET = 'chrome130';

const define = { 'process.env.NODE_ENV': JSON.stringify('production') };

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
                plugins: [react()],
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

/** Adds the files that Obsidian reads besides the script, and the licenses of the bundled packages. */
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
        writeBundle() {
            cpSync('LICENSE.md', resolve(OUTPUT_FOLDER, 'LICENSE.md'));
            // The page bundles the packages of the desktop editor, whose build keeps their notices in this folder.
            cpSync('licenses', resolve(OUTPUT_FOLDER, 'licenses'), { recursive: true });
        },
    };
}

export default defineConfig({
    publicDir: false,
    define,
    plugins: [editorPage(), pluginFiles()],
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
