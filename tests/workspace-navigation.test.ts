import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { workspaceNavigation, workspaceRouteIsCurrent } from '../src/utils/workspace-navigation';

describe('shared workspace navigation contract', () => {
  it('keeps the admin entry conditional and the student and help entries stable', () => {
    expect(workspaceNavigation(false).map(item => item.path)).toEqual(['/dashboard', '/help']);
    expect(workspaceNavigation(true).map(item => item.path)).toEqual(['/dashboard', '/admin', '/help']);
  });
  it('recognizes only the actual route, not a substring or unrelated route', () => {
    const links = workspaceNavigation(true);
    for (const link of links) {
      expect(links.filter(item => workspaceRouteIsCurrent(link.path, item))).toEqual([link]);
      expect(workspaceRouteIsCurrent(link.path + '/', link)).toBe(true);
      expect(workspaceRouteIsCurrent(link.path + '-other', link)).toBe(false);
    }
    expect(links.some(item => workspaceRouteIsCurrent('/demo/student', item))).toBe(false);
  });
  it('uses the same navigation model in both presentations', () => {
    const nav = readFileSync(new URL('../src/components/Navbar.tsx', import.meta.url), 'utf8');
    expect(nav.match(/navigation\.map\(/g)).toHaveLength(2);
    expect(nav).toContain("matchMedia('(min-width: 1280px)')");
    expect(nav).toContain("desktop.removeEventListener('change', onDesktop)");
    expect(nav).toContain('document.body.style.overflow = oldOverflow');
    expect(nav).toContain('dialog.showModal()');
    expect(nav).toContain('onCancel=');
    expect(nav).toContain('onKeyDown={trapDrawerTab}');
    expect(nav).toContain('event.target === event.currentTarget');
  });
  it('keeps the skip-link focus action local to both routers and one extension modal owner', () => {
    const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
    expect(app).toContain('href="#darschin-page-content"');
    expect(app).toContain('event.preventDefault()');
    expect(app).toContain('target.focus(');
    expect(app).toContain('[data-workspace-main]');
    expect(app).not.toContain('<ExtensionModal');
  });
});
