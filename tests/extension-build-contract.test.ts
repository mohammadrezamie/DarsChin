import { afterEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import assets from '../extension/public-files.json';

const require = createRequire(import.meta.url);
const AdmZip = require('adm-zip');
const repo = path.resolve(import.meta.dirname, '..');
const version = JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8')).version;
const filename = `darschyn-chrome-extension-v${version}.zip`;
const workspaces: string[] = [];
function fixture() {
  const root = fs.mkdtempSync(path.join(tmpdir(), 'darschin-extension-build-'));
  workspaces.push(root);
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ version }));
  for (const asset of assets) {
    const destination = path.join(root, 'extension', asset);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(path.join(repo, 'extension', asset), destination);
  }
  fs.writeFileSync(path.join(root, 'extension', 'public-files.json'), JSON.stringify(assets));
  fs.writeFileSync(path.join(root, 'extension', 'local-notes.txt'), 'SYNTHETIC_IGNORED_ASSET');
  for (const name of [filename, 'darschyn-chrome-extension-v0.0.0.zip']) fs.writeFileSync(path.join(root, name), 'historical');
  return root;
}
const command = (root: string, script: string, tz = 'UTC') => spawnSync(process.execPath, [path.join(repo, 'scripts', script)], {
  cwd: root, env: { ...process.env, TZ: tz }, encoding: 'utf8', timeout: 15_000,
});
const output = (root: string) => path.join(root, 'build', 'extension', filename);
afterEach(() => {
  for (const root of workspaces.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});
describe('supported extension build artifact', () => {
  it('is reproducible across time zones and never rewrites historical copies', () => {
    const a = fixture(), b = fixture();
    for (const [root, tz] of [[a, 'UTC'], [b, 'Asia/Tehran']]) {
      const packaged = command(root, 'package-extension.cjs', tz);
      expect(packaged.status, packaged.stderr).toBe(0);
      expect(fs.readFileSync(path.join(root, filename)).equals(Buffer.from('historical'))).toBe(true);
      expect(fs.readFileSync(path.join(root, 'darschyn-chrome-extension-v0.0.0.zip'), 'utf8')).toBe('historical');
      expect(command(root, 'build-verify.cjs', tz).status).toBe(0);
    }
    const made = fs.readFileSync(output(a));
    expect(made.equals(fs.readFileSync(output(b)))).toBe(true);
    expect(new AdmZip(made).getEntries().map((entry: { entryName: string }) => entry.entryName).sort()).toEqual([...assets].sort());
  });
  it('rejects a package with a stale member or an unexpected file', () => {
    const root = fixture();
    const packaged = command(root, 'package-extension.cjs');
    expect(packaged.status, packaged.stderr).toBe(0);
    const original = fs.readFileSync(output(root));
    for (const [name, content] of [['README.md', 'stale guide'], ['extra.txt', 'synthetic extra']]) {
      const altered = new AdmZip(original);
      altered.addFile(name, Buffer.from(content));
      fs.writeFileSync(output(root), altered.toBuffer());
      expect(command(root, 'build-verify.cjs').status).not.toBe(0);
    }
  });
});
