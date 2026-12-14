import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../docs/design/references/vachi/', import.meta.url));
export const inventory = JSON.parse(readFileSync(join(root, 'supplemental-sheets-inventory.json'), 'utf8'));
const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const gitBlob = bytes => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');

export function verifyReferenceSheets(directory = join(root, 'sheets'), expected = inventory, { allowPending = false } = {}) {
  const dir = lstatSync(directory, { throwIfNoEntry: false });
  if (!dir && allowPending) return { status: 'pending', count: 0 };
  if (!dir?.isDirectory() || dir.isSymbolicLink()) throw new Error('Reference directory missing or unsafe');
  const names = ['README.md', 'manifest.json', ...expected.assets.map(a => a.path)].sort();
  if (JSON.stringify(readdirSync(directory).sort()) !== JSON.stringify(names)) throw new Error('Reference library incomplete or contains unexpected entries');
  for (const name of names) {
    const stat = lstatSync(join(directory, name));
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(`Unsafe reference entry: ${name}`);
  }
  for (const asset of expected.assets) {
    const file = join(directory, asset.path);
    if (lstatSync(file).size !== asset.bytes) throw new Error(`Size mismatch: ${asset.path}`);
    const bytes = readFileSync(file);
    if (sha256(bytes) !== asset.sha256 || gitBlob(bytes) !== asset.gitBlob) throw new Error(`Digest mismatch: ${asset.path}`);
    if (bytes.length < 24 || !bytes.subarray(0, 8).equals(pngSignature) || bytes.readUInt32BE(8) !== 13 || bytes.toString('ascii', 12, 16) !== 'IHDR' || bytes.readUInt32BE(16) !== asset.width || bytes.readUInt32BE(20) !== asset.height) throw new Error(`PNG header mismatch: ${asset.path}`);
  }
  const manifest = JSON.parse(readFileSync(join(directory, 'manifest.json'), 'utf8'));
  if (manifest.authority !== expected.authority || !Array.isArray(manifest.assets) || manifest.assets.length !== expected.assets.length) throw new Error('Manifest authority or asset count mismatch');
  for (const asset of expected.assets) {
    const declared = manifest.assets.find(a => a.path === asset.path);
    for (const key of ['sha256', 'bytes', 'width', 'height', 'use']) {
      if (declared?.[key] !== asset[key]) throw new Error(`Manifest mismatch: ${asset.path} (${key})`);
    }
  }
  return { status: 'verified', count: expected.assets.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = verifyReferenceSheets();
    console.log(`PASS: ${result.count} original VACHI sheets verified`);
  } catch (error) {
    console.error(`FAIL: ${error.message}`);
    process.exitCode = 1;
  }
}
