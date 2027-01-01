import {describe,it,expect} from 'vitest';
import {buildDepartmentDraftExport} from '../src/domain/department-draft-export';
import type {DraftVersion} from '../src/domain/department-draft-workflow';
import {demoScope,demoDepartmentCourses as courses,demoSections as sections,demoTeachingResources as resources} from '../src/demo/department-planner-fixture';
const version:DraftVersion={revision:3,status:'approved',snapshot:{sections,resources},actorId:'PRIVATE-ACTOR',at:0,submittedBy:'PRIVATE-REVIEWER',note:'PRIVATE-NOTE'};
describe('saved synthetic department export',()=>{
 it('preserves both simultaneous classes in rows and standalone time geometry without private fields',()=>{
  const output=buildDepartmentDraftExport(demoScope,courses,version)!;
  expect(output.rows).toHaveLength(2);expect(output.csv.split('\r\n')).toHaveLength(4);
  expect(output.html.match(/<article /g)).toHaveLength(2);
  expect(output.html).toContain('right:180px');expect(output.html).toContain('right:0px');
  expect(output.csv).toContain('تأیید آزمایشی؛ غیررسمی');expect(output.html).toContain('نسخه 3');
  for(const field of ['PRIVATE-ACTOR','PRIVATE-REVIEWER','PRIVATE-NOTE','maxWeeklyMinutes','availability','eligibleCourseIds']){expect(output.csv).not.toContain(field);expect(output.html).not.toContain(field);}
 });
 it.each([
  ['draft','پیش‌نویس آزمایشی؛ غیررسمی'],
  ['submitted','در انتظار بررسی آزمایشی؛ غیررسمی'],
  ['returned','برگشت آزمایشی برای اصلاح؛ غیررسمی'],
  ['approved','تأیید آزمایشی؛ غیررسمی'],
 ] as const)('prints saved %s status consistently across both files', (status,label)=>{
  const output=buildDepartmentDraftExport(demoScope,courses,{...version,status})!;
  expect(output.csv).toContain(`"${label}","3","مدارهای الکتریکی"`);
  expect(output.html).toContain(`${label} · نسخه 3`);
  expect(output.rows.map(row=>[row.id,row.start,row.end,row.capacity])).toEqual([['s1','08:00','10:00',30],['s2','08:00','10:00',35]]);
  expect(output.csv).not.toContain('PRIVATE-NOTE');
  expect(output.html).not.toContain('PRIVATE-NOTE');
 });
 it('rejects unsaved or invalid snapshots and neutralizes formula and HTML injection',()=>{
  expect(buildDepartmentDraftExport(demoScope,courses,{...version,revision:0})).toBeNull();
  expect(buildDepartmentDraftExport(demoScope,courses,{...version,snapshot:{sections:[{...sections[0],capacity:null}],resources}})).toBeNull();
  const output=buildDepartmentDraftExport(demoScope,courses.map(c=>c.id==='circuits'?{...c,name:'=HYPERLINK("<script>")'}:c),version)!;
  expect(output.csv).toContain("'=HYPERLINK(");expect(output.html).not.toContain('<script>');expect(output.html).toContain('&lt;script&gt;');
 });
});
