import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'node:fs';
import {defineConfig} from 'vitest/config';
import {operationalDemoModules} from './scripts/operational-browser-boundary.mjs';

// Preserve the historical files in Git, but do not ship the placeholder
// extension from ordinary web, static preview or container builds.
const legacyExtensionPaths = new Set(['extension', 'darschyn-extension-v1.zip']);

export default defineConfig(() => {
  let staticDirectory = '';
  let operationalRoot = '';
  return {
    build: { copyPublicDir: false },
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
          staticDirectory = config.publicDir;
          if (config.env.VITE_VAHEDCHI_PHASE_ONE === 'true' &&
            config.env.VITE_STATIC_PREVIEW !== 'true' && config.env.VITE_PUBLIC_DEMO === 'false') {
            operationalRoot = config.root;
          }
        },
        generateBundle(_options, bundle) {
          if (operationalRoot) {
            const fixtures = operationalDemoModules(Object.values(bundle), operationalRoot);
            if (fixtures.length) this.error('Synthetic browser code in the operational build: ' + fixtures.join(', '));
          }
          if (!staticDirectory || !fs.existsSync(staticDirectory)) return;
          const emit = (relative = '') => {
            for (const entry of fs.readdirSync(path.join(staticDirectory, relative), { withFileTypes: true })) {
              if (!relative && legacyExtensionPaths.has(entry.name)) continue;
              const fileName = relative ? `${relative}/${entry.name}` : entry.name;
              if (entry.isDirectory()) emit(fileName);
              else if (entry.isFile()) this.emitFile({
                type: 'asset', fileName, source: fs.readFileSync(path.join(staticDirectory, fileName)),
              });
              else throw new Error('Public asset must be a regular file or directory: ' + fileName);
            }
          };
          emit();
        },
        writeBundle({ dir }) {
          if (dir && [...legacyExtensionPaths].some(name => fs.existsSync(path.join(dir, name)))) {
            throw new Error('Legacy extension files found in web output; build into a clean output directory.');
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
