import {describe,it,expect} from 'vitest';
import AdmZip from 'adm-zip';
import {buildParticipantWorkbook} from '../src/domain/demand-workbook';
import {participantCsv,type DemandParticipantPage} from '../src/domain/demand-participants';
const rows:DemandParticipantPage['rows']=[{studentName:'=formula',studentNumber:'001234',cohortId:'y',cohortLabel:'1403',declaredTrackId:null,declaredTrackLabel:null,anticipatedGraduation:'UNKNOWN',updatedAt:'2026-01-01',courses:[{id:'a',name:'A',code:'001'},{id:'b',name:'B',code:'002'}]},{studentName:'Empty',studentNumber:'009999',cohortId:'y',cohortLabel:'1403',declaredTrackId:null,declaredTrackLabel:null,anticipatedGraduation:'NO',updatedAt:'2026-01-01',courses:[]}];
describe('private participant exports',()=>{
 it('generates literal RTL XLSX with leading zeros and empty respondents',()=>{
  const zip=new AdmZip(Buffer.from(buildParticipantWorkbook('s',rows)));
  expect(zip.test()).toBe(true);
  const sheet=zip.readAsText('xl/worksheets/sheet2.xml');
  const empty=zip.readAsText('xl/worksheets/sheet3.xml');
  expect(sheet).toContain('rightToLeft="1"');expect(empty).toContain('rightToLeft="1"');
  expect(sheet).toContain('001234');expect(sheet).not.toContain('009999');
  expect(empty).toContain('009999');expect(empty).not.toContain('001234');
  expect(sheet).not.toContain('بدون درس درخواستی');expect(empty).toContain('بدون درس درخواستی');
  expect(sheet).toContain('=formula');expect(sheet).not.toMatch(/<f(?:\s|>)/);expect(empty).not.toMatch(/<f(?:\s|>)/);
 });
 it('guards CSV formulas and limits a selected course to matching course rows',()=>{
  const csv=participantCsv(rows.slice(0,1),'a');
  expect(csv).toContain('"\'=formula"');expect(csv).toContain('"001"');expect(csv).not.toContain('"002"');
 });
});
