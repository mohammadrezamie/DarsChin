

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
    const links = [...markdown.matchAll(/\[[^\]\n]+\]\(([^)\s]+)\)/g)].map(match => match[1]);
    for (const link of links) {
      if (/^[a-z][a-z\d+.-]*:|^\/\//i.test(link)) continue;
      const [path] = link.split('#', 2);
      const target = path ? resolve(dirname(source), decodeURIComponent(path)) : source;
      expect(statSync(target, { throwIfNoEntry: false }), `${relative} has a broken link: ${link}`).toBeTruthy();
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
    const links = [...markdown.matchAll(/\[[^\]\n]+\]\(([^)\s]+)\)/g)].map(match => match[1]);
    for (const link of links) {
      if (/^[a-z][a-z\d+.-]*:|^\/\//i.test(link)) continue;
      const [path] = link.split('#', 2);
      const target = path ? resolve(dirname(source), decodeURIComponent(path)) : source;
      expect(statSync(target, { throwIfNoEntry: false }), `${relative} has a broken link: ${link}`).toBeTruthy();
    }
  });
});
