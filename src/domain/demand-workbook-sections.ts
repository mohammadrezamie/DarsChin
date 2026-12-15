import type {DemandSurvey} from '../types';
import {parseDemandQuestions} from './demand-form';
type Cell=string|number|null;
type ExtraReport={participantCount:number;byCourse:readonly {courseId:string;count:number}[];participation?:unknown;byQuestion?:unknown;dependency?:unknown};
const nat=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const unavailable='داده معتبر در دسترس نیست';
export function participationWorkbookRows(report:ExtraReport):Cell[][]{
  const header=['شاخص مشارکت','تعداد'];
  const p=report.participation;
  const keys=['withCourseRequests','withoutCourseRequests','totalCourseRequests','graduationYes','graduationNo','graduationUnknown'] as const;
  if(!record(p)||!keys.every(k=>nat(p[k])))return [header,[unavailable,null]];
  const n=keys.map(k=>p[k] as number);
  if(n[0]+n[1]!==report.participantCount||n[3]+n[4]+n[5]!==report.participantCount||
    !Number.isSafeInteger(n[2])||n[2]!==report.byCourse.reduce((sum,row)=>sum+row.count,0)||n[0]>n[2]||
    n[2]>n[0]*report.byCourse.length||report.byCourse.some(row=>row.count>n[0]))return [header,[unavailable,null]];
  return [header,...['دارای تقاضای درس','بدون تقاضای درس','جمع درخواست درس (نه دانشجوی یکتا)','خوداظهاری ترم آخر: بله','خوداظهاری ترم آخر: خیر','خوداظهاری ترم آخر: نامشخص'].map((label,i)=>[label,n[i]]),['دانشجویان واجد شرایط',null],['دانشجویان بدون پاسخ',null],['نرخ مشارکت کل','فهرست رسمی واجدان شرایط در دسترس نیست']];
}
export function questionWorkbookRows(survey:DemandSurvey,report:ExtraReport):Cell[][]{
  const header=['عنوان سؤال','نوع سؤال','مشمولان','پاسخ معتبر','نرخ تکمیل','گزینه','تعداد انتخاب','سهم از پاسخ‌دهندگان سؤال'];
  const definitions=parseDemandQuestions(survey.questions);
  if(!definitions.ok)return [header,[unavailable]];
  if(!definitions.questions.length)return [header,['فرم سؤال اختصاصی ندارد']];
  const summaries=report.byQuestion;
  if(!Array.isArray(summaries)||summaries.length!==definitions.questions.length)return [header,[unavailable]];
  const rows:Cell[][]=[header];
  const kinds={single_choice:'تک انتخابی',multiple_choice:'چند انتخابی',rating:'امتیازی',short_text:'متن کوتاه',long_text:'متن بلند'};
  for(const q of definitions.questions){
    const matches=summaries.filter(row=>record(row)&&row.id===q.id);
    if(matches.length!==1)return [header,[unavailable]];
    const s=matches[0];
    const visible=s.visibleCount,answered=s.answeredCount;
    const privateText=q.kind==='short_text'||q.kind==='long_text';
    const options=q.kind==='rating'?['1','2','3','4','5']:q.options||[];
    if(s.title!==q.title||s.kind!==q.kind||s.textAnswersPrivate!==privateText||
      !nat(visible)||!nat(answered)||visible>report.participantCount||answered>visible||
      !Array.isArray(s.options)||s.options.length!==options.length)return [header,[unavailable]];
    const prefix:Cell[]=[q.title,kinds[q.kind],visible,answered,visible?answered/visible:null];
    if(privateText){rows.push([...prefix,'متن پاسخ خصوصی است',null,null]);continue;}
    const optionRows:Cell[][]=[];
    let sum=0;
    for(const label of options){
      const matches=s.options.filter((option:unknown)=>record(option)&&option.label===label);
      if(matches.length!==1||!nat(matches[0].count)||matches[0].count>answered)return [header,[unavailable]];
      const count=matches[0].count as number;sum+=count;
      optionRows.push([...prefix,label,count,answered?count/answered:null]);
    }
    if(q.kind==='multiple_choice'?sum<answered:sum!==answered)return [header,[unavailable]];
    rows.push(...optionRows);
  }
  return rows;
}
export function dependencyWorkbookRows(survey:DemandSurvey,report:ExtraReport,courseName:(id:string)=>string):Cell[][]{
  const header=['درس','نسخه چارت','حوزه گرایش','وابستگی مستقیم','دروس وابسته احتمالی','طول زنجیره','فهرست دروس وابسته','توضیح'];
  const d=report.dependency;
  if(survey.trackIds.length>1||survey.entryYearIds.length!==1||!record(d)||d.status!=='ready'||d.curriculumId!==survey.curriculumId||!survey.curriculumId||
    d.trackId!==(survey.trackIds[0]||null)||typeof d.version!=='string'||!d.version.trim()||d.version.length>160||
    typeof d.hasChoices!=='boolean'||!Array.isArray(d.rows)||!Array.isArray(d.unavailableCourseIds)||d.rows.length+d.unavailableCourseIds.length!==survey.courseIds.length)return [header,[unavailable]];
  const ids=new Set(survey.courseIds),rows:Cell[][]=[header];
  const scope=survey.trackIds[0]||'فقط قوانین مشترک';
  for(const item of d.rows){
    if(!record(item)||typeof item.courseId!=='string'||!ids.delete(item.courseId)||
      !nat(item.directDependents)||!nat(item.downstreamCount)||!nat(item.longestChain)||
      item.directDependents>item.downstreamCount||item.longestChain>item.downstreamCount||
      !Array.isArray(item.downstreamIds)||item.downstreamIds.length!==item.downstreamCount||item.downstreamIds.length>10000||
      new Set(item.downstreamIds).size!==item.downstreamCount||
      item.downstreamIds.some(id=>typeof id!=='string'||!id||id.length>160||id===item.courseId))return [header,[unavailable]];
    rows.push([courseName(item.courseId),d.version,scope,item.directDependents,item.downstreamCount,item.longestChain,
      item.downstreamIds.map(id=>courseName(id as string)).join('، '),
      d.hasChoices?'شامل مسیرهای احتمالی «یا»':'شاخص ساختاری؛ نه نتیجه قطعی ثبت‌نام']);
  }
  for(const id of d.unavailableCourseIds){
    if(typeof id!=='string'||!ids.delete(id)||survey.trackIds.length)return [header,[unavailable]];
    rows.push([courseName(id),d.version,scope,null,null,null,null,'درس اختیاری خارج از گراف مشترک؛ تحلیل نشده']);
  }
  return ids.size?[header,[unavailable]]:rows;
}
