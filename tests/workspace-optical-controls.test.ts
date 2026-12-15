import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
const read=(p:string)=>readFileSync(p,'utf8');
describe('workspace optical controls',()=>{
 it('shares capsule styles with schedule and registration without changing semantic controls',()=>{
  const schedule=read('src/components/SmartScheduleBuilder.tsx');
  const queue=read('src/components/RegistrationLaunchpad.tsx');
  expect(schedule).toContain('dc-glass-choice');
  expect(schedule).toContain('aria-pressed={maxDays===n}');
  expect(schedule).toContain('dc-primary-action');
  expect(queue).toContain('aria-pressed={sortMode}');
  expect(queue).toContain('const copyReady=rulesReady&&progressReady&&!analysisRefreshing&&!planBusy&&!sortMode;');
  expect(queue).toContain('disabled={!copyReady||!next?.copyCode}');
  expect(queue).toContain('dc-secondary-action');
  expect(read('src/components/StudentMobileDock.tsx')).toContain('dc-dock-more');
 });
 it('keeps focus and accessible alternatives',()=>{
  const css=read('src/index.css');
  expect(css).toContain('.dc-glass-choice[aria-pressed="true"]');
  expect(css).toContain('.dc-glass-choice:focus-visible');
  expect(css).toContain('prefers-reduced-motion: reduce');
  expect(css).toContain('forced-colors: active');
 });
});
