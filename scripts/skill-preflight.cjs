// Offline, read-only skill entrypoint inventory. Skill Markdown is data, never executed.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const mode = process.argv[2] || '--check';
if (!['--check', '--study'].includes(mode)) {
  console.error('Usage: node scripts/skill-preflight.cjs --check|--study');
  process.exit(2);
}
try {
  const skillRoot = path.join(root, '.agents', 'skills');
  const catalog = JSON.parse(fs.readFileSync(path.join(root, '.agents', 'skill-catalog.json'), 'utf8'));
  if (!catalog.version || !Array.isArray(catalog.skills) || !catalog.skills.length) throw Error('Missing catalog version or skills');
  const actual = fs.readdirSync(skillRoot, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && fs.existsSync(path.join(skillRoot, entry.name, 'SKILL.md')))
    .map(entry => entry.name).sort();
  const names = catalog.skills.map(entry => entry.name).sort();
  if (new Set(names).size !== names.length || JSON.stringify(names) !== JSON.stringify(actual)) throw Error('Catalog and installed entrypoints differ');
  const documents = catalog.skills.map(entry => {
    if (!/^[a-z0-9-]+$/.test(entry.name) || entry.path !== '.agents/skills/' + entry.name + '/SKILL.md') throw Error('Invalid entrypoint path: ' + entry.name);
    const absolute = path.join(root, entry.path);
    if (!fs.lstatSync(absolute).isFile() || !fs.realpathSync(absolute).startsWith(fs.realpathSync(skillRoot) + path.sep)) throw Error('Invalid or escaped entrypoint: ' + entry.path);
    const source = fs.readFileSync(absolute, 'utf8');
    const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source)?.[1] || '';
    if (!frontmatter.split(/\r?\n/).includes('name: ' + entry.name) || !/^description: .+/m.test(frontmatter)) throw Error('Invalid skill metadata: ' + entry.path);
    return { ...entry, source };
  });
  if (mode === '--study') {
    for (const entry of documents) console.log('\n=== ' + entry.path + ' ===\n' + entry.source);
    console.log('\nStudy all printed entrypoints before changes. Read applicable detailed references; record concrete application and non-applicable reasons. Printing does not prove comprehension.');
  }
  console.log('PASS: ' + documents.length + ' installed skill entrypoints match catalog ' + catalog.version + '. No external scripts executed.');
} catch (error) {
  console.error('Skill preflight failed: ' + error.message);
  process.exitCode = 1;
}
