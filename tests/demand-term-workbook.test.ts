import {describe,it,expect} from 'vitest';
import AdmZip from 'adm-zip';
import {buildTermAggregateWorkbook} from '../src/domain/demand-workbook';
describe('term aggregate workbook',()=>{
 it('writes RTL numeric unique counts and literal untrusted labels',()=>{
 const bytes=buildTermAggregateWorkbook({surveyIds:['s1','s2'],participantCount:1,submittedResponseCount:2,withRequests:1,withoutRequests:0,forms:[{surveyId:'s1',participantCount:1},{surveyId:'s2',participantCount:1}],cohorts:[{entryYearId:null,participantCount:1,byCourse:[{courseId:'a',count:1}]}],byCourse:[{courseId:'a',count:1}]},'term',()=> '=form',()=> '=course',id=>id,'2026-12-06T00:00:00Z');
 const zip=new AdmZip(Buffer.from(bytes));
 const records=zip.readAsText('xl/worksheets/sheet2.xml');
 expect(records).toContain('rightToLeft="1"');
 expect(records).toContain('=course');
 expect(records).toContain('<v>1</v>');
 expect(records).not.toContain('<f>');
 expect(zip.readAsText('xl/worksheets/sheet1.xml')).toContain('=form');
 });
});
