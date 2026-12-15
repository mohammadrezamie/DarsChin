import React,{useState,useId} from 'react';
import {ArrowUp,ArrowDown,CheckCircle2,BookOpen,CalendarDays,AlertTriangle,RotateCcw,ClipboardList,GraduationCap} from 'lucide-react';
import {DEMO_INITIAL_IDS} from '../demo/course-planner';
import {publicRecord,initialPublicRecord,publicRecordSummary,publicQueueRows,publicQueueSummary,movePublicQueue,publicGroupOptions,publicGroupComparison,publicDemandSummary,type PublicDemandEntry} from './public-tour-sample';
import './public-product-tours.css';
const fa=(n:number)=>n.toLocaleString('fa-IR');
export function AcademicRecordTour(){
 const [ids,setIds]=useState<string[]>([...initialPublicRecord]);
 const summary=publicRecordSummary(ids);
 return <figure className="vh-proof vh-tour" data-public-tour="record">
  <figcaption><strong><BookOpen size={22} aria-hidden="true"/> دفتر سوابق تحصیلی</strong><small>چهار درس فرضی</small></figcaption>
  <div className="vh-tour-meter"><span>پیشرفت در این نمونه</span><strong>{fa(summary.passed)} از {fa(summary.total)} درس · {fa(summary.units)} واحد</strong><progress aria-label="پیشرفت نمونه" value={summary.passed} max={summary.total}/></div>
  <div className="vh-tour-record">{publicRecord.map(c=><label key={c.id}><input type="checkbox" checked={ids.includes(c.id)} onChange={e=>{const checked=e.currentTarget.checked;setIds(prev=>checked?[...prev,c.id]:prev.filter(x=>x!==c.id));}}/><span><strong>{c.name}</strong><small>{c.term} · {fa(c.units)} واحد</small></span><span className="vh-tour-state">{ids.includes(c.id)?'گذرانده':'باقی‌مانده'}</span></label>)}</div>
  <p role="status">{fa(summary.units)} واحد از درس‌های فرضی علامت خورده است. این تعداد، سقف مجاز ترم یا تأیید کارنامه نیست.</p>
 </figure>;
}
export function GroupComparisonTour(){
 const [choice,setChoice]=useState<string>('A'),groupName=useId();
 const {group,other,overlap}=publicGroupComparison(choice);
 return <figure className="vh-proof vh-tour" data-public-tour="groups">
  <figcaption><strong><CalendarDays size={22} aria-hidden="true"/> مقایسه گروه‌های ریاضی ۲</strong><small>دو گروه ساختگی</small></figcaption>
  <p className="vh-tour-existing">در برنامه نمونه: {other.name} · {other.day} · <bdi dir="ltr">{other.start}–{other.end}</bdi></p>
  <fieldset className="vh-tour-group-options"><legend>گروه پیشنهادی خودت را انتخاب کن</legend>{publicGroupOptions.map(g=><label key={g.id} data-selected={choice===g.id}><input type="radio" name={groupName} checked={choice===g.id} onChange={()=>setChoice(g.id)} value={g.id}/><span><strong>{g.label}</strong><small>{g.instructor} · {g.day}</small></span><bdi dir="ltr">{g.start}–{g.end}</bdi></label>)}</fieldset>
  <p className="vh-proof-result" role="status" data-state={overlap?'blocked':'clear'}>{overlap?<AlertTriangle size={20} aria-hidden="true"/>:<CheckCircle2 size={20} aria-hidden="true"/>}{overlap?'این گروه با کلاس موجود هم‌پوشانی دارد.':'در این مثال، ساعت گروه انتخابی با کلاس موجود تداخل ندارد.'}</p>
  <p>{group.label} فقط برای مقایسه نمایش داده می‌شود. هیچ ظرفیت، تأیید آموزشی یا رزروی اعلام نمی‌شود.</p>
 </figure>;
}
export function RegistrationQueueTour(){
 const [order,setOrder]=useState<string[]>([...DEMO_INITIAL_IDS]),[marked,setMarked]=useState<string[]>([]);
 const rows=publicQueueRows(order),summary=publicQueueSummary(order,marked);
 return <figure className="vh-proof vh-tour" data-public-tour="queue">
  <figcaption><strong><ClipboardList size={22} aria-hidden="true"/> صف ثبت دستی نمونه</strong><small>بدون اتصال به معیار</small></figcaption>
  <div className="vh-tour-meter"><span>علامت‌گذاری شخصی</span><strong>{fa(summary.marked)} از {fa(summary.total)} درس · {fa(summary.units)} واحد</strong><progress aria-label="تعداد درس‌های علامت‌خورده" value={summary.marked} max={summary.total}/></div>
  <ol className="vh-queue-tour-list">{rows.map((c,i)=><li key={c.id} data-tour-course={c.id}><span className="vh-tour-rank">{fa(i+1)}</span><div><strong>{c.name}</strong><small><bdi dir="ltr">{c.code}</bdi> · {fa(c.units)} واحد</small><label><input type="checkbox" checked={marked.includes(c.id)} onChange={e=>{const checked=e.currentTarget.checked;setMarked(prev=>checked?[...prev,c.id]:prev.filter(x=>x!==c.id));}}/> علامت شخصی</label></div><div className="vh-tour-reorder"><button type="button" disabled={i===0} aria-label={'بالا بردن '+c.name} onClick={()=>setOrder(prev=>movePublicQueue(prev,c.id,-1))}><ArrowUp size={19} aria-hidden="true"/></button><button type="button" disabled={i===rows.length-1} aria-label={'پایین بردن '+c.name} onClick={()=>setOrder(prev=>movePublicQueue(prev,c.id,1))}><ArrowDown size={19} aria-hidden="true"/></button></div></li>)}</ol>
  <button className="vh-tour-reset" type="button" onClick={()=>{setOrder([...DEMO_INITIAL_IDS]);setMarked([]);}}><RotateCcw size={17} aria-hidden="true"/> بازنشانی صف نمونه</button>
  <p role="status">{fa(summary.marked)} مورد علامت خورده است؛ هیچ درسی ثبت نشده و هیچ کد واقعی دانشگاهی کپی یا ارسال نمی‌شود.</p>
 </figure>;
}
export function UniversityDemandTour(){
 const [entry,setEntry]=useState<PublicDemandEntry>('all'),summary=publicDemandSummary(entry);
 return <figure className="vh-proof vh-tour" data-public-tour="demand">
  <figcaption><strong><GraduationCap size={22} aria-hidden="true"/> گزارش نیازسنجی نمونه</strong><small>درخواست‌های فرضی</small></figcaption>
  <label className="vh-tour-filter">ورودی دانشجو<select value={entry} onChange={e=>setEntry(e.currentTarget.value as PublicDemandEntry)}><option value="all">همه ورودی‌های نمونه</option><option value="۱۴۰۲">۱۴۰۲</option><option value="۱۴۰۳">۱۴۰۳</option></select></label>
  <p role="status">تعداد درخواست‌های نمونه: {fa(summary.total)}</p>
  <div className="vh-tour-demand">{summary.counts.map(([name,count])=><div key={name}><span>{name}</span><strong>{fa(count)} درخواست</strong><div aria-hidden="true"><i style={{width:100*count/Math.max(1,summary.total)+'%'}}/></div></div>)}</div>
  <p>گزارش فرضی فقط نحوهٔ تفکیک درخواست‌ها را نشان می‌دهد؛ آمار دانشگاه یا تضمین ارائه درس نیست.</p>
 </figure>;
}
