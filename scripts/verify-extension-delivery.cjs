const assert = require('node:assert/strict');
const AdmZip = require('adm-zip');
const { readExtensionBuild } = require('./package-extension.cjs');

async function verifyExtensionDelivery(baseUrl, root) {
  const local = new URL(baseUrl);
  if (local.protocol !== 'http:' || local.hostname !== '127.0.0.1' || !local.port) {
    throw new Error('Extension delivery smoke is restricted to the disposable loopback server');
  }
  const options = () => ({ redirect: 'manual', signal: AbortSignal.timeout(8000) });
  const { files, version } = readExtensionBuild(root);
  const download = await fetch(new URL('/api/extension/download', local), options());
  assert.equal(download.status, 200);
  assert.match(download.headers.get('content-type') || '', /^application\/zip\b/i);
  assert.equal(download.headers.get('content-disposition'), `attachment; filename=darschyn-chrome-extension-v${version}.zip`);
  const entries = new AdmZip(Buffer.from(await download.arrayBuffer())).getEntries();
  assert.equal(entries.length, files.size);
  const matched = new Set();
  for (const entry of entries) {
    const expected = files.get(entry.entryName);
    assert(expected && !matched.has(entry.entryName) && !entry.isDirectory && entry.getData().equals(expected),
      'The supported extension download must contain only fresh allowlisted assets');
    matched.add(entry.entryName);
  }
  for (const route of ['/darschyn-extension-v1.zip', '/extension/manifest.json']) {
    const retired = await fetch(new URL(route, local), options());
    const body = Buffer.from(await retired.arrayBuffer());
    assert(!/^(?:application\/(?:zip|json)|application\/octet-stream)\b/i.test(retired.headers.get('content-type') || '') || retired.status === 404,
      'The historical static extension must not be a downloadable application asset');
    assert(!body.subarray(0, 4).equals(Buffer.from('504b0304', 'hex')), 'The legacy endpoint must not return ZIP bytes');
  }
  console.log(`PASS: current extension archive contains ${matched.size} exact members; legacy static copies are not delivered.`);
}
module.exports = { verifyExtensionDelivery };
