import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

// Build the frontend with synthetic data only. Do not publish private configuration or server output.
const base = '/DarsChin/';
execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--base=' + base], {
  stdio: 'inherit',
  env: { ...process.env, VITE_STATIC_PREVIEW: 'true' },
});
// Rewrite links in the Pages output only; leave root-hosted builds unchanged.
const index = readFileSync('dist/index.html', 'utf8')
  .replace('href="/manifest.webmanifest"', 'href="' + base + 'manifest.webmanifest"')
  .replace('href="/app-icon.svg"', 'href="' + base + 'app-icon.svg"');
writeFileSync('dist/index.html', index);
if (!index.includes('/DarsChin/assets/') ||
    !index.includes('/DarsChin/manifest.webmanifest')) {
  throw new Error('Static preview path validation failed.');
}
// Scope optional PWA installation to this public demo.
const path = 'dist/manifest.webmanifest';
if (existsSync(path)) {
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  manifest.id = base;
  manifest.scope = base;
  manifest.start_url = base + '#/demo/student';
  manifest.icons = (manifest.icons ?? []).map(icon => ({
    ...icon,
    src: base + (String(icon.src).startsWith('/') ? String(icon.src).slice(1) : String(icon.src)),
  }));
  manifest.shortcuts = [];
  writeFileSync(path, JSON.stringify(manifest, null, 2) + '\n');
}
writeFileSync('dist/.nojekyll', '');
console.log('Built the isolated DarsChin preview for GitHub Pages.');
