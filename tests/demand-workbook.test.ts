import {describe,expect,it} from 'vitest';
import AdmZip from 'adm-zip';
import {buildDemandWorkbook,validDemandWorkbookReport} from '../src/domain/demand-workbook';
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
 it('generates a valid ZIP containing the workbook, relationships, styles and five RTL sheets',()=>{
  const data=build()!;const zip=new AdmZip(Buffer.from(data));
  expect(zip.getEntries().map(e=>e.entryName).sort()).toEqual(['[Content_Types].xml','_rels/.rels','xl/_rels/workbook.xml.rels','xl/styles.xml','xl/workbook.xml','xl/worksheets/sheet1.xml','xl/worksheets/sheet2.xml','xl/worksheets/sheet3.xml','xl/worksheets/sheet4.xml','xl/worksheets/sheet5.xml'].sort());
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
 it('includes validated participation, conditional question aggregates and scoped dependency data only',()=>{
  const questions:NonNullable<DemandSurvey['questions']>=[
   {id:'choice',kind:'single_choice',title:'Choice',required:false,options:['Yes','No']},
   {id:'reason',kind:'short_text',title:'Reason',required:false,visibleWhen:{questionId:'choice',equals:'Yes'}},
  ];
  const s={...survey,questions};
  const full={...report,participation:{withCourseRequests:3,withoutCourseRequests:1,totalCourseRequests:3,graduationYes:1,graduationNo:2,graduationUnknown:1},
    byQuestion:[{id:'choice',title:'Choice',kind:'single_choice',visibleCount:4,answeredCount:2,textAnswersPrivate:false,options:[{label:'Yes',count:1},{label:'No',count:1}]},
      {id:'reason',title:'Reason',kind:'short_text',visibleCount:1,answeredCount:1,textAnswersPrivate:true,options:[],rawAnswer:'PRIVATE-TEXT'}],
    dependency:{status:'ready',curriculumId:'chart',version:'v1',trackId:null,hasChoices:true,unavailableCourseIds:[],
      rows:[{courseId:'a',directDependents:1,downstreamCount:1,longestChain:1,downstreamIds:['b']},{courseId:'b',directDependents:0,downstreamCount:0,longestChain:0,downstreamIds:[]}]}
  };
  const zip=new AdmZip(Buffer.from(build(s,full)!));
  expect(zip.readAsText('xl/worksheets/sheet3.xml')).toContain('جمع درخواست درس');
  const q=zip.readAsText('xl/worksheets/sheet4.xml');
  expect(q).toContain('<c r="E2" s="2"><v>0.5</v></c>');expect(q).toContain('<c r="H2" s="2"><v>0.5</v></c>');
  expect(q).toContain('متن پاسخ خصوصی است');expect(q).not.toContain('PRIVATE-TEXT');
  const d=zip.readAsText('xl/worksheets/sheet5.xml');expect(d).toContain('v1');expect(d).toContain('شامل مسیرهای احتمالی');
  const invalid=new AdmZip(Buffer.from(build(s,{...full,byQuestion:[{...full.byQuestion[0],options:[{label:'PRIVATE-TEXT',count:1},{label:'No',count:1}]},full.byQuestion[1]],dependency:{...full.dependency,curriculumId:'other'},participation:{...full.participation,totalCourseRequests:99}})!));
  for(const n of [3,4,5])expect(invalid.readAsText('xl/worksheets/sheet'+n+'.xml')).toContain('داده معتبر در دسترس نیست');
  expect(invalid.getEntries().map(e=>e.getData().toString('utf8')).join('')).not.toContain('PRIVATE-TEXT');
 });
 it('rejects draft, wrong survey, inconsistent thresholds or invalid final-semester counts',()=>{
  expect(build({...survey,status:'DRAFT'})).toBeNull();
  expect(build(survey,{...report,surveyId:'foreign'})).toBeNull();
  expect(build(survey,{...report,byCourse:[{...report.byCourse[0],threshold:2},report.byCourse[1]]})).toBeNull();
  expect(build(survey,{...report,byCourse:[{...report.byCourse[0],selfReportedFinalSemester:4},report.byCourse[1]]})).toBeNull();
  expect(validDemandWorkbookReport(report,survey)).toBe(true);
 });
});
