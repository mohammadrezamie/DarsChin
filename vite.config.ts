import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vitest/config';

export default defineConfig(() => {
  return {
    plugins: [
      {
        name: 'darschin-production-browser-bundle',
        apply: 'build',
        configResolved(config) {
          // A test-mode React bundle can replay effects and invalidate browser
          // qualification that depends on the deployed request lifecycle.
          if (!config.isProduction) {
            throw new Error('DarsChin build requires NODE_ENV=production. Scope NODE_ENV=test to unit tests.');
          }
        },
      },
      react(),
      tailwindcss(),
    ],
    test: {
      // Prevent concurrent API suites from writing to the same JSON database.
      setupFiles: ['./tests/setup-isolated-db.ts'],
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
