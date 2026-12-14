import React,{useState} from 'react';
import {generateDepartmentSlots,departmentClock,type DepartmentSlotRule,type SlotRuleIssue} from '../domain/department-slot-rules';
const labels:Record<SlotRuleIssue,string>={'invalid-rule':'قواعد نامعتبر','unknown-duration':'مدت تدریس نامشخص','unknown-end':'پایان مجاز نامشخص','unknown-break':'وقفه نامشخص','unverified-rule':'فاقد تأیید رسمی'};
const field='vh-department-field min-h-11 w-full rounded-lg border px-2';
const initial=(credits:number):DepartmentSlotRule=>({credits,minutesPerCredit:50,start:'08:00',end:credits===3?'18:30':null,draftEnd:'18:30',breakRule:credits===3?{kind:'interval',start:'12:10',end:'12:40'}:{kind:'unknown'},verified:false});
export function DepartmentSlotRulePreview(){
 const [rules,setRules]=useState(()=>[1,2,3].map(initial));
 const [index,setIndex]=useState(2);
 const rule=rules[index],result=generateDepartmentSlots(rule);
 const update=(patch:Partial<DepartmentSlotRule>)=>setRules(old=>old.map((r,i)=>i===index?{...r,...patch}:r));
 return <details className="vh-department-panel" data-department-slot-preview>
  <summary className="cursor-pointer min-h-11 font-bold">پیش‌نمایش قواعد ساعت‌بندی نظری</summary>
  <p className="vh-department-note">نمونهٔ محاسباتی مستقل؛ این تنظیمات به برنامه یا تأیید آن اعمال نمی‌شوند. پایان و وقفهٔ یک و دو واحدی هنوز نامشخص است. الگوی سه واحدی نیز در این محیط تأیید رسمی نشده است.</p>
  <div className="flex flex-wrap gap-2 my-3" role="group" aria-label="تعداد واحد نظری">{rules.map((r,i)=><button type="button" key={r.credits} aria-pressed={i===index} className="dc-secondary-action min-h-11 px-3" onClick={()=>setIndex(i)}>{r.credits.toLocaleString('fa-IR')} واحد</button>)}</div>
  <div className="grid gap-2 sm:grid-cols-3">
   <label className="text-xs">پایان مجاز<input aria-label="پایان مجاز" type="time" className={field} value={rule.end??''} onChange={e=>update({end:e.target.value||null})}/></label>
   <label className="text-xs">وقفه<select aria-label="قاعده وقفه" className={field} value={rule.breakRule.kind} onChange={e=>update({breakRule:e.target.value==='interval'?{kind:'interval',start:'',end:''}:e.target.value==='none'?{kind:'none'}:{kind:'unknown'}})}><option value="unknown">نامشخص</option><option value="none">بدون وقفه (فرض نمونه)</option><option value="interval">بازه وقفه</option></select></label>
   <label className="text-xs">پایان نمایشی پیش‌نویس<input aria-label="پایان نمایشی پیش‌نویس" type="time" className={field} value={rule.draftEnd??''} onChange={e=>update({draftEnd:e.target.value||null})}/></label>
   {rule.breakRule.kind==='interval'&&<><label className="text-xs">شروع وقفه<input aria-label="شروع وقفه" type="time" className={field} value={rule.breakRule.start} onChange={e=>update({breakRule:{kind:'interval',start:e.target.value,end:rule.breakRule.kind==='interval'?rule.breakRule.end:''}})}/></label><label className="text-xs">پایان وقفه<input aria-label="پایان وقفه" type="time" className={field} value={rule.breakRule.end} onChange={e=>update({breakRule:{kind:'interval',start:rule.breakRule.kind==='interval'?rule.breakRule.start:'',end:e.target.value}})}/></label></>}
  </div>
  <p role="status" className="vh-department-note mt-3">{result.issues.map(i=>labels[i]).join(' · ')||'قواعد کامل'} · {result.slots.length.toLocaleString('fa-IR')} بازه پیشنهادی</p>
  <div className="vh-department-table mt-2" role="region" aria-label="بازه‌های نظری نمونه" tabIndex={0}><table><thead><tr><th>ساعت</th><th>دقیقه تدریس</th><th>دقیقه اشغال</th><th>وقفه</th></tr></thead><tbody>{result.slots.map(slot=><tr key={slot.start} data-theory-slot={departmentClock(slot.start)} data-provisional={slot.provisional}><td><bdi>{departmentClock(slot.start)}–{departmentClock(slot.end)}</bdi></td><td>{slot.instructionMinutes.toLocaleString('fa-IR')}</td><td>{slot.occupiedMinutes.toLocaleString('fa-IR')}</td><td>{slot.teachingSegments.length>1?<bdi>{departmentClock(slot.teachingSegments[0].end)}–{departmentClock(slot.teachingSegments[1].start)}</bdi>:'—'}</td></tr>)}</tbody></table></div>
  <p className="vh-department-note mt-2">قواعد عملی و ترکیبی هنوز تعریف نشده‌اند؛ از الگوی نظری برای آن‌ها استفاده نمی‌شود.</p>
 </details>;
}
