import React,{lazy,Suspense,useState} from 'react';
const DepartmentPlanningDemo=lazy(()=>import('./DepartmentPlanningDemo').then(module=>({default:module.DepartmentPlanningDemo})));

/** Mounted only behind the isolated product-preview guard in AdminDashboard.
 * Opening loads the actual editor; closing it keeps local draft edits until
 * the user leaves this workspace. No persistence or live permission changes. */
export function DepartmentPlanningPreview(){
 const [loaded,setLoaded]=useState(false);
 return <details className="vh-department-preview" data-department-preview onToggle={event=>{if(event.currentTarget.open)setLoaded(true);}}>
  <summary>برنامه‌ریزی ارائهٔ ترم آینده (نمونه)</summary>
  <p className="vh-department-note">این پیش‌نویس ساختگی مستقل از ارائه‌های ترمی است؛ تغییرات آن فقط تا خروج از این بخش در حافظه می‌مانند.</p>
  {loaded&&<Suspense fallback={<p role="status" className="vh-department-note">در حال آماده‌سازی برنامه‌ریز…</p>}><DepartmentPlanningDemo/></Suspense>}
 </details>;
}
