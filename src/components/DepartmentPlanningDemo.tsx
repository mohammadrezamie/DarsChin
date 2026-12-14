import React,{useMemo,useState} from 'react';
import {CalendarDays,Users,Plus,Trash2,RotateCcw,Sparkles} from 'lucide-react';
import {TeachingResourcesEditor} from './TeachingResourcesEditor';
import {DepartmentDraftWorkflowDemo} from './DepartmentDraftWorkflowDemo';
import {DepartmentWeekGrid} from './DepartmentWeekGrid';
import {DepartmentSlotRulePreview} from './DepartmentSlotRulePreview';
import {cloneTeachingResources,updateTeachingResource,removeTeachingResource,newTeachingResource} from '../domain/teaching-resource-editor';
import {compareDepartmentProposals,type SuggestionReason} from '../domain/department-offering-suggestions';
import {CLASS_WEEKDAYS} from '../domain/plan-conflicts';
import {departmentCourses,reviewDepartmentDraft,type DraftSection,type TeachingWindow,type PlanIssueCode,type TeachingResource} from '../domain/department-offering-planner';
import {demoScope,demoDepartmentCourses,demoTeachingResources,demoSections,demoSectionTemplates,demoFixedSectionTemplates} from '../demo/department-planner-fixture';

const labels:Record<PlanIssueCode,string>={'duplicate-section':'شناسه گروه تکراری','course-outside-scope':'درس خارج از مالکیت گروه','unknown-instructor':'استاد نامشخص','instructor-not-authorized':'مجوز تدریس این درس یا نقش تأیید نشده','capacity-invalid':'ظرفیت نامعتبر','missing-session':'جلسه تعریف نشده','invalid-time':'زمان جلسه نامعتبر','outside-availability':'خارج از زمان حضور استاد','instructor-overlap':'هم‌پوشانی زمان تدریس استاد','workload-unknown':'سقف یا تعهد تدریس نامشخص','workload-exceeded':'بیش از سقف تدریس','resource-data-invalid':'اطلاعات حضور یا تعهد ناقص'};
const reasons:Record<SuggestionReason,string>={'unknown-demand':'تقاضا نامشخص','unknown-capacity':'ظرفیت فعلی نامشخص','missing-template':'الگوی معتبر جلسه یا ظرفیت موجود نیست','no-slot-found':'در جست‌وجوی فعلی زمان سازگار پیدا نشد','search-limit':'سقف جست‌وجو رسیده؛ گزینه‌های دیگر ممکن است','draft-invalid':'ابتدا هشدارهای پیش‌نویس را برطرف کنید','unverified-slot-rule':'قاعده ساعت‌بندی کامل و معتبر نیست'};
const fa=(n:number)=>n.toLocaleString('fa-IR');
const field='vh-department-field min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-900';
const courseList=departmentCourses(demoScope,demoDepartmentCourses);
export function DepartmentPlanningDemo(){
 const [sections,setSections]=useState<DraftSection[]>(()=>demoSections.map(s=>({...s,sessions:s.sessions.map(x=>({...x}))})));
 const [serial,setSerial]=useState(3);
 const [resources,setResources]=useState(()=>cloneTeachingResources(demoTeachingResources));
 const [resourceSerial,setResourceSerial]=useState(1);
 const [showResources,setShowResources]=useState(false);
 const [workflowGeneration,setWorkflowGeneration]=useState(0);
 const [proposal,setProposal]=useState<{base:DraftSection[];resources:TeachingResource[];options:ReturnType<typeof compareDepartmentProposals>}|null>(null);
 const [optionIndex,setOptionIndex]=useState(0);
 const [fixedMode,setFixedMode]=useState(false);
 const options=proposal?.base===sections&&proposal.resources===resources?proposal.options:null;
 const currentProposal=options?.[optionIndex]?.result??null;
 const review=useMemo(()=>reviewDepartmentDraft(demoScope,demoDepartmentCourses,resources,sections),[sections,resources]);
 const update=(id:string,patch:Partial<DraftSection>)=>setSections(old=>old.map(s=>s.id===id?{...s,...patch}:s));
 const changeSession=(id:string,index:number,patch:Partial<TeachingWindow>)=>setSections(old=>old.map(s=>s.id===id?{...s,sessions:s.sessions.map((session,i)=>i===index?{...session,...patch}:session)}:s));
 const name=(id:string)=>courseList.find(c=>c.id===id)?.name??'درس نامشخص';
 const teacher=(id:string)=>resources.find(r=>r.id===id)?.name??'استاد تعیین نشده';
 return <section aria-label="آزمایشگاه برنامه‌ریزی ارائه ترم آینده" className="vh-department-planner space-y-4" data-department-planner data-review-ready={review.readyForReview} dir="rtl">
  <header className="vh-department-intro rounded-2xl border p-4">
   <h3 className="flex items-center gap-2 text-lg font-black"><CalendarDays aria-hidden="true" size={22}/> برنامه‌ریزی ارائه ترم آینده</h3>
   <p className="mt-2 text-xs leading-7">محیط آزمایشی · کارشناسی برق · نیمسال آینده فرضی. تمام نام‌ها، ظرفیت‌ها، تقاضا و سقف‌های تدریس ساختگی هستند. هیچ اطلاعاتی ذخیره یا منتشر نمی‌شود.</p>
   <p className="mt-1 text-xs leading-7">کلاس‌های استادان مختلف می‌توانند هم‌زمان باشند؛ فقط منابع تدریس بررسی می‌شوند.</p>
  </header>
  <div className="vh-department-metrics" aria-label="خلاصهٔ پیش‌نویس نمونه">
   {[{label:'درس متعلق به گروه',value:courseList.length},{label:'گروه پیش‌نویس',value:sections.length},{label:'هشدار منابع',value:review.issues.length},{label:'ظرفیت تأییدنشده',value:review.unconfirmedCapacityCount}].map(item=><div key={item.label}><strong>{fa(item.value)}</strong><span>{item.label}</span></div>)}
  </div>
  <p role="status" className="vh-department-status" data-department-readiness>{review.readyForReview?'آمادهٔ ثبت نسخه و بررسی آزمایشی':!sections.length?'برای بررسی، حداقل یک گروه تعریف کنید.':review.issues.length?'ابتدا هشدارهای منابع را بررسی کنید.':'ظرفیت گروه‌های نامشخص را تکمیل کنید.'}</p>
  <section className="vh-department-panel" aria-label="پوشش تقاضای نمونه">
   <h4>پوشش تقاضا</h4>
   <div className="vh-department-table" role="region" aria-label="جدول پوشش تقاضا" tabIndex={0}>
    <table><thead><tr><th scope="col">درس</th><th scope="col">تقاضا</th><th scope="col">ظرفیت پیش‌نویس</th><th scope="col">کسری نفر</th><th scope="col">گروه موردنیاز</th><th scope="col">گروه معتبر</th><th scope="col">کسری گروه</th><th scope="col">مازاد گروه</th></tr></thead>
    <tbody>{review.coverage.map(row=><tr key={row.courseId} data-coverage-course={row.courseId} data-remaining-sections={row.remainingSections??'unknown'}>
     <th scope="row">{name(row.courseId)}</th><td>{row.demand===null?'نامشخص':fa(row.demand)}</td><td>{row.capacity===null?'نیازمند بررسی':fa(row.capacity)}</td><td>{row.unmet===null?'نامشخص':fa(row.unmet)}</td><td>{row.requiredSections===null?'نامشخص':fa(row.requiredSections)}</td><td>{fa(row.validSectionCount)}</td><td>{row.remainingSections===null?'نامشخص':fa(row.remainingSections)}</td><td>{row.excessSections===null?'نامشخص':fa(row.excessSections)}</td>
    </tr>)}</tbody></table>
   </div>
   <p className="vh-department-note">تقاضا: نامشخص یعنی دادهٔ معتبر برای این درس نداریم؛ صفر فرض نمی‌شود. تعداد گروه موردنیاز مستقل از تعداد نفرات است و از ظرفیت فرضی استخراج نشده است.</p>
  </section>
  <div><button type="button" aria-expanded={showResources} aria-controls="teaching-resources-editor" onClick={()=>setShowResources(v=>!v)} className="dc-secondary-action min-h-11 rounded-xl px-3 text-sm font-bold">{showResources?'بستن مدیریت منابع تدریس':'بازکردن مدیریت منابع تدریس'}</button>
   <div id="teaching-resources-editor" hidden={!showResources} className="mt-2">{showResources&&<TeachingResourcesEditor resources={resources} courses={courseList} sections={sections} onUpdate={(id,patch)=>{setResources(old=>updateTeachingResource(old,id,patch));setProposal(null);}} onAdd={()=>{setResources(old=>[...old,newTeachingResource('resource-'+resourceSerial)]);setResourceSerial(n=>n+1);setProposal(null);}} onRemove={id=>{setResources(old=>removeTeachingResource(old,sections,id));setProposal(null);}}/>}</div>
  </div>
  <DepartmentSlotRulePreview key={workflowGeneration}/>
  <section aria-label="پیشنهاد گروه‌های جدید" className="vh-department-panel space-y-3">
   <h4 className="flex items-center gap-2 font-bold"><Sparkles aria-hidden="true" size={18}/> پیشنهاد گروه برای کسری ظرفیت و تعداد گروه</h4>
   <p className="text-xs leading-7">با الگوهای یک یا چندجلسه‌ای نمونه، زمان حضور و بار تدریس استادان بررسی می‌شود. هیچ گروه قبلی تغییر نمی‌کند؛ جست‌وجو محدود است و بهترین پاسخ قطعی را تضمین نمی‌کند.</p>
   <label className="block text-xs font-bold">روش ساعت‌بندی پیشنهاد جدید<select aria-label="روش ساعت‌بندی پیشنهاد" className={field} value={fixedMode?'fixed':'flexible'} onChange={e=>{setFixedMode(e.target.value==='fixed');setProposal(null);}}><option value="flexible">الگوی مدت جلسه نمونه</option><option value="fixed">بازه‌های ثابت پروفایل فرضی</option></select></label>
   {fixedMode&&<p className="vh-department-note">فقط گروه‌های جدید با بازه‌های ثابت سه‌واحدی پروفایل فرضی بررسی می‌شوند؛ مدت اشغال شامل وقفه است. گروه‌های قبلی تغییر نمی‌کنند و تأیید دانشگاه محسوب نمی‌شود. تنظیمات پیش‌نمایش مستقل بالا وارد این پروفایل نمی‌شوند.</p>}
   <button type="button" className="dc-primary-action min-h-11 rounded-xl px-3 text-xs font-bold" disabled={sections.length>=20} onClick={()=>{setOptionIndex(0);setProposal({base:sections,resources,options:compareDepartmentProposals({scope:demoScope,courses:demoDepartmentCourses,resources,sections,templates:fixedMode?demoFixedSectionTemplates:demoSectionTemplates,maxAdded:20-sections.length})});}}>محاسبه پیشنهاد نمونه</button>
   {currentProposal&&<div className="space-y-2" role="region" aria-label="نتیجه پیشنهاد گروه‌ها">
    <div role="group" aria-label="مقایسه گزینه‌های پیشنهادی" className="grid grid-cols-2 gap-2">{options?.map((option,index)=><button type="button" key={option.strategy} aria-pressed={optionIndex===index} onClick={()=>setOptionIndex(index)} className={'min-h-11 rounded-xl border p-3 text-start text-xs leading-6 '+(optionIndex===index?'border-teal-700 bg-teal-50 dark:bg-teal-950':'border-slate-200 dark:border-slate-700')}><strong className="block">{option.strategy==='earliest'?'اولویت زمان‌های زودتر':'اولویت زمان‌های دیرتر'}</strong>{fa(option.result.additions.length)} گروه · {fa(option.result.review.coverage.reduce((n,row)=>n+(row.unmet??0),0))} کسری ظرفیت معلوم · {fa(option.result.review.coverage.reduce((n,row)=>n+(row.remainingSections??0),0))} کسری گروه معلوم</button>)}</div>
    <p className="text-xs font-bold">{fa(currentProposal.additions.length)} گروه پیشنهادی · {fa(currentProposal.trials)} بررسی زمان</p>
    {currentProposal.additions.map(section=><article key={section.id} className="rounded-xl bg-teal-50 p-3 text-xs leading-7 dark:bg-teal-950"><strong>{name(section.courseId)}</strong> · {teacher(section.instructorId)} · ظرفیت {fa(section.capacity!)}<p>{section.sessions.map(s=>s.day+' '+s.start+'–'+s.end).join('، ')}</p></article>)}
    {currentProposal.reasons.map((item,i)=><p key={i} className="text-xs leading-6 text-amber-900 dark:text-amber-200">{name(item.courseId)}: {reasons[item.reason]}</p>)}
    {currentProposal.additions.length>0&&<div className="flex flex-wrap gap-2"><button type="button" className="dc-primary-action min-h-11 rounded-xl px-3 text-xs" onClick={()=>{setSections(old=>old===proposal?.base&&resources===proposal.resources?[...old,...currentProposal.additions]:old);setProposal(null);}}>افزودن پیشنهاد به پیش‌نویس نمونه</button><button type="button" className="dc-secondary-action min-h-11 px-3 text-xs" onClick={()=>setProposal(null)}>انصراف از پیشنهاد</button></div>}
   </div>}
  </section>
  <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-bold">ویرایش گروه‌ها</h4><div className="flex flex-wrap gap-2">
   <button type="button" className="dc-primary-action inline-flex min-h-11 items-center gap-1 px-3 text-xs" disabled={sections.length>=20} onClick={()=>{setSections(old=>[...old,{id:'s'+serial,courseId:courseList[0].id,instructorId:'',capacity:null,sessions:[{day:'شنبه',start:'08:00',end:'10:00'}]}]);setSerial(n=>n+1);}}><Plus size={16}/> افزودن گروه نمونه</button>
   <button type="button" className="dc-secondary-action inline-flex min-h-11 items-center gap-1 px-3 text-xs" onClick={()=>{setSections(demoSections.map(s=>({...s,sessions:s.sessions.map(x=>({...x}))})));setSerial(3);setResources(cloneTeachingResources(demoTeachingResources));setResourceSerial(1);setFixedMode(false);setProposal(null);setWorkflowGeneration(n=>n+1);}}><RotateCcw size={16}/> بازنشانی نمونه</button>
  </div></div>
  {sections.map((s,index)=><article key={s.id} aria-label={'گروه نمونه '+fa(index+1)} className="vh-department-panel space-y-2">
   <div className="flex items-center justify-between"><strong>گروه {fa(index+1)}</strong><button type="button" aria-label={'حذف گروه نمونه '+fa(index+1)} className="min-h-11 min-w-11 text-rose-700 dark:text-rose-300" onClick={()=>setSections(old=>old.filter(x=>x.id!==s.id))}><Trash2 aria-hidden="true" size={18}/></button></div>
   <div className="grid gap-2 sm:grid-cols-3">
    <label className="text-xs font-bold">درس<select aria-label="درس" className={field} value={s.courseId} onChange={e=>update(s.id,{courseId:e.target.value})}>{courseList.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    <label className="text-xs font-bold">استاد<select aria-label="استاد" className={field} value={s.instructorId} onChange={e=>update(s.id,{instructorId:e.target.value})}><option value="">تعیین نشده</option>{resources.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
    <label className="text-xs font-bold">ظرفیت<input className={field} type="number" min={1} value={s.capacity??''} onChange={e=>update(s.id,{capacity:e.target.value===''?null:Number(e.target.value)})}/></label>
   </div>
   {s.sessions.map((session,i)=><div key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
    <label className="text-xs">روز<select aria-label="روز" className={field} value={session.day} onChange={e=>changeSession(s.id,i,{day:e.target.value})}>{CLASS_WEEKDAYS.map(day=><option key={day}>{day}</option>)}</select></label>
    <label className="text-xs">شروع<input type="time" className={field} value={session.start} onChange={e=>changeSession(s.id,i,{start:e.target.value})}/></label>
    <label className="text-xs">پایان<input type="time" className={field} value={session.end} onChange={e=>changeSession(s.id,i,{end:e.target.value})}/></label>
    <button type="button" className="dc-secondary-action min-h-11 self-end text-xs" onClick={()=>update(s.id,{sessions:s.sessions.filter((_,j)=>i!==j)})}>حذف جلسه</button>
   </div>)}
   <button type="button" className="dc-secondary-action min-h-11 px-3 text-xs" disabled={s.sessions.length>=5} onClick={()=>update(s.id,{sessions:[...s.sessions,{day:'دوشنبه',start:'08:00',end:'10:00'}]})}>افزودن جلسه</button>
   {review.issues.filter(issue=>issue.sectionId===s.id).map((issue,i)=><p key={i} className="text-xs font-bold text-amber-900 dark:text-amber-200">{labels[issue.code]}</p>)}
  </article>)}
  <DepartmentWeekGrid days={review.timetable} courseName={name} instructorName={teacher}/>
  <section aria-label="بار تدریس نمونه" className="vh-department-panel space-y-2"><h4 className="flex items-center gap-2 font-bold"><Users aria-hidden="true" size={18}/> بار تدریس هفتگی (دقیقه)</h4>
   {review.workloads.map(row=><div key={row.resourceId} className="rounded-xl border border-slate-200 p-3 text-xs leading-7 dark:border-slate-700"><strong>{teacher(row.resourceId)}</strong> · پیش‌نویس {fa(row.planned)} · تعهد قبلی {row.committed===null?'نامشخص':fa(row.committed)} · سقف نمونه {row.limit===null?'نامشخص':fa(row.limit)}</div>)}
  </section>
  <DepartmentDraftWorkflowDemo key={workflowGeneration} snapshot={{sections,resources}}/>
  <p className="vh-department-status">{review.valid?'در داده‌های نمونه، مانع منابع یافت نشد؛ این نتیجه تأیید رسمی نیست.':'پیش‌نویس دارای هشدار منابع است؛ موارد بالا را بررسی کنید.'}</p>
 </section>;
}
