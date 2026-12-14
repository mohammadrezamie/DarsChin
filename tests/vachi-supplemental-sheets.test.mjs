import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { inventory, verifyReferenceSheets } from '../scripts/check-vachi-reference-sheets.mjs';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRfoAAAAASUVORK5CYII=', 'base64');
const asset = { path: 'example.png', bytes: png.length, width: 1, height: 1, use: 'Synthetic test fixture',
  sha256: createHash('sha256').update(png).digest('hex'),
  gitBlob: createHash('sha1').update('blob ' + png.length + '\0').update(png).digest('hex') };
const expected = { authority: 'owner-supplied-hero-reference', assets: [asset] };
let tmp, dir;
beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), 'vachi-reference-'));
  dir = join(tmp, 'sheets');
});
afterEach(() => rmSync(tmp, { recursive: true, force: true }));
function fixture() {
  mkdirSync(dir);
  writeFileSync(join(dir, 'README.md'), 'Synthetic fixture');
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(expected));
  writeFileSync(join(dir, asset.path), png);
}
describe('Supplemental VACHI reference integrity', () => {
  it('pins exactly six original image identities', () => {
    expect(inventory.assets).toHaveLength(6);
    expect(new Set(inventory.assets.map(a => a.path)).size).toBe(6);
    expect(inventory.assets.every(a => a.width === 1122 && a.height === 1402)).toBe(true);
    // Pending is explicit until the full binary import; partial or corrupted imports always fail.
    const result = verifyReferenceSheets(undefined, inventory, { allowPending: true });
    expect(result.status === 'pending' ? result.count === 0 : result.count === 6).toBe(true);
  });
  it('requires originals in the strict CLI mode', () => {
    expect(verifyReferenceSheets(dir, expected, { allowPending: true })).toEqual({ status: 'pending', count: 0 });
    expect(() => verifyReferenceSheets(dir, expected)).toThrow(/missing/);
  });
  it('accepts a complete exact fixture', () => {
    fixture();
    expect(verifyReferenceSheets(dir, expected)).toEqual({ status: 'verified', count: 1 });
  });
  it('rejects a partial import even when pending is allowed', () => {
    fixture();
    unlinkSync(join(dir, asset.path));
    expect(() => verifyReferenceSheets(dir, expected, { allowPending: true })).toThrow(/incomplete/);
  });
  it('rejects same-length tampering', () => {
    fixture();
    const altered = Buffer.from(png);
    altered[30] ^= 1;
    writeFileSync(join(dir, asset.path), altered);
    expect(() => verifyReferenceSheets(dir, expected)).toThrow(/Digest mismatch/);
  });
  it('rejects a changed manifest and unexpected files', () => {
    fixture();
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ ...expected, assets: [{ ...asset, width: 99 }] }));
    expect(() => verifyReferenceSheets(dir, expected)).toThrow(/Manifest mismatch/);
    writeFileSync(join(dir, 'unexpected.png'), png);
    expect(() => verifyReferenceSheets(dir, expected)).toThrow(/unexpected/);
  });
});
