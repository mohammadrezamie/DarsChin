// Check English GitHub prose while retaining the existing quality check for prior Persian documents.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const baseline = require('../docs/.legacy-publication-language.json');
const folders = ['docs', 'deploy', 'extension', 'scripts/legacy', '.github'];
const top = ['README.md', 'AGENTS.md', 'CONTRIBUTING.md', 'SECURITY.md'];

function enumerate(repoRoot, folder) {
  const absolute = path.join(repoRoot, folder);
  if (!fs.existsSync(absolute)) return [];
  return fs.readdirSync(absolute, { withFileTypes: true }).flatMap(entry => {
    if (entry.name === 'node_modules' || entry.name === '.git') return [];
    const relative = folder + '/' + entry.name;
    return entry.isDirectory() ? enumerate(repoRoot, relative) :
      entry.isFile() && entry.name.endsWith('.md') ? [relative] : [];
  });
}

function readableProse(markdown) {
  return markdown
    .replace(/```[\s\S]*?```/g,' ')
    .replace(/`[^`\n]+`/g,' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g,'$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g,'$1')
    .replace(/https?:\/\/\S+/g,' ')
    .replace(/<!--([\s\S]*?)-->/g,' ')
    .replace(/\b[A-Z0-9_/-]{5,}\b/g,' ');
}
function checkPersianDocs(markdown) {
  const prose=readableProse(markdown);
  const farsi=(prose.match(/[\u0600-\u06FF]/g)||[]).length;
  const english=(prose.match(/[a-zA-Z]/g)||[]).length;
  return farsi>=25 && english <= farsi*3;
}

function checkEnglishDocs(markdown) {
  const prose = readableProse(markdown);
  const english = (prose.match(/[a-zA-Z]/g) || []).length;
  const persian = (prose.match(/[\u0600-\u06FF]/g) || []).length;
  return english >= 25 && english >= persian * 3;
}

function checkRepositoryDocumentation(repoRoot, legacyPaths = baseline.persianDocuments) {
  const files = [...top, ...folders.flatMap(folder => enumerate(repoRoot, folder))].sort();
  const known = new Set(files);
  const legacy = new Set();
  const errors = [];
  for (const file of legacyPaths) {
    if (!known.has(file) || !fs.existsSync(path.join(repoRoot, file))) {
      errors.push('Unknown or missing legacy document: ' + file);
    } else if (legacy.has(file)) {
      errors.push('Duplicate legacy document: ' + file);
    } else {
      legacy.add(file);
    }
  }
  for (const file of files) {
    const absolute = path.join(repoRoot, file);
    if (!fs.existsSync(absolute)) {
      errors.push('Missing official document: ' + file);
      continue;
    }
    const markdown = fs.readFileSync(absolute, 'utf8');
    const ok = legacy.has(file) ? checkPersianDocs(markdown) : checkEnglishDocs(markdown);
    if (!ok) {
      errors.push(file + ': expected ' + (legacy.has(file) ? 'Persian legacy' : 'English') + ' prose');
    }
  }
  return { errors, english: files.length - legacy.size, legacy: legacy.size };
}

if (require.main === module) {
  const result = checkRepositoryDocumentation(root);
  if (result.errors.length) {
    console.error('Documentation language check failed:\n' + result.errors.join('\n'));
    process.exitCode = 1;
  } else {
    console.log(`Documentation language check passed: ${result.english} English and ${result.legacy} legacy Persian documents.`);
  }
}
module.exports = { checkEnglishDocs, checkPersianDocs, checkRepositoryDocumentation, readableProse };
