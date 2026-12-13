import { execFile } from 'node:child_process';
import { copyFile } from 'node:fs/promises';
import { getPath7za } from 'app-builder-lib/out/toolsets/7zip.js';

// Tests every file in the built installer against its checksum before the installer is copied to the repository
// root. A file damaged while the installer is built would otherwise install as a program that Windows refuses to
// run.

const BUILT_INSTALLER = 'dist/TwinTurboDiagrams-Setup.exe';
const INSTALLER = 'TwinTurboDiagrams-Setup.exe';

// 7-Zip exits with 1 for warnings, such as the installer code after the archive, and with 2 or more for errors.
const SEVENZIP_WARNING = 1;
const ERROR_LINE_PATTERN = /^(ERROR|Sub items Errors|Archives with Errors)\b.*$/gm;

function testArchive(sevenZip: string): Promise<{ code: number; output: string }> {
    return new Promise((resolve) => {
        execFile(sevenZip, ['t', '-bd', BUILT_INSTALLER], { maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => {
            const code = error === null ? 0 : typeof error.code === 'number' ? error.code : -1;
            resolve({ code, output: `${stdout}\n${stderr}` });
        });
    });
}

const { code, output } = await testArchive(await getPath7za());
const errors = [...new Set(output.match(ERROR_LINE_PATTERN))];

if (code > SEVENZIP_WARNING || code < 0 || errors.length > 0) {
    console.error(`The installer is damaged, so it was not copied. Run npm run package again.\n${errors.join('\n')}`);
    process.exit(1);
}

await copyFile(BUILT_INSTALLER, INSTALLER);
console.log(`Tested every file in the installer and copied it to ${INSTALLER}.`);
