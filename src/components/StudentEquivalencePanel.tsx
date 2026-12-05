import React,{useEffect,useRef,useState} from 'react';
import {apiRequest} from '../utils/api';
import type {EquivalenceProposal,EquivalenceIssue} from '../domain/course-equivalence-review';

type Chart={id:string;name:string;version:string;status:string;universityId:string;campusId:string;degreeLevelId:string;majorId:string;entryYearId:string};
type Course={id:string;code:string;name:string;units:number;practicalUnits:number;active:boolean};
type Attempt={id:string;courseId:string;grade:number|null;status:string|null;passedAt:string;sourceCommon:boolean;course:Course|null};
type Disposition='REFER_FOR_ACADEMIC_REVIEW'|'DECLINE_PROPOSAL';
type History={id:string;createdAt:string;sourceVersion:string;targetVersion:string;targetCurriculumId:string;disposition:Disposition;proposals:EquivalenceProposal[];creditsGranted:0};
type Context={source:Chart;targets:Chart[];target:Chart|null;attempts:Attempt[];targetCourses:Course[];history:History[];
  historyTruncated:boolean;invalidHistoryCount:number;creditsGranted:0;requiresHumanApproval:true};
type PreviewRow=EquivalenceProposal&{status:'REVIEWABLE'|'NEEDS_REVIEW';issues:EquivalenceIssue[]};
export type ReviewPreview={sourceCurriculumId:string;targetCurriculumId:string;rows:PreviewRow[];unmappedAttemptIds:string[];
  reviewableCount:number;plan:string;creditsGranted:0;requiresHumanApproval:true};

export function validReviewPreview(value:unknown,sourceId:string,targetId:string,proposals:readonly EquivalenceProposal[]):value is ReviewPreview{
  if(!value||typeof value!=='object')return false;
  const p=value as ReviewPreview;
  return p.sourceCurriculumId===sourceId&&p.targetCurriculumId===targetId&&p.creditsGranted===0&&p.requiresHumanApproval===true&&
    typeof p.plan==='string'&&/^[a-f0-9]{64}$/.test(p.plan)&&Array.isArray(p.rows)&&p.rows.length===proposals.length&&
    Array.isArray(p.unmappedAttemptIds)&&p.unmappedAttemptIds.every(id=>typeof id==='string')&&
    p.rows.every((row,i)=>!!row&&row.sourceAttemptId===proposals[i].sourceAttemptId&&row.targetCourseId===proposals[i].targetCourseId&&
      Array.isArray(row.issues)&&row.issues.every(issue=>typeof issue==='string')&&
      ((row.status==='REVIEWABLE'&&!row.issues.length)||(row.status==='NEEDS_REVIEW'&&row.issues.length>0)))&&
    p.reviewableCount===p.rows.filter(row=>row.status==='REVIEWABLE').length;
}
export function canRecordReview(preview:ReviewPreview|null):boolean{
  return !!preview&&preview.rows.length>0&&preview.reviewableCount===preview.rows.length;
}
const issueLabels:Record<EquivalenceIssue,string>={
  SOURCE_ATTEMPT_UNAVAILABLE:'سابقهٔ مبدأ در دسترس نیست',SOURCE_NOT_COMMON:'درس مبدأ خارج از دروس مشترک است',
  TARGET_NOT_COMMON:'درس مقصد خارج از دروس مشترک است',PASS_EVIDENCE_INCOMPLETE:'شواهد قبولی کامل نیست',
  DUPLICATE_SOURCE:'درس مبدأ تکراری',DUPLICATE_TARGET:'درس مقصد تکراری',
  COURSE_DEFINITION_INVALID:'مشخصات درس معتبر نیست',ACADEMIC_FIELDS_DIFFER:'مشخصات آموزشی دو درس متفاوت است',
};
const dispositionLabel=(value:Disposition)=>value==='REFER_FOR_ACADEMIC_REVIEW'?'ارجاع برای بررسی آموزشی':'رد پیشنهاد';
const courseLabel=(course:Course)=>course.name+' · '+course.code+' · '+course.units+' واحد ('+course.practicalUnits+' عملی)';
const chartLabel=(chart:Chart)=>chart.name+' · '+chart.version+' · '+chart.campusId+' · '+chart.entryYearId;
function validContext(value:unknown,sourceId:string,targetId:string):value is Context{
  if(!value||typeof value!=='object')return false;
  const c=value as Context;
  return c.source?.id===sourceId&&c.creditsGranted===0&&c.requiresHumanApproval===true&&
    Array.isArray(c.targets)&&Array.isArray(c.attempts)&&Array.isArray(c.targetCourses)&&Array.isArray(c.history)&&
    (targetId?c.target?.id===targetId:c.target===null)&&
    c.targets.every(row=>row&&typeof row.id==='string'&&row.status==='active')&&
    c.attempts.every(row=>row&&typeof row.id==='string'&&typeof row.courseId==='string'&&typeof row.sourceCommon==='boolean')&&
    c.targetCourses.every(row=>row&&typeof row.id==='string'&&row.active===true)&&
    c.history.every(row=>row&&row.creditsGranted===0&&Array.isArray(row.proposals))&&
    Number.isSafeInteger(c.invalidHistoryCount)&&typeof c.historyTruncated==='boolean';
}

