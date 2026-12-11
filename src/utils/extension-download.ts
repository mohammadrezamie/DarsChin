export async function readExtensionArchive(response: Response): Promise<{ blob: Blob; filename: string }> {
  const type = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
  const disposition = response.headers.get('Content-Disposition') ?? '';
  const filename = /^attachment;\s*filename=(["]?)(darschyn-chrome-extension-v\d+\.\d+\.\d+\.zip)\1$/i
    .exec(disposition)?.[2];
  if (!response.ok || type !== 'application/zip' || !filename) {
    throw new Error('Extension archive response was not a supported download.');
  }
  const blob = await response.blob();
  const header = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
  if (header.length !== 4 || header[0] !== 0x50 || header[1] !== 0x4b ||
      header[2] !== 0x03 || header[3] !== 0x04) {
    throw new Error('Extension archive is missing a ZIP local file header.');
  }
  return { blob, filename };
}
