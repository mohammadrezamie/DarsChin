import type {DemandSurvey} from '../types';
import {validComparisonReport,type ComparisonReport} from './demand-comparison';
import {storeWorkbookParts} from './workbook-store';
import {participationWorkbookRows,questionWorkbookRows,dependencyWorkbookRows} from './demand-workbook-sections';

export const demandWorkbookMime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
type Cell=string|number|null;
type CourseRow=ComparisonReport['byCourse'][number]&{selfReportedFinalSemester:number};
type AggregateReport=Omit<ComparisonReport,'byCourse'>&{byCourse:CourseRow[]};
const nonnegative=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
export function validDemandWorkbookReport(value:unknown,survey:DemandSurvey):value is AggregateReport{
  if(survey.status==='DRAFT'||survey.courseIds.length>100||!validComparisonReport(value,survey))return false;
  return value.byCourse.every(row=>{
    const final=(row as CourseRow).selfReportedFinalSemester;
    return nonnegative(final)&&final<=row.count;
  });
}
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const pkg='http://schemas.openxmlformats.org/package/2006/relationships';
const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function escapeText(value:string){
  // Literal inline strings never become formulas; neutralize Excel's escaped
  // character syntax and remove code points that XML 1.0 cannot represent.
  const safe=[...value].filter(ch=>{const n=ch.codePointAt(0)!;return n===9||n===10||n===13||
    n>=32&&n<=0xd7ff||n>=0xe000&&n<=0xfffd||n>=0x10000&&n<=0x10ffff;}).join('').slice(0,32000);
  return safe.replace(/_x([0-9a-f]{4})_/gi,'_x005F_x$1_').replace(/&/g,'&amp;')
    .replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
}
function sheet(rows:readonly Cell[][],widths:readonly number[],filter=false,percentColumns:readonly number[]=[]){
  const rowXml=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>{
    if(v===null)return '';
    const address=String.fromCharCode(65+j)+(i+1),style=i===0?1:percentColumns.includes(j)&&typeof v==='number'?2:0;
    return '<c r="'+address+'" s="'+style+'"'+(typeof v==='number'?'><v>'+v+'</v></c>':
      ' t="inlineStr"><is><t xml:space="preserve">'+escapeText(v)+'</t></is></c>');
  }).join('')+'</row>').join('');
  return xml+'<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0" rightToLeft="1">'+
    (filter?'<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>':'')+
    '</sheetView></sheetViews><cols>'+widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+
    '</cols><sheetData>'+rowXml+'</sheetData>'+
    (filter?'<autoFilter ref="A1:'+String.fromCharCode(64+widths.length)+rows.length+'"/>':'')+'</worksheet>';
}
const styles=xml+'<styleSheet xmlns="'+ns+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts>'+
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF115E59"/><bgColor indexed="64"/></patternFill></fill></fills>'+
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
  '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>'+
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

export function buildDemandWorkbook(survey:DemandSurvey,report:unknown,scopeLabel:string,
  courseLabel:(id:string)=>{name:string;code:string},exportedAt:string):ArrayBuffer|null{
  if(!validDemandWorkbookReport(report,survey))return null;
  const overview:Cell[][]=[
    ['مشخصات گزارش','مقدار'],['عنوان فرم',survey.title],['شناسه فرم',survey.id],['حوزه آموزشی',scopeLabel],
    ['شناسه دانشگاه',survey.universityId],['شناسه واحد',survey.campusId],['شناسه مقطع',survey.degreeLevelId],
    ['شناسه رشته',survey.majorId],['شناسه چارت',survey.curriculumId||'نامشخص'],
    ['شناسه ورودی',survey.entryYearIds.join('، ')],['شناسه گرایش',survey.trackIds.join('، ')||'مشترک'],
    ['شناسه نیمسال',survey.targetTermId],['وضعیت فرم',survey.status],['زمان دریافت فایل (UTC)',exportedAt],
    ['تعداد پاسخ‌دهندگان',report.participantCount],['تعداد درس‌های فرم',survey.courseIds.length],
    ['توضیح','گزارش تجمیعیِ آخرین داده نمایش‌داده‌شده؛ تقاضا ثبت‌نام قطعی نیست.'],
    ['مخرج درصد','تعداد پاسخ‌دهندگان همین فرم؛ درصد در صورت نبود پاسخ خالی است.'],
    ['حدنصاب','صفر به معنی حدنصاب تعریف‌نشده است.'],
    ['محرمانگی','نام، شماره دانشجویی، شناسه و متن پاسخ دانشجویان در این فایل نیست.'],
  ];
  const courses:Cell[][]=[['نام درس','کد درس','تعداد تقاضا','سهم از پاسخ‌دهندگان','حدنصاب پیشنهادی','فاصله تا حدنصاب','خوداظهاری ترم آخر','وضعیت']];
  for(const row of report.byCourse){
    const label=courseLabel(row.courseId);
    courses.push([label.name||row.courseId,label.code||row.courseId,row.count,
      report.participantCount===0?null:row.count/report.participantCount,row.threshold,
      row.threshold===0?null:Math.max(0,row.threshold-row.count),row.selfReportedFinalSemester,
      row.threshold===0?'حدنصاب تعریف نشده':row.count>=row.threshold?'رسیده به حدنصاب':'کمتر از حدنصاب']);
  }
  overview.push(['تحلیل وابستگی','وابستگی ساختاری احتمالی است؛ نه تعداد دانشجویان محروم از ثبت‌نام.'],
    ['آمار سؤال','درصد تکمیل بر اساس مشمولان و سهم گزینه بر اساس پاسخ معتبر همان سؤال است.'],
    ['وضعیت داده','برگه فاقد داده معتبر با پیام صریح مشخص می‌شود؛ صفر جایگزین داده ناموجود نیست.']);
  const sheets=[
    {name:'مشخصات گزارش',content:sheet(overview,[30,88])},
    {name:'آمار دروس',content:sheet(courses,[36,18,16,24,20,20,22,32],true,[3])},
    {name:'مشارکت',content:sheet(participationWorkbookRows(report),[58,22])},
    {name:'آمار سؤال‌ها',content:sheet(questionWorkbookRows(survey,report),[42,20,16,16,20,42,18,24],true,[4,7])},
    {name:'وابستگی دروس',content:sheet(dependencyWorkbookRows(survey,report,id=>courseLabel(id).name||id),[36,22,28,20,24,18,60,54],true)},
  ];
  const entries=new Map<string,string>([
    ['[Content_Types].xml',xml+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>'],
    ['_rels/.rels',xml+'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml',xml+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><bookViews><workbookView/></bookViews><sheets>'+sheets.map((s,i)=>'<sheet name="'+escapeText(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels',xml+'<Relationships xmlns="'+pkg+'">'+sheets.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="rId'+(sheets.length+1)+'" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>'],
    ['xl/styles.xml',styles],
  ]);
  sheets.forEach((s,i)=>entries.set('xl/worksheets/sheet'+(i+1)+'.xml',s.content));
  return storeWorkbookParts(entries);
}
