import { describe, expect, it } from 'vitest';
import { readExtensionArchive } from '../src/utils/extension-download';

const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00]);
const archiveName = 'darschyn-chrome-extension-v3.3.6.zip';
const response = (
  body: BodyInit = zip,
  type = 'application/zip',
  disposition = `attachment; filename=${archiveName}`,
  status = 200,
) => new Response(body, {
  status,
  headers: { 'Content-Type': type, 'Content-Disposition': disposition },
});

describe('extension ZIP offer', () => {
  it.each([archiveName, `"${archiveName}"`])('keeps the approved server filename (%s)', async (name) => {
    const result = await readExtensionArchive(response(zip, 'application/zip', `attachment; filename=${name}`));
    expect(result.filename).toBe(archiveName);
    expect(new Uint8Array(await result.blob.arrayBuffer())).toEqual(zip);
  });

  it.each([
    ['HTML rewrite', () => response('<html>', 'text/html')],
    ['HTTP rate limit', () => response(zip, 'application/zip', `attachment; filename=${archiveName}`, 429)],
    ['missing filename', () => response(zip, 'application/zip', 'attachment')],
    ['unbalanced quote', () => response(zip, 'application/zip', `attachment; filename="${archiveName}`)],
    ['unexpected file name', () => response(zip, 'application/zip', 'attachment; filename=not-the-extension.zip')],
    ['non-archive with ZIP MIME', () => response('unavailable')],
    ['empty response', () => response(new Uint8Array())],
  ] as const)('does not save %s', async (_label, factory) => {
    await expect(readExtensionArchive(factory())).rejects.toThrow();
  });
});
