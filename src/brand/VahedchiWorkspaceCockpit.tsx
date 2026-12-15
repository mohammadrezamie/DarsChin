import React from 'react';
import {studentPointerHandlers} from './student-pointer-motion';
import {vahedchiProduct} from './vahedchi-preview';
import {ArrowLeft,BookOpen,CalendarDays,GraduationCap,Layers,ClipboardList,ShieldCheck,CheckCircle2,AlertTriangle} from 'lucide-react';
import type {LucideIcon} from 'lucide-react';
import {studentCockpitActions,adminCockpitActions,displayCockpitCount} from './workspace-cockpit-model';
import type {StudentWorkspaceId} from '../utils/student-workspace-navigation';
import type {AdminTab} from '../utils/admin-navigation';
import {VahedchiMark} from './VahedchiMark';

const studentIcons:Partial<Record<StudentWorkspaceId,LucideIcon>>={registration:GraduationCap,schedule:CalendarDays,passed:BookOpen,offerings:Layers,demand:ClipboardList};
function Metric({label,value}:{label:string;value:number|null|undefined}){
  return <div className="vc-cockpit-metric"><span>{label}</span><strong>{displayCockpitCount(value)}</strong></div>;
}
function CockpitTitle({kicker,title,description,professional=false}:{kicker:string;title:string;description:string;professional?:boolean}){
  return <div className="vc-cockpit-top"><div className="vc-cockpit-symbol"><VahedchiMark/></div><div className="vc-cockpit-title"><p>{kicker}</p><h2>{title}</h2><span>{description}</span></div>{!professional&&!vahedchiProduct&&<div className="vc-cockpit-orbit" aria-hidden="true"><i/><i/><i/></div>}</div>;
}
export function VahedchiStudentCockpit({ready,selected,conflicts,unitLimit,active,demandAccessible,onSelect}:{ready:boolean;selected:number;conflicts:number;unitLimit:number|null|undefined;active:StudentWorkspaceId;demandAccessible:boolean;onSelect:(id:StudentWorkspaceId)=>void}){
  return <section className="vc-cockpit" id="vc-student-cockpit" tabIndex={-1} aria-label="پیشخوان دانشجویی واحدچی" data-workspace="student">
    <CockpitTitle kicker="واحدچی · میز کار نمونه" title="ترم من، مسیر من" description="از سوابق تا برنامه هفتگی و صف ثبت"/>
    <div className="vc-cockpit-metrics"><Metric label="گروه‌های منتخب" value={ready?selected:null}/><Metric label="تداخل‌های زمانی شناسایی‌شده" value={ready?conflicts:null}/><Metric label="سقف واحد گزارش‌شده" value={ready?unitLimit:null}/></div>
    <p className="vc-cockpit-note">{ready&&conflicts>0?<AlertTriangle size={17} aria-hidden="true"/>:<ShieldCheck size={17} aria-hidden="true"/>}<span>{!ready?'دریافت اطلاعات برنامه هنوز کامل نشده است.':conflicts>0?'برنامه را پیش از ثبت دستی از نظر تداخل بررسی کن.':'این آمار نمونه است و تأیید مجاز بودن انتخاب واحد نیست.'}</span></p>
    <div className="vc-cockpit-actions">{studentCockpitActions(demandAccessible).map(item=>{const Icon=studentIcons[item.id]??BookOpen;return <button key={item.id} data-cockpit-action={item.id} data-student-motion={vahedchiProduct?undefined:"card"} {...(vahedchiProduct?{}:studentPointerHandlers)} type="button" aria-pressed={active===item.id} onClick={()=>onSelect(item.id)}><span className="vc-cockpit-action-icon"><Icon size={22} aria-hidden="true"/></span><span className="vc-cockpit-action-copy"><b>{item.label}</b><small>{item.description}</small></span><ArrowLeft size={17} aria-hidden="true"/></button>})}</div>
  </section>;
}
type AdminItem={id:AdminTab;label:string;icon:LucideIcon};
export function VahedchiAdminCockpit({allowed,active,demandOnly,stats,onSelect}:{allowed:readonly AdminItem[];active:AdminTab;demandOnly:boolean;stats:{totalStudents:number;totalCurricula:number;totalCourses:number}|null;onSelect:(id:AdminTab)=>void}){
  const actions=adminCockpitActions(allowed,demandOnly);
  return <section className="vc-cockpit" aria-label="پیشخوان مدیریت واحدچی" data-workspace="admin" data-design-audience="professional">
    <CockpitTitle professional kicker="واحدچی · مدیریت نمونه" title={demandOnly?'میز کار مدیر گروه':'مرکز عملیات آموزشی'} description={demandOnly?'نیازسنجی در محدوده مجاز':'مسیر کوتاه به بخش‌های آموزشی موجود'}/>
    {!demandOnly&&<div className="vc-cockpit-metrics"><Metric label="دانشجویان نمونه" value={stats?.totalStudents}/><Metric label="چارت‌های نمونه" value={stats?.totalCurricula}/><Metric label="درس‌های نمونه" value={stats?.totalCourses}/></div>}
    <p className="vc-cockpit-note"><CheckCircle2 size={17} aria-hidden="true"/><span>میان‌برها فقط از بخش‌های در دسترس همین نقش ساخته شده‌اند. داده‌ها آزمایشی‌اند.</span></p>
    <div className="vc-cockpit-actions">{actions.map(({id,label,icon:Icon})=><button type="button" key={id} data-cockpit-action={id} aria-pressed={active===id} onClick={()=>onSelect(id)}><span className="vc-cockpit-action-icon"><Icon size={22} aria-hidden="true"/></span><span className="vc-cockpit-action-copy"><b>{label}</b></span><ArrowLeft size={17} aria-hidden="true"/></button>)}</div>
  </section>;
}