export function StudentEquivalencePanel({userId,sourceId,studentName,onClose,demo=false}:{
  userId:string;sourceId:string;studentName:string;onClose:()=>void;demo?:boolean;
}){
  const [context,setContext]=useState<Context|null>(null);
  const [targetId,setTargetId]=useState('');
  const [proposals,setProposals]=useState<EquivalenceProposal[]>([]);
  const [preview,setPreview]=useState<ReviewPreview|null>(null);
  const [disposition,setDisposition]=useState<Disposition>('REFER_FOR_ACADEMIC_REVIEW');
  const [revision,setRevision]=useState(0);
  const [loading,setLoading]=useState(!demo);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const pending=useRef(false);
  const mounted=useRef(true);
  const endpoint='/api/admin/students/'+encodeURIComponent(userId);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  useEffect(()=>{
    if(demo)return;
    let active=true;
    const controller=new AbortController();
    setLoading(true);
    void apiRequest<Context>(endpoint+'/equivalence-context'+(targetId?'?targetCurriculumId='+encodeURIComponent(targetId):''),{signal:controller.signal})
      .then(result=>{
        if(!active)return;
        if(result.success&&validContext(result.data,sourceId,targetId))setContext(result.data);
        else{setContext(null);setNotice(result.error||'اطلاعات معتبر بررسی دریافت نشد.');}
      }).catch(()=>{if(active){setContext(null);setNotice('دریافت اطلاعات ممکن نشد.');}})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;controller.abort();};
  },[endpoint,sourceId,targetId,revision,demo]);
  const hasTarget=!demo&&!loading&&!!context&&!!targetId&&context.target?.id===targetId;
  const ready=hasTarget&&!busy;
  const changeTarget=(id:string)=>{setLoading(true);setTargetId(id);setProposals([]);setPreview(null);setNotice('');};
  const changeMapping=(sourceAttemptId:string,targetCourseId:string)=>{
    setPreview(null);setNotice('');
    setProposals(previous=>{
      const next=previous.filter(row=>row.sourceAttemptId!==sourceAttemptId);
      return targetCourseId?[...next,{sourceAttemptId,targetCourseId}]:next;
    });
  };
  const begin=()=>{if(!ready||pending.current)return false;pending.current=true;setBusy(true);setNotice('');return true;};
  const finish=()=>{pending.current=false;if(mounted.current)setBusy(false);};
  const inspect=async()=>{
    if(!proposals.length||proposals.length>200||!begin())return;
    setPreview(null);
    try{
      const answer=await apiRequest<ReviewPreview>(endpoint+'/equivalence-preview',{method:'POST',body:JSON.stringify({targetCurriculumId:targetId,proposals})});
      if(!mounted.current)return;
      if(answer.success&&validReviewPreview(answer.data,sourceId,targetId,proposals))setPreview(answer.data);
      else setNotice(answer.error||'پیش‌نمایش معتبر دریافت نشد.');
    }catch{if(mounted.current)setNotice('دریافت پیش‌نمایش ممکن نشد.');}finally{finish();}
  };
  const record=async()=>{
    if(!preview||!canRecordReview(preview)||!validReviewPreview(preview,sourceId,targetId,proposals)||!ready||pending.current)return;
    if(!window.confirm('نتیجهٔ بررسی با عنوان «'+dispositionLabel(disposition)+'» ثبت شود؟ هیچ واحدی به کارنامه اضافه نمی‌شود.'))return;
    if(!begin())return;
    const expectedPlan=preview.plan;
    setPreview(null);
    try{
      const answer=await apiRequest<{reviewId:string;disposition:Disposition;creditsGranted:0;requiresHumanApproval:true}>(
        endpoint+'/equivalence-review',{method:'POST',body:JSON.stringify({targetCurriculumId:targetId,proposals,expectedPlan,disposition})});
      if(!mounted.current)return;
      if(answer.success&&answer.data?.creditsGranted===0&&answer.data.requiresHumanApproval===true&&
        answer.data.disposition===disposition&&typeof answer.data.reviewId==='string'){
        setProposals([]);setNotice('نتیجهٔ بررسی ثبت شد؛ هیچ اعتبار درسی اعطا نشده است.');
        setLoading(true);setRevision(n=>n+1);
      }else setNotice((answer.error||'ثبت نتیجه تأیید نشد.')+' پیش از تلاش دوباره تاریخچه را تازه کنید.');
    }catch{if(mounted.current)setNotice('نتیجهٔ ثبت نامشخص است؛ تاریخچه را تازه کنید.');}finally{finish();}
  };
  return <section aria-label="بررسی معادل‌سازی دروس" dir="rtl" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-bold">بررسی معادل‌سازی: {studentName}</h3>
      <button type="button" disabled={busy} onClick={onClose} className="min-h-11 rounded-xl border border-slate-300 px-3 text-xs dark:border-slate-700">بستن</button></div>
    <p className="text-xs leading-7">این بررسی برای پیشنهادهای یک‌به‌یک دروس مشترک است. سوابق ثبت‌شده لزوماً تأیید رسمی دانشگاه نیستند. هیچ واحدی اعطا نمی‌شود و پرونده تحصیلی تغییر نمی‌کند.</p>
    {demo?<p role="status" className="text-xs">بررسی واقعی معادل‌سازی در دمو غیرفعال است.</p>:<>
      <button type="button" disabled={busy||loading} onClick={()=>{setPreview(null);setProposals([]);setLoading(true);if(!context)setTargetId('');setRevision(n=>n+1);setNotice('');}}
        className="min-h-11 rounded-xl border border-slate-300 px-3 text-xs dark:border-slate-700">تازه‌سازی سوابق و تاریخچه</button>
      {loading&&<p role="status" className="text-xs">در حال دریافت سوابق…</p>}
      {context&&<>
        <p className="text-xs font-bold">چارت مبدأ: {chartLabel(context.source)}</p>
        <label className="block text-xs font-bold">چارت مقصد
          <select value={targetId} disabled={loading||busy} onChange={event=>changeTarget(event.target.value)} className="darschin-field mt-1 min-h-11 w-full">
            <option value="">انتخاب چارت مقصد</option>{context.targets.map(chart=><option key={chart.id} value={chart.id}>{chartLabel(chart)}</option>)}
          </select>
        </label>
        {hasTarget&&<div className="space-y-2">
          <h4 className="text-xs font-bold">سوابق و تطبیق پیشنهادی ({proposals.length} پیشنهاد)</h4>
          {!context.attempts.length&&<p className="text-xs">سابقهٔ درسی ثبت نشده است.</p>}
          {context.attempts.map((attempt,index)=><div key={attempt.id+'-'+index} className="grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-2 dark:border-slate-700">
            <div className="text-xs leading-6"><strong>{attempt.course?courseLabel(attempt.course):attempt.courseId}</strong>
              <p>نمره: {attempt.grade??'نامشخص'} · وضعیت: {attempt.status==='PASSED'?'قبول':attempt.status==='FAILED'?'مردود':attempt.status==='ABSENT'?'غایب':'ثبت نشده'}</p>
              {!attempt.sourceCommon&&<p>خارج از دروس مشترک مبدأ</p>}
              {preview?.rows.find(row=>row.sourceAttemptId===attempt.id)&&<p role="status">{preview.rows.find(row=>row.sourceAttemptId===attempt.id)?.issues.map(issue=>issueLabels[issue]||issue).join('؛ ')||'قابل ارجاع برای بررسی'}</p>}
            </div>
            <label className="text-xs">درس پیشنهادی مقصد
              <select aria-label={'درس مقصد برای '+(attempt.course?.name||attempt.courseId)+' '+(index+1)} value={proposals.find(row=>row.sourceAttemptId===attempt.id)?.targetCourseId||''}
                disabled={!attempt.sourceCommon||!attempt.course?.active||busy}
                onChange={event=>changeMapping(attempt.id,event.target.value)} className="darschin-field mt-1 min-h-11 w-full">
                <option value="">بدون تطبیق</option>{context.targetCourses.map(course=><option key={course.id} value={course.id}>{courseLabel(course)}</option>)}
              </select>
            </label>
          </div>)}
        </div>}
        {context.target?.id===targetId&&targetId&&<button type="button" disabled={!ready||!proposals.length||proposals.length>200}
          onClick={()=>void inspect()} className="min-h-11 rounded-xl border border-slate-300 px-4 text-xs font-bold disabled:opacity-50 dark:border-slate-700">دریافت پیش‌نمایش معادل‌سازی</button>}
        {preview&&<div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <p role="status" className="text-xs leading-6">{preview.reviewableCount} از {preview.rows.length} پیشنهاد قابل ارجاع · {preview.unmappedAttemptIds.length} سابقه بدون تطبیق · اعتبار اعطاشده: صفر</p>
          <label className="block text-xs font-bold">نتیجه بررسی
            <select disabled={busy||!canRecordReview(preview)} value={disposition} onChange={event=>setDisposition(event.target.value as Disposition)} className="darschin-field mt-1 min-h-11 w-full">
              <option value="REFER_FOR_ACADEMIC_REVIEW">ارجاع برای بررسی آموزشی</option><option value="DECLINE_PROPOSAL">رد پیشنهاد</option>
            </select>
          </label>
          <button type="button" disabled={!ready||!canRecordReview(preview)} onClick={()=>void record()} className="min-h-11 rounded-xl bg-indigo-800 px-4 text-xs font-bold text-white disabled:opacity-50">ثبت نتیجه بررسی</button>
        </div>}
        <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-700">
          <h4 className="text-xs font-bold">تاریخچه بررسی‌ها</h4>
          {!context.history.length&&<p className="text-xs">نتیجه‌ای ثبت نشده است.</p>}
          {context.history.map(item=><div key={item.id} className="rounded-xl border border-slate-200 p-3 text-xs leading-6 dark:border-slate-700">
            <strong>{dispositionLabel(item.disposition)}</strong><p>{item.sourceVersion} ← {item.targetVersion} · {item.proposals.length} تطبیق · اعتبار: صفر</p><p>{item.createdAt}</p>
          </div>)}
          {context.historyTruncated&&<p className="text-xs">فقط ۱۰۰ بررسی معتبر اخیر نمایش داده می‌شود.</p>}
          {context.invalidHistoryCount>0&&<p className="text-xs">{context.invalidHistoryCount} سابقه نامعتبر نمایش داده نشد.</p>}
        </div>
      </>}
      {busy&&<p role="status" className="text-xs">در حال بررسی درخواست…</p>}
    </>}
    {notice&&<p role="status" className="text-xs leading-6">{notice}</p>}
  </section>;
}
