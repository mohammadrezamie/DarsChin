import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { StudentMobileDock } from '../src/components/StudentMobileDock';
import {studentWorkspaceItems,visibleStudentWorkspaceItems,studentDockItems} from '../src/components/student-workspace-items';
import {STUDENT_WORKSPACE_IDS} from '../src/utils/student-workspace-navigation';

const source = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

describe('real student mobile workspace dock', () => {
  it('renders three thumb-friendly destinations and one clearly labelled secondary menu', () => {
    const html = renderToStaticMarkup(<StudentMobileDock
      active="offerings" demandAvailable={false} onSelect={() => {}} />);
    expect(html).toContain('aria-label="دسترسی سریع میز کار دانشجو"');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('بخش‌های بیشتر میز کار');
    expect(html).toContain('دروس');
    expect(html).toContain('برنامه');
    expect(html).toContain('صف ثبت');
    expect(html).toContain('min-h-14');
    expect(html).toContain('grid-cols-4');
    expect(html).toContain('safe-area-inset-bottom');
    expect((html.match(/<button/g) ?? [])).toHaveLength(4);
  });

  it('highlights the overflow destination when another workspace is selected', () => {
    const html = renderToStaticMarkup(<StudentMobileDock active="support"
      demandAvailable onSelect={() => {}} />);
    expect(html).toContain('بیشتر');
    expect(html).toContain('bg-teal-50');
    expect(html).toContain('dc-student-dock');
    expect(html).not.toContain('aria-expanded="true"');
  });

  it('uses the native modal with inert background, Escape and no manual scroll or focus trap', () => {
    const s = source('src/components/StudentMobileDock.tsx');
    expect(s).toContain('<dialog ref={sheetRef}');
    expect(s).toContain('dialog.showModal()');
    expect(s).toContain('onClose=');
    expect(s).toContain('aria-controls={expanded?sheetId:undefined}');
    expect(s).not.toContain('role="dialog"');
    expect(s).not.toContain('aria-modal="true"');
    expect(s).not.toContain('document.body.style.overflow');
    expect(s).not.toContain("event.key === 'Escape'");
    expect(s).not.toContain("event.key !== 'Tab'");
    expect(s).toContain('disabled={disabled}');
    expect(s).toContain("item.id === 'demand' && !demandAvailable");
    expect(s).toContain('outsidePress.current&&outside(event)');
    const css=source('src/index.css');
    expect(css).toContain('.dc-student-native-sheet[open]');
    expect(css).toContain('.dc-student-native-sheet::backdrop');
    expect(css).toContain('overscroll-behavior:contain');
  });

  it('does not scroll the entire document when moving the selected tab', () => {
    const s = source('src/components/StudentDashboard.tsx');
    expect(s).toContain('const strip = tabStripRef.current');
    expect(s).toContain('strip.scrollBy({ left: delta');
    expect(s).not.toContain('button.scrollIntoView(');
    expect(s).toContain('<StudentMobileDock active={activeTab}');
    expect(s).toContain('workspaceRef.current?.scrollIntoView');
    expect(s).toContain('scroll-mt-6');
    expect(s).toContain('pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))]');
  });

  it('prevents overlapping sticky headers between the demo banner and the desktop workspace tabs', () => {
    const demo = source('src/pages/DemoWorkspace.tsx');
    const student = source('src/components/StudentDashboard.tsx');
    expect(demo).not.toContain('md:sticky md:top-0');
    expect(student).toContain('const location = useLocation();');
    expect(student).toContain("location.pathname.startsWith('/demo/')");
    expect(student).toContain("isBrowserDemo ? 'md:top-0' : ''");
    expect(student).toContain('sticky top-[68px]');
  });

  it('compresses repetitive intro content while retaining full academic details on demand', () => {
    const student = source('src/components/StudentDashboard.tsx');
    const demo = source('src/pages/DemoWorkspace.tsx');
    expect(student).toContain('<summary className="flex min-h-11');
    expect(student).toContain('جزئیات پیشرفت تحصیلی');
    expect(demo).toContain('داده‌ها آزمایشی‌اند · توضیحات');
    expect(demo).toContain('md:pb-6');
    const toolbar = demo.split('\n').find(line => line.includes('ابزارهای دموی درس‌چین') && line.includes('flex-wrap'));
    expect(toolbar).toBeDefined();
    for (const token of ['min-w-0', 'w-full', 'max-w-full', 'flex-wrap']) expect(toolbar).toContain(token);
    expect(toolbar).not.toContain('flex-nowrap');
    expect(toolbar).not.toContain('darschin-scroll-x');
    expect(demo).toContain('onClick={() => setResetConfirm(true)}');
  });
});

it('shares the same eight destination identities and keeps the legacy product-only exclusions',()=>{
 expect(studentWorkspaceItems.map(item=>item.id)).toEqual([...STUDENT_WORKSPACE_IDS]);
 expect(visibleStudentWorkspaceItems(false).map(item=>item.id)).toEqual(['offerings','schedule','registration','passed','demand','support']);
 expect(studentDockItems(true).primary.map(item=>item.id)).toEqual(['offerings','schedule','registration']);
 expect(studentDockItems(true).secondary.map(item=>item.id)).toEqual(['recommendations','wishlist','passed','demand','support']);
 expect(new Set(studentWorkspaceItems.map(item=>item.id)).size).toBe(8);
});
it('closes the native mobile modal and moves focus to the desktop route after resize',()=>{
 const s=source('src/components/StudentMobileDock.tsx');
 expect(s).toContain("window.matchMedia('(min-width: 768px)')");
 expect(s).toContain("desktop.removeEventListener('change',onResize)");
 expect(s).toContain("window.removeEventListener('resize',onResize)");
 expect(s).toContain('dialog.close();outsidePress.current=false;setExpanded(false)');
 expect(s).toContain("button[aria-current=\"page\"]:not([disabled])");
 expect(s).toContain('moreRef.current?.focus({preventScroll:true})');
 expect(s).toContain('selected?.focus({preventScroll:true})');
 const dashboard=source('src/components/StudentDashboard.tsx');
 expect(dashboard).toContain('visibleStudentWorkspaceItems(vahedchiProduct)');
 expect(dashboard).toContain('vh-student-desktop-grid');
});
