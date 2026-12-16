const fs = require('fs');
const AdmZip = require('adm-zip');

console.log("Running DARSCHYN Build Verification...");

const { readExtensionBuild } = require('./package-extension.cjs');
const { version, files, output } = readExtensionBuild();
console.log(`Package version: ${version}`);

const contentJs = files.get('content.js').toString('utf8');
if (contentJs.length < 10000) {
    console.error(`content.js is suspiciously small (${contentJs.length} bytes)`);
    process.exit(1);
}

if (!contentJs.includes('chrome.runtime.onMessage.addListener')) {
    console.error(`content.js is missing message listener`);
    process.exit(1);
}

if (!fs.existsSync(output)) throw new Error(`ZIP not found: ${output}`);
const entries = new AdmZip(output).getEntries();
const matched = new Set();
for (const entry of entries) {
    const expected = files.get(entry.entryName);
    if (entry.isDirectory || !expected || matched.has(entry.entryName) || !entry.getData().equals(expected)) {
        throw new Error('Extension ZIP has an unexpected, duplicate or stale member');
    }
    matched.add(entry.entryName);
}
if (matched.size !== files.size) throw new Error('Extension ZIP is missing an allowlisted member');

console.log("✓ Build verification passed.");

try {
    const { execSync } = require('child_process');
    execSync('node --check extension/content.js', { stdio: 'ignore' });
    console.log("✓ content.js syntax check passed");
} catch (e) {
    console.error("Syntax check failed on extension/content.js");
    process.exit(1);
}
