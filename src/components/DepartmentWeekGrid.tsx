import React,{useMemo,useState} from 'react';
import {layoutDepartmentWeek,type DepartmentWeekDay} from '../domain/department-week-layout';
import {departmentClock} from '../domain/department-slot-rules';
const scale=1.35;
const fa=(n:number)=>n.toLocaleString('fa-IR');
export function DepartmentWeekGrid({days,courseName,instructorName}:{days:readonly DepartmentWeekDay[];courseName:(id:string)=>string;instructorName:(id:string)=>string}){
 const [filter,setFilter]=useState('');
 const all=days.flatMap(d=>d.sessions);
 const teachers=[...new Set(all.map(s=>s.instructorId))].sort();
 const active=teachers.includes(filter)?filter:'';
 const week=useMemo(()=>layoutDepartmentWeek(days.map(d=>({...d,sessions:d.sessions.filter(s=>!active||s.instructorId===active)}))),[days,active]);
 const ticks=Array.from({length:Math.floor((week.end-week.start)/60)+1},(_,i)=>week.start+i*60);
 const height=(week.end-week.start)*scale;
 return <section aria-label="برنامه هفتگی گروه" className="vh-department-panel space-y-3">
  <div className="flex flex-wrap items-center justify-between gap-2"><h4>برنامه هفتگی گروه</h4><label className="text-xs">استاد <select aria-label="فیلتر استاد جدول" className="vh-department-field min-h-11 rounded-lg border px-2" value={active} onChange={e=>setFilter(e.target.value)}><option value="">همه استادان</option>{teachers.map(id=><option key={id} value={id}>{instructorName(id)}</option>)}</select></label></div>
  <p className="vh-department-note">هفت روز، ساعت واقعی و کلاس‌های هم‌زمان در ستون‌های کنار هم؛ هم‌زمانی استادان مختلف خطا نیست. برای هفتهٔ پرتراکم، جدول را افقی حرکت دهید. گروه‌های دارای هشدار با کادر خط‌چین نشان داده می‌شوند.</p>
  <div className="vh-department-week-scroll" role="region" aria-label="جدول زمان‌محور هفتگی" tabIndex={0} data-department-week>
   <div className="vh-department-week-grid" style={{height:height+44}}>
    <div className="vh-department-time-axis"><div className="vh-department-day-title">ساعت</div><div className="vh-department-time-track" style={{height}}>{ticks.map(t=><span key={t} style={{top:(t-week.start)*scale}}><bdi>{departmentClock(t)}</bdi></span>)}</div></div>
    {week.days.map(day=><div key={day.day} data-week-day={day.day} data-week-lanes={day.lanes} className="vh-department-week-day" style={{width:Math.max(140,day.lanes*154)}}><div className="vh-department-day-title">{day.day}</div><div className="vh-department-time-track" style={{height}}>
     {ticks.map(t=><div key={t} aria-hidden="true" className="vh-department-hour-line" style={{top:(t-week.start)*scale}}/>)}
     {day.blocks.map(s=><div key={s.sectionId+':'+s.index} data-department-session={s.sectionId+':'+s.index} data-lane={s.lane} data-resource-valid={s.valid} className="vh-department-week-block" style={{top:s.offset*scale,height:s.duration*scale,insetInlineStart:(100*s.lane/day.lanes)+'%',width:(100/day.lanes)+'%'}}><div><bdi>{departmentClock(s.start)}–{departmentClock(s.end)}</bdi><strong>{courseName(s.courseId)}</strong><span>{instructorName(s.instructorId)}</span><span>{s.valid?'':'نیازمند بررسی'}</span></div></div>)}
    </div></div>)}
   </div>
  </div>
  <details><summary className="min-h-11 cursor-pointer text-sm font-bold">فهرست کامل جلسات و ساعت‌ها ({fa(week.days.reduce((n,d)=>n+d.blocks.length,0))})</summary><ul className="space-y-1 text-xs">{week.days.flatMap(d=>d.blocks.map(s=><li key={s.sectionId+':'+s.index}>{d.day} · <bdi>{departmentClock(s.start)}–{departmentClock(s.end)}</bdi> · {courseName(s.courseId)} · {instructorName(s.instructorId)}{s.valid?'':' · نیازمند بررسی'}</li>))}</ul></details>
 </section>;
}
