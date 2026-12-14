import {VahedchiConstraintPanel,StudioTimeMetrics,studioIssueText} from './VahedchiConstraintPanel';
import {solveStudioConstraints,measureStudioWeek,studioConstraintViolations,type StudioConstraints} from '../../demo/vahedchi-studio-constraints';
import {vachiPlanReactions} from '../../brand/vachi-plan-reaction';
import React,{useMemo,useState} from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays,CheckCircle2,AlertTriangle,ArrowLeft,Sparkles,RotateCcw,BookOpen,MessageCircle } from 'lucide-react';
import { DEMO_COURSES, getDemoTimeConflicts, getDemoTotalUnits, getSelectedCourses,type DemoDay } from '../../demo/course-planner';
import { demoPlanTargets, getDemoPlanReaction, groupDemoPlan, makeDemoPlanHandoff, quickPlanInitial, normalizePlanTarget,type DemoPlanPreference,type DemoPlanReaction } from '../../demo/vahedchi-plan-studio';

const fa=(n:number)=>new Intl.NumberFormat('fa-IR').format(n);
export function VahedchiQuickPlan({onReaction,onSelectionChange}:{onReaction?:(reaction:DemoPlanReaction)=>void;onSelectionChange?:(ids:string[])=>void}={}){
  const [selected,setSelected]=useState<string[]>([...quickPlanInitial]);
  const [target,setTarget]=useState<6|9|12|15|18>(12);
  const [preference,setPreference]=useState<DemoPlanPreference|'gaps'>('preserve');
  const [showOptions,setShowOptions]=useState(false);
  const [constraints,setConstraints]=useState<StudioConstraints>({required:[],unavailableDays:[]});
  const [previous,setPrevious]=useState<string[]|null>(null);
  const [lastReaction,setLastReaction]=useState<DemoPlanReaction|null>(null);
  const courses=getSelectedCourses(selected),conflicts=getDemoTimeConflicts(selected),days=groupDemoPlan(selected);
  const conflictIds=new Set(conflicts.flatMap(c=>[c.first.id,c.second.id]));
  const result=useMemo(()=>showOptions?solveStudioConstraints(selected,target,preference,constraints):null,[selected,target,preference,constraints,showOptions]);
  const options=result?.options??[],metrics=measureStudioWeek(selected),violations=studioConstraintViolations(selected,constraints);
  const toggleRequired=(id:string)=>setConstraints(old=>({...old,required:old.required.includes(id)?old.required.filter(x=>x!==id):[...old.required,id]}));
  const toggleDay=(day:DemoDay)=>setConstraints(old=>({...old,unavailableDays:old.unavailableDays.includes(day)?old.unavailableDays.filter(x=>x!==day):[...old.unavailableDays,day]}));
  const change=(ids:string[],applied=false)=>{setPrevious(selected);setSelected(ids);onSelectionChange?.([...ids]);const next=getDemoPlanReaction(ids,applied);setLastReaction(next);onReaction?.(next);};
  return <section id="vc-studio" className="vc-quick-plan vc-studio" aria-labelledby="vc-quick-heading">
    <div className="vc-quick-head">
      <span className="vc-quick-icon"><CalendarDays size={24} aria-hidden="true"/></span>
      <div><p className="vc-quick-eyebrow">آزمایشگاه ترم · دادهٔ نمونه</p><h2 id="vc-quick-heading">یک ترم کوچولو بچین!</h2></div>
      <strong className="vc-unit-pill">{fa(getDemoTotalUnits(selected))} واحد</strong>
    </div>
    <p className="vc-quick-note">درس‌ها را انتخاب کن، برنامه را ببین و چند ترکیب زمانی دیگر را مقایسه کن.</p>
    <div className="vc-studio-columns">
      <div className="vc-studio-panel">
        <div className="vc-panel-heading"><h3><BookOpen size={18} aria-hidden="true"/> درس‌های نمونه</h3><button type="button" className="vc-small" onClick={()=>change([...quickPlanInitial])}><RotateCcw size={14} aria-hidden="true"/> بازنشانی</button></div>
        <div className="vc-course-choices" aria-label="درس‌های نمونه">
          {DEMO_COURSES.map(c=><button type="button" key={c.id} data-demo-course={c.id} aria-pressed={selected.includes(c.id)} data-conflict={conflictIds.has(c.id)} onClick={()=>change(selected.includes(c.id)?selected.filter(id=>id!==c.id):[...selected,c.id])}>
            <strong>{c.name}</strong><small>{c.day} · <span dir="ltr">{c.start}–{c.end}</span> · {fa(c.units)} واحد</small>
            {conflictIds.has(c.id)&&<small className="vc-course-warning">تداخل ساعت</small>}
          </button>)}
        </div>
        <div className="vc-studio-history"><button type="button" className="vc-small" disabled={previous===null} onClick={()=>{if(previous!==null){const restored=previous;change(restored);setPrevious(null);}}}>بازگشت یک تغییر</button>
        <button type="button" className="vc-small vc-clear-plan" disabled={!selected.length} onClick={()=>change([])}>حذف همه</button></div>
      </div>
      <div className="vc-studio-panel">
        <div className="vc-panel-heading"><h3><CalendarDays size={18} aria-hidden="true"/> برنامه هفتگی من</h3><span>{fa(days.length)} روز کلاس</span></div>
        <StudioTimeMetrics {...metrics}/>
        {(violations.missing.length>0||violations.unavailable.length>0)&&<p className="vc-constraint-alert" role="note">برنامه فعلی با بعضی از محدودیت‌های انتخابی سازگار نیست؛ محدودیت‌ها هنگام ساخت گزینه بررسی می‌شوند.</p>}
        {days.length?<div className="vc-agenda">{days.map(row=><div key={row.day} className="vc-agenda-row"><strong>{row.day}</strong><div>{row.courses.map(c=><span key={c.id} className="vc-agenda-course" data-conflict={conflictIds.has(c.id)}><b>{c.name}</b><small dir="ltr">{c.start}–{c.end}</small></span>)}</div></div>)}</div>:<p className="vc-empty">هنوز درسی انتخاب نکردی.</p>}
        <div className="vc-quick-status" role="status" data-conflict={conflicts.length>0}>
          {conflicts.length>0?<><AlertTriangle size={17} aria-hidden="true"/><span>{fa(conflicts.length)} تداخل زمانی · {conflicts.map(c=>c.first.name+' و '+c.second.name).join('، ')}</span></>:<><CheckCircle2 size={17} aria-hidden="true"/><span>{fa(courses.length)} درس · {courses.length?'بدون تداخل زمانی در این نمونه':'برنامه خالی'}</span></>}
        </div>
      </div>
      <div className="vc-studio-panel vc-studio-compare">
        <div className="vc-panel-heading"><h3><Sparkles size={18} aria-hidden="true"/> مقایسه برنامه‌ها</h3></div>
        <div className="vc-studio-settings">
          <label>هدف واحد نمونه<select value={target} onChange={e=>setTarget(normalizePlanTarget(Number(e.target.value)))}>{demoPlanTargets.map(n=><option key={n} value={n}>{fa(n)} واحد</option>)}</select></label>
          <label>اولویت<select value={preference} onChange={e=>setPreference(e.target.value==='compact'?'compact':e.target.value==='gaps'?'gaps':'preserve')}><option value="preserve">حفظ درس‌های انتخابی</option><option value="compact">روزهای کلاس کمتر</option><option value="gaps">فاصله کمتر بین کلاس‌ها</option></select></label>
        </div>
        <VahedchiConstraintPanel selected={selected} constraints={constraints} onRequired={toggleRequired} onDay={toggleDay} onReset={()=>setConstraints({required:[],unavailableDays:[]})}/>
        <button type="button" className="vc-studio-generate" aria-expanded={showOptions} onClick={()=>setShowOptions(s=>!s)}>{showOptions?'بستن مقایسه':'ساخت گزینه‌های نمونه'} <Sparkles size={16} aria-hidden="true"/></button>
        {showOptions&&result&&<p className="vc-search-summary" role="status">{fa(result.feasible)} ترکیب سازگار در {fa(result.examined)} حالت بررسی‌شده</p>}
        {showOptions&&<div className="vc-plan-options" aria-label="گزینه‌های بدون تداخل نمونه">{options.length?options.map((option,i)=><div key={option.ids.join(',')} className="vc-option">
          <strong>گزینه {fa(i+1)} · {fa(option.units)} واحد</strong><small>{fa(option.days)} روز کلاس · {fa(option.retained)} درس حفظ می‌شود</small>
          <StudioTimeMetrics days={option.days} gapMinutes={option.gapMinutes} classMinutes={option.classMinutes}/><p>{getSelectedCourses(option.ids).map(c=>c.name).join('، ')}</p><small>{fa(option.added.length)} افزودن · {fa(option.removed.length)} حذف</small>
          <button type="button" className="vc-small" onClick={()=>{change(option.ids,true);setShowOptions(false);}}>اعمال این نمونه</button>
        </div>):<div className="vc-constraint-alert" role="status">{result?.issues.map(issue=><p key={issue}>{studioIssueText[issue]}</p>)}</div>}</div>}
      </div>
    </div>
    {lastReaction&&<p className="vc-studio-vachi" data-reaction={lastReaction}><MessageCircle size={19} aria-hidden="true"/><span><strong>واچی: </strong>{vachiPlanReactions[lastReaction].message}</span></p>}
    <div className="vc-studio-bottom"><p className="vc-quick-note">فقط تداخل ساعت بررسی می‌شود؛ مجاز بودن درس‌ها یا ثبت دانشگاه تأیید نمی‌شود. انتقال برنامه نیاز به تأیید در صفحه بعد دارد.</p>
      <Link to="/demo" state={makeDemoPlanHandoff(selected)} className="vc-quick-link">انتقال به برنامه‌ریز کامل <ArrowLeft size={16} aria-hidden="true"/></Link>
    </div>
  </section>;
}
