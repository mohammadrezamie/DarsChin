const AdmZip = require('adm-zip');
const fs = require('node:fs');
const path = require('node:path');

function readExtensionBuild(root = process.cwd()) {
    const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) {
        throw new Error('Invalid extension package version');
    }
    const base = path.join(root, 'extension');
    const realBase = fs.realpathSync(base);
    const allowlist = JSON.parse(fs.readFileSync(path.join(base, 'public-files.json'), 'utf8'));
    if (!Array.isArray(allowlist)) throw new Error('Invalid extension package manifest');
    const files = new Map();
    for (const name of allowlist) {
        if (typeof name !== 'string' || !/^[A-Za-z0-9_./-]+$/.test(name) ||
            name.split('/').some(part => part === '.' || part === '..' || !part) ||
            /(^|\/)\.env(?:$|\.)/i.test(name) || files.has(name)) {
            throw new Error('Unsafe extension package manifest');
        }
        const target = path.join(base, name);
        const info = fs.lstatSync(target);
        if (!info.isFile() || info.isSymbolicLink() ||
            !fs.realpathSync(target).startsWith(realBase + path.sep)) {
            throw new Error('Invalid public extension asset');
        }
        files.set(name, fs.readFileSync(target));
    }
    for (const name of ['manifest.json', 'content.js', 'popup.html', 'popup.js']) {
        if (!files.has(name)) throw new Error('Missing required extension member: ' + name);
    }
    const manifest = JSON.parse(files.get('manifest.json').toString('utf8'));
    if (manifest.version !== version) throw new Error('Extension manifest and project versions do not match');
    const output = path.join(root, 'build', 'extension', `darschyn-chrome-extension-v${version}.zip`);
    return { version, files, output };
}

function buildExtension() {
    const { files, output } = readExtensionBuild();
    const zip = new AdmZip();
    for (const name of [...files.keys()].sort()) {
        zip.addFile(name, files.get(name), '', 0o644);
        // ZIP encodes local DOS calendar fields. Fix those fields across runs
        // and host time zones rather than including checkout or build times.
        zip.getEntry(name).header.time = new Date(2000, 0, 1);
    }
    const destination = path.dirname(output);
    const root = fs.realpathSync(process.cwd());
    for (const dir of [path.join(root, 'build'), destination]) {
        fs.mkdirSync(dir, { recursive: true });
        if (fs.realpathSync(dir) !== path.join(root, path.relative(process.cwd(), dir))) {
            throw new Error('Extension output must remain in the local build directory');
        }
    }
    const pending = fs.mkdtempSync(path.join(destination, '.package-'));
    try {
        const archive = path.join(pending, path.basename(output));
        zip.writeZip(archive);
        // Replace the directory entry, not any old link target.
        fs.renameSync(archive, output);
    } finally {
        fs.rmSync(pending, { recursive: true, force: true });
    }
    console.log(`Created ${path.relative(process.cwd(), output)}`);
}

if (require.main === module) buildExtension();
module.exports = { readExtensionBuild };
