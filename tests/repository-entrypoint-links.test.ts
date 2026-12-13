import { readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../', import.meta.url));
const maintained = [
  'README.md',
  'docs/design/AGENT_STUDY_PROTOCOL.md',
  'docs/design/LEARNING_SOURCES.md',
  'docs/maintenance/REPOSITORY_MAP.md',
  'docs/maintenance/DOCUMENT_CATALOG.md',
  'extension/README.md',
  'SECURITY.md',
  'docs/SECURITY_INCIDENT_RUNBOOK_20261101_FA.md',
  'docs/PUBLIC_HISTORY_RECOVERY_20261101_FA.md',
  'docs/SECURITY.md',
  'docs/OWNER_SECURITY_ACTION_CHECKLIST_FA.md',
  'docs/GUEST_API_ABUSE_STARTUP_GATE_FA.md',
  'docs/REPOSITORY_MAINTENANCE.md',
  'docs/PUBLIC_REPOSITORY_READINESS_20261101_FA.md',
  'docs/PUBLIC_STATIC_ALLOWLIST_SECURITY_20261101_FA.md',
  'docs/TAKIN_REFERENCE_SMS_CAPTCHA_FA.md',
  'docs/START_HERE.md',
  'docs/MODERN_ARCHITECTURE_TNA_INSPIRED_FA.md',
  'docs/UX_LIVE_DEMO_FEEDBACK_FA.md',
  'docs/GITHUB_PUBLICATION_LANGUAGE.md',
  'docs/PERSIAN_DOCUMENTATION_STANDARD_FA.md',
  'docs/PILOT_LAUNCH_FA.md',
  'docs/DEPLOYMENT.md',
  'docs/SHARED_VPS_GITHUB_OPERATIONS_2026-10-26_FA.md',
  'docs/QA_WITHOUT_ACTIONS_FA.md',
  'docs/SELF_HOSTING_OPEN_SOURCE_FA.md',
  'docs/PRODUCT_GUIDE_FA.md',
  'docs/PROJECT_STATUS.md',
  'docs/CHANGELOG.md',
  'docs/ADMIN_GRAPH_MOBILE_PRODUCT_REDESIGN_FA.md',
];

const prose = (source: string) => source.replace(/^```[^\n]*?\n[\s\S]*?^```[^\n]*$/gm, '');

const headingIds = (source: string) => {
  const counts = new Map<string, number>();
  const ids = new Set<string>();
  for (const match of prose(source).matchAll(/^#{1,6} +(.+?)(?: +#+)?$/gm)) {
    const slug = match[1].trim().toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replace(/ /g, '-');
    const count = counts.get(slug) ?? 0;
    counts.set(slug, count + 1);
    ids.add(count ? `${slug}-${count}` : slug);
  }
  return ids;
};

describe('maintained repository documentation navigation', () => {
  it.each(maintained)('%s points to existing local files and document sections', relative => {
    const source = resolve(root, relative);
    const markdown = prose(readFileSync(source, 'utf8'));
    const links = [...markdown.matchAll(/\[[^\]\n]+\]\(([^)\s]+)\)/g)].map(match => match[1]);
    for (const link of links) {
      // Hosted services have independent availability checks; never call them in CI.
      if (/^[a-z][a-z\d+.-]*:|^\/\//i.test(link)) continue;
      const [path, anchor] = link.split('#', 2);
      const target = path ? resolve(dirname(source), decodeURIComponent(path)) : source;
      const stat = statSync(target, { throwIfNoEntry: false });
      expect(stat?.isFile() || stat?.isDirectory() || false, `${relative} has a broken link: ${link}`).toBe(true);
      if (anchor && target.endsWith('.md')) {
        expect(headingIds(readFileSync(target, 'utf8')).has(decodeURIComponent(anchor)),
          `${relative} has a broken section link: ${link}`).toBe(true);
      }
    }
  });
});


describe('agent learning documentation navigation', () => {
  it.each([
    'docs/design/AGENT_STUDY_PROTOCOL.md',
    'docs/design/AGENT_SKILLS_TOOLKIT.md',
    'docs/design/WEB_PRODUCT_DESIGN_HANDBOOK.md',
    'docs/design/LEARNING_SOURCES.md',
    'docs/maintenance/REPOSITORY_MAP.md',
    'docs/maintenance/DOCUMENT_CATALOG.md',
    'docs/maintenance/WORK_REGISTER.md',
  ])('%s has only resolvable local Markdown links', relative => {
    const source = resolve(root, relative);
    const markdown = prose(readFileSync(source, 'utf8'));
    const links = [...markdown.matchAll(/\\[[^\\]\\n]+\\]\\(([^)\\s]+)\\)/g)].map(match => match[1]);
    for (const link of links) {
      if (/^[a-z][a-z\\d+.-]*:|^\\/\\//i.test(link)) continue;
      const [path] = link.split('#', 2);
      const target = path ? resolve(dirname(source), decodeURIComponent(path)) : source;
      expect(statSync(target, { throwIfNoEntry: false }), `${relative} has a broken link: ${link}`).toBeTruthy();
    }
  });
});
