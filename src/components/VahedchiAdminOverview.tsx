import React from 'react';
import {ArrowUpLeft,BookOpen,GraduationCap,School,Users,Info,Layers3} from 'lucide-react';
import type {LucideIcon} from 'lucide-react';
import type {AdminTab} from '../utils/admin-navigation';
import {adminOverviewActions,adminOverviewValue,overviewMetricGroups,type AdminOverviewStats} from '../brand/admin-overview-model';

interface Item{id:AdminTab;label:string;icon:LucideIcon}
interface Props{allowed:readonly Item[];stats:AdminOverviewStats|null;loading:boolean;failed:boolean;demo:boolean;onSelect:(id:AdminTab)=>void}

export function VahedchiAdminOverview({allowed,stats,loading,failed,demo,onSelect}:Props){
 const actions=adminOverviewActions(allowed);
 const status=loading?'در حال دریافت آمار…':failed||!stats?'آمار فعلاً در دسترس نیست.':'آمار دریافت‌شده از سرویس';
 const icons={people:Users,curriculum:GraduationCap,organization:School};
 return <div className="vh-admin-overview" data-admin-overview="semester-operations">
  <section className="vh-admin-start" aria-labelledby="vh-admin-start-heading">
   <div className="vh-admin-start-heading"><span className="vh-admin-start-icon"><Layers3 size={25} aria-hidden="true"/></span><div><h3 id="vh-admin-start-heading">عملیات ترم</h3><p>از بررسی نیاز دانشجویان تا مدیریت چارت و ارائهٔ درس‌ها</p></div></div>
   {actions.length>0?<div className="vh-admin-task-grid">{actions.map(({id,title,description,item},i)=>{
    const Icon=item.icon;
    return <button key={id} type="button" className="vh-admin-task" data-admin-overview-task={id} data-featured={i===0} onClick={()=>onSelect(id)} aria-label={'بازکردن بخش '+item.label}>
      <span className="vh-admin-task-icon"><Icon size={22} aria-hidden="true"/></span><span className="vh-admin-task-copy"><strong>{title}</strong><small>{description}</small></span><ArrowUpLeft size={17} aria-hidden="true"/>
    </button>;
   })}</div>:<p className="vh-admin-overview-note">در محدودهٔ فعلی میان‌بری برای نمایش موجود نیست.</p>}
  </section>
  <section className="vh-admin-data" aria-labelledby="vh-admin-data-heading" aria-busy={loading}>
   <div className="vh-admin-data-heading"><div><h3 id="vh-admin-data-heading">تصویر کلی داده‌های آموزشی</h3><p>{demo?'اطلاعات نمونه در همین مرورگر':'شمارش رکوردهای گزارش‌شده؛ نه ارزیابی عملکرد آموزشی'}</p></div><p role="status" className="vh-admin-data-status">{status}</p></div>
   <div className="vh-admin-data-grid">{overviewMetricGroups.map(group=>{
    const Icon=icons[group.id];
    return <section className="vh-admin-metric-group" key={group.id} data-admin-metric-group={group.id} aria-label={group.title}><h4><Icon size={20} aria-hidden="true"/>{group.title}</h4>
      <dl>{group.metrics.map(metric=><div key={metric.key} data-admin-metric={metric.key}><dt>{metric.label}</dt><dd>{adminOverviewValue(stats,metric.key,loading,failed)}</dd></div>)}</dl>
    </section>;
   })}</div>
   <p className="vh-admin-overview-note">خط تیره یعنی مقدار معتبر دریافت نشده؛ با صفر واقعی متفاوت است.</p>
  </section>
  <section className="vh-admin-boundary" aria-label="مرز اعتبار داده‌ها"><Info size={22} aria-hidden="true"/><div><h3>مرز اعتبار داده‌ها</h3><p>{demo?'این پنل فقط داده‌های آزمایشی ذخیره‌شده در مرورگر را نشان می‌دهد؛ موتور رسمی قوانین و دیتابیس مرکزی اجرا نمی‌شوند.':'نمایش داشبورد به‌تنهایی سلامت اتصال به دیتابیس یا صحت موتور قوانین را تأیید نمی‌کند.'}</p><p>{demo?'شبیه‌ساز محلی — بدون سرور':'وضعیت اتصال تأییدنشده — نیازمند آزمون سلامت API'}</p></div></section>
 </div>;
}
