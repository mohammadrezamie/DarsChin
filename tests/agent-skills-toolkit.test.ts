import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const skillRoot = resolve(root, '.agents/skills');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');
const required = [
  "frontend-design",
  "vahedchi-product-design",
  "vahedchi-modern-web",
  "vahedchi-web-interface-audit",
  "vahedchi-visual-qa",
  "vahedchi-quality-engineering",
  "vahedchi-secure-engineering",
  "darschin-visual-design",
  "darschin-mobile-accessibility",
  "darschin-browser-qa",
  "darschin-security-review",
  "darschin-quality-gate",
  "font-loading-and-performance",
  "international-typography",
  "vahedchi-art-direction",
  "vahedchi-character-craft",
  "vahedchi-data-presentation",
  "vahedchi-performance-review",
  "vahedchi-discovery-quality",
  "vahedchi-design-debt"
];

describe('mandatory agent learning library', () => {
  it('contains every required skill with unique, valid frontmatter', () => {
    const directories = readdirSync(skillRoot, { withFileTypes: true })
      .filter(entry => entry.isDirectory())
      .map(entry => entry.name);
    const names: string[] = [];
    for (const skill of required) {
      expect(directories, `missing skill directory: ${skill}`).toContain(skill);
      const source = read(`.agents/skills/${skill}/SKILL.md`);
      const name = source.match(/^name: ([a-z0-9-]+)$/m)?.[1];
      const description = source.match(/^description: .+$/m)?.[0];
      expect(source.startsWith('---\n')).toBe(true);
      expect(name).toBe(skill);
      expect(description).toBeTruthy();
      names.push(name ?? '');
    }
    expect(new Set(names).size).toBe(required.length);
  });

  it('preserves upstream license and provenance for vendored skills', () => {
    for (const skill of ['font-loading-and-performance', 'international-typography']) {
      const base = `.agents/skills/${skill}/`;
      expect(read(base + 'LICENSE')).toContain('MIT License');
      expect(read(base + 'UPSTREAM.md')).toContain('name: ' + skill);
      expect(read(base + 'SKILL.md')).toContain('UPSTREAM.md');
    }
    expect(read('.agents/skills/frontend-design/LICENSE.txt')).toContain('Apache License');
    expect(read('.agents/skills/vahedchi-web-interface-audit/LICENSE')).toContain('MIT License');
    expect(read('.agents/skills/vahedchi-modern-web/LICENSE.md')).toContain('Creative Commons Attribution 4.0 International');
  });

  it('connects the toolkit, handbook, study protocol, and agent contract', () => {
    const agents = read('AGENTS.md');
    const protocol = read('docs/design/AGENT_STUDY_PROTOCOL.md');
    const sources = read('docs/design/LEARNING_SOURCES.md');
    const toolkit = read('docs/design/AGENT_SKILLS_TOOLKIT.md');
    const handbook = read('docs/design/WEB_PRODUCT_DESIGN_HANDBOOK.md');
    for (const skill of required) {
      expect(agents + protocol + toolkit).toContain(skill);
    }
    expect(agents).toContain('AGENT_STUDY_PROTOCOL.md');
    expect(protocol).toContain('AGENT_SKILLS_TOOLKIT.md');
    expect(sources).toContain('GoogleChrome/modern-web-guidance');
    expect(sources).toContain('jpoindexter/typography-skills');
    expect(sources).toContain('615006a142464d1a5abfa16304fbafa5e2ffef20');
    expect(toolkit).toContain('382891f72ed0c86fd8519a20f88feea553fe5113');
    expect(handbook).toContain('WCAG 2.2');
    expect(handbook).toContain('Core Web Vitals');
  });

  it('keeps the study workflow read-only and free of PR checkout execution', () => {
    const workflow = read('.github/workflows/agent-study-evidence.yml');
    expect(workflow).not.toContain('pull_request_target');
    expect(workflow.match(/if: github.event_name == 'pull_request'/g)).toHaveLength(2);
    expect(workflow).toContain('pull_request:');
    expect(workflow).toContain('pull-requests: read');
    expect(workflow).toContain('permissions: {}');
    expect(workflow).not.toContain('contents: read');
    expect(workflow).not.toContain('contents: write');
    expect(workflow).not.toContain('actions/checkout');
    expect(workflow).toContain('GH_TOKEN');
  });
});


it('records exact source and distinct scope for each complementary adaptation',()=>{
 const audit=read('docs/design/CROSS_PROJECT_SKILL_AUDIT_20261214.md');
 for(const name of required.slice(-6)){
  const skill=read('.agents/skills/'+name+'/SKILL.md');expect(skill).toContain('## Provenance');expect(skill).toMatch(/github\.com\/mohammadrezamie\/[^/]+\/blob\/[0-9a-f]{40}\//);
 }
 for(const name of ['tnacompany','mano-studio','cleanmind-ai-lab','takin-qa','takin-ui','takin-toolkit','takin-docs-tools'])expect(audit).toContain(name);
 expect(audit).toContain('No other repository was modified');
});


it('keeps the complete installed entrypoint catalog and read-only declaration gate in sync',()=>{
 const catalog=JSON.parse(read('.agents/skill-catalog.json')) as {version:string;skills:{name:string;path:string}[]};
 const actual=readdirSync(skillRoot,{withFileTypes:true}).filter(entry=>entry.isDirectory()&&existsSync(resolve(skillRoot,entry.name,'SKILL.md'))).map(entry=>entry.name).sort();
 expect(catalog.skills.map(s=>s.name).sort()).toEqual(actual);
 expect(new Set(catalog.skills.map(s=>s.name)).size).toBe(actual.length);
 const workflow=read('.github/workflows/agent-study-evidence.yml');
 expect(workflow).toContain('Skill catalog version: '+catalog.version);
 expect(workflow).toContain('Studied every installed skill entrypoint');
 for(const skill of catalog.skills){
  expect(skill.path).toBe('.agents/skills/'+skill.name+'/SKILL.md');
  expect(read(skill.path)).toMatch(/^name: [a-z0-9-]+$/m);
  expect(workflow).toContain('"'+skill.name+'"');
 }
 expect(read('.github/PULL_REQUEST_TEMPLATE.md')).toContain(catalog.version);
});
it('disables automatic Vercel Git deployments during development',()=>{
 expect(JSON.parse(read('vercel.json')).git.deploymentEnabled).toBe(false);
 expect(read('AGENTS.md')).toContain('OWN-VAHEDCHI-VERCEL-STABLE-ONLY-20261214');
});


it('binds study declaration to the actual PR head and runs offline preflight',()=>{
 const workflow=read('.github/workflows/agent-study-evidence.yml');
 expect(workflow).toContain('github.event.pull_request.head.sha');
 expect(workflow).toContain('Skill study head:');
 expect(workflow).toContain('os.environ["PR_HEAD"]');
 const scripts=JSON.parse(read('package.json')).scripts;
 expect(scripts['skills:study']).toContain('--study');
 expect(scripts['skills:check']).toContain('--check');
 expect(read('scripts/verify.cjs')).toContain("['run', 'skills:check']");
});
