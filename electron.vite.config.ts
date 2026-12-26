import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';
import { thirdPartyNotices } from './scripts/thirdPartyNotices.mts';

export default defineConfig({
    main: {},
    preload: {},
    renderer: {
        // The main process and the preload bundle no packages, so the renderer's notices cover the app.
        plugins: [react(), thirdPartyNotices(resolve('licenses'))],
    },
});
