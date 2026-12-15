// Lightweight, offline repository hygiene audit. Never deletes or modifies files.
// Repository source safety is checked separately by check-public-source.cjs.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const names = fs.readdirSync(root);
const rootFiles = fs.readdirSync(root, { withFileTypes: true }).filter(entry => entry.isFile()).map(entry => entry.name);
const allowedRootFiles = new Set([
  '.dockerignore', '.editorconfig', '.env.example', '.gitattributes', '.gitignore',
  'AGENTS.md', 'CONTRIBUTING.md', 'Dockerfile', 'LICENSE', 'README.md', 'SECURITY.md',
  'bun.lock', 'compose.pilot-ssh.yaml', 'compose.yaml', 'index.html', 'metadata.json',
  'package.json', 'server.ts', 'tsconfig.json', 'vercel.json', 'vite.config.ts',
]);
const extensionArchivePattern = /^darschyn-chrome-extension-v[0-9]+[.][0-9]+[.][0-9]+[.]zip$/;
const extensionArchives = rootFiles.filter(name => extensionArchivePattern.test(name));
const unexpectedRootFiles = rootFiles.filter(name => !allowedRootFiles.has(name) && !extensionArchivePattern.test(name));
const unsafe = names.filter(name =>
  /^(?:fix_|test_|update_|mount_sync\.cjs$|generate_report\.py$)/.test(name)
);
const required = [
  'docs/DESIGN_AUTONOMY_20261212.md',
  'docs/DEVELOPMENT.md',
  'docs/MASTER_PROMPT.md',
  'docs/LANDING_STUDENT_JOURNEY_REDESIGN_FA.md',
  'docs/design/AGENT_STUDY_PROTOCOL.md',
  'docs/design/AGENT_SKILLS_TOOLKIT.md',
  'docs/design/WEB_PRODUCT_DESIGN_HANDBOOK.md',
  'docs/design/APPROVED_IDENTITY.md',
  'docs/design/LEARNING_SOURCES.md',
  'docs/maintenance/REPOSITORY_MAP.md',
  'docs/maintenance/WORK_REGISTER.md',
  'docs/maintenance/DOCUMENT_CATALOG.md',
  'docs/maintenance/ROOT_FILE_AUDIT.md',
  'tests/agent-skills-toolkit.test.ts',
  '.agents/skills/frontend-design/SKILL.md',
  '.agents/skills/vahedchi-product-design/SKILL.md',
  '.agents/skills/vahedchi-modern-web/SKILL.md',
  '.agents/skills/vahedchi-web-interface-audit/SKILL.md',
  '.agents/skills/vahedchi-visual-qa/SKILL.md',
  '.agents/skills/vahedchi-quality-engineering/SKILL.md',
  '.agents/skills/vahedchi-secure-engineering/SKILL.md',
  '.agents/skills/darschin-visual-design/SKILL.md',
  '.agents/skills/darschin-mobile-accessibility/SKILL.md',
  '.agents/skills/darschin-browser-qa/SKILL.md',
  '.agents/skills/darschin-security-review/SKILL.md',
  '.agents/skills/darschin-quality-gate/SKILL.md',
  '.agents/skills/font-loading-and-performance/SKILL.md',
  '.agents/skills/international-typography/SKILL.md',
  'src/components/GuestHumanCheck.tsx',
  'src/components/AdminSmsCenter.tsx',
  'server/security/turnstile.ts',
  'server/sms/service.ts',
  'docs/REPOSITORY_STRUCTURE_FA.md',
  'scripts/legacy/README.md',
  'deploy/.env.vps.example',
];
const missing=required.filter(name=>!fs.existsSync(path.join(root,name)));
if (unsafe.length || missing.length || unexpectedRootFiles.length || extensionArchives.length > 1) {
  if (unsafe.length) console.error('One-off scripts must not be committed:',unsafe.join(', '));
  if (unexpectedRootFiles.length) console.error('Unexpected root-level files; update the root audit and allowlist intentionally:', unexpectedRootFiles.join(', '));
  if (extensionArchives.length > 1) console.error('Only one versioned legacy extension archive may remain at the repository root:', extensionArchives.join(', '));
  if (missing.length) console.error('Required structure missing:',missing.join(', '));
  process.exitCode=1;
} else {
  console.log('PASS: repository layout conventions, agent skills, documentation entrypoints, and root-file allowlist.');
  console.log('Run bun run repo:public-check before source publication; review Git history separately.');
}
