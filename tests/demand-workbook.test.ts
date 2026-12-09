import {describe,expect,it} from 'vitest';
import AdmZip from 'adm-zip';
import {buildDemandWorkbook,validDemandWorkbookReport,buildParticipantWorkbook} from '../src/domain/demand-workbook';
import type {DemandSurvey} from '../src/types';
const survey:DemandSurvey={id:'survey',title:'Synthetic & <demand>',description:'not exported',targetTermId:'t',
 universityId:'u',campusId:'c',degreeLevelId:'d',majorId:'m',curriculumId:'chart',entryYearIds:['y'],trackIds:[],
 courseIds:['a','b'],recommendedMinimumByCourse:{a:3,b:0},status:'CLOSED',createdBy:'manager',
 createdAt:'2026-01-01',updatedAt:'2026-01-01'};
const report={surveyId:'survey',participantCount:4,byCourse:[
 {courseId:'a',count:3,threshold:3,selfReportedFinalSemester:1,studentNumber:'PRIVATE-ROW'},
 {courseId:'b',count:0,threshold:0,selfReportedFinalSemester:0}],
 studentName:'PRIVATE-NAME',byQuestion:[{rawAnswer:'PRIVATE-TEXT'}]};
const label=(id:string)=>({name:id==='a'?'=HYPERLINK("https://example.invalid","test") & <x>':'درس آزمایشگاه',code:id==='a'?'00123':'@CODE'});
const build=(s=survey,r:unknown=report)=>buildDemandWorkbook(s,r,'Synthetic scope',label,'2026-12-05T00:00:00.000Z');
describe('aggregate demand XLSX export',()=>{
 it('generates a valid ZIP containing the workbook, relationships, styles and two RTL sheets',()=>{
  const data=build()!;const zip=new AdmZip(Buffer.from(data));
  expect(zip.getEntries().map(e=>e.entryName).sort()).toEqual(['[Content_Types].xml','_rels/.rels','xl/_rels/workbook.xml.rels','xl/styles.xml','xl/workbook.xml','xl/worksheets/sheet1.xml','xl/worksheets/sheet2.xml'].sort());
  expect(zip.test()).toBe(true);
  expect(zip.readAsText('xl/workbook.xml')).toContain('آمار دروس');
  expect(zip.readAsText('xl/worksheets/sheet2.xml')).toContain('rightToLeft="1"');
  expect(zip.readAsText('xl/worksheets/sheet2.xml')).toContain('autoFilter ref="A1:H3"');
 });
 it('keeps codes and untrusted text as literal strings, while counts and percentages are numeric',()=>{
  const xml=new AdmZip(Buffer.from(build()!)).readAsText('xl/worksheets/sheet2.xml');
  expect(xml).toContain('t="inlineStr"');
  expect(xml).toContain('00123');
  expect(xml).toContain('=HYPERLINK(&quot;https://example.invalid&quot;,&quot;test&quot;) &amp; &lt;x&gt;');
  expect(xml).toContain('<c r="C2" s="0"><v>3</v></c>');
  expect(xml).toContain('<c r="D2" s="2"><v>0.75</v></c>');
  expect(xml).not.toMatch(/<f(?:\s|>)/);
  expect(xml).not.toContain('hyperlinks');
 });
 it('exports only explicitly allowed aggregates and metadata, not extra personal fields',()=>{
  const zip=new AdmZip(Buffer.from(build()!));
  const all=zip.getEntries().map(e=>e.getData().toString('utf8')).join('');
  expect(all).toContain('Synthetic &amp; &lt;demand&gt;');
  expect(all).not.toMatch(/PRIVATE-ROW|PRIVATE-NAME|PRIVATE-TEXT|not exported/);
 });
 it('leaves undefined shares and gaps blank instead of manufacturing zero percentages',()=>{
  const empty={...report,participantCount:0,byCourse:report.byCourse.map(row=>({...row,count:0,selfReportedFinalSemester:0}))};
  const xml=new AdmZip(Buffer.from(build(survey,empty)!)).readAsText('xl/worksheets/sheet2.xml');
  expect(xml).not.toContain('r="D2"');expect(xml).not.toContain('r="D3"');expect(xml).not.toContain('r="F3"');
  expect(xml).toContain('<c r="C2" s="0"><v>0</v></c>');
 });
 it('rejects draft, wrong survey, inconsistent thresholds or invalid final-semester counts',()=>{
  expect(build({...survey,status:'DRAFT'})).toBeNull();
  expect(build(survey,{...report,surveyId:'foreign'})).toBeNull();
  expect(build(survey,{...report,byCourse:[{...report.byCourse[0],threshold:2},report.byCourse[1]]})).toBeNull();
  expect(build(survey,{...report,byCourse:[{...report.byCourse[0],selfReportedFinalSemester:4},report.byCourse[1]]})).toBeNull();
  expect(validDemandWorkbookReport(report,survey)).toBe(true);
 });
});

it('labels historical response totals separately from unique students in private XLSX',()=>{
  const row={studentName:'Synthetic',studentNumber:'00123',cohortId:'y',cohortLabel:'Year',declaredTrackId:null,declaredTrackLabel:null,anticipatedGraduation:'UNKNOWN' as const,updatedAt:'2026-01-01',courses:[],majorLabel:'Synthetic major',degreeLabel:'Synthetic degree'};
  const zip=new AdmZip(Buffer.from(buildParticipantWorkbook('group',[row,row],undefined,1)));
  const overview=zip.readAsText('xl/worksheets/sheet1.xml');
  const records=zip.readAsText('xl/worksheets/sheet2.xml');
  expect(overview).toContain('تعداد سوابق پاسخ');expect(overview).toContain('تعداد دانشجویان یکتا');
  expect(records).toContain('Synthetic major');expect(records).toContain('Synthetic degree');
  expect(records).toContain('autoFilter ref="A1:J3"');
});
