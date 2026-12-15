import {describe,it,expect} from 'vitest';
import {buildCohortHandoffCsv,cohortCsvCell} from '../src/domain/cohort-handoff-csv';
import {intakeCourses as courses} from '../src/demo/cohort-allocation-fixture';
const pattern={id:'p1',name:'=1+1',quota:50,selections:Object.fromEntries(courses.map(c=>[c.id,c.groups[0].id]))};
describe('synthetic cohort handoff CSV',()=>{
 it('escapes spreadsheet formula prefixes, whitespace and quotation marks',()=>{
  for(const s of ['=1+1',' +1','-1','@name','\tvalue','\nvalue'])expect(cohortCsvCell(s)).toBe('"\''+s+'"');
  expect(cohortCsvCell('a,"b"')).toBe('"a,""b"""');expect(cohortCsvCell(50)).toBe('"50"');
 });
 it('exports one record per selected course, with explicit partial coverage and synthetic disclaimer',()=>{
  const csv=buildCohortHandoffCsv(courses,400,[pattern])!;
  expect(csv.startsWith('\uFEFF')).toBe(true);
  expect(csv.trimEnd().split('\r\n')).toHaveLength(courses.length+1);
  expect(csv).toContain('نمونه؛ بدون رزرو یا ثبت رسمی');expect(csv).toContain('"400","50","350"');
  expect(csv).toContain('"\'=1+1"');expect(csv).toContain('1406/03/01');
 });
 it('revalidates and refuses empty, overcapacity, incomplete or unknown exam input',()=>{
  expect(buildCohortHandoffCsv(courses,400,[])).toBeNull();
  expect(buildCohortHandoffCsv(courses,400,[{...pattern,quota:101}])).toBeNull();
  expect(buildCohortHandoffCsv(courses,400,[{...pattern,selections:{}}])).toBeNull();
  const unknown=courses.map(c=>({...c,groups:c.groups.map(g=>({...g,exam:'unknown' as const}))}));
  expect(buildCohortHandoffCsv(unknown,400,[pattern])).toBeNull();
 });
});
