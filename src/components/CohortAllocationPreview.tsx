import React,{lazy,Suspense,useState} from 'react';
const CohortAllocationDemo=lazy(()=>import('./CohortAllocationDemo').then(m=>({default:m.CohortAllocationDemo})));
export function CohortAllocationPreview(){
 const [loaded,setLoaded]=useState(false);
 return <details className="vh-department-preview" data-cohort-preview onToggle={event=>{if(event.currentTarget.open)setLoaded(true);}}>
  <summary>الگوچین ورودی جدید (نمونه)</summary>
  <p className="vh-department-note">ظرفیت‌های این نمونه مستقل از پیش‌نویس ارائهٔ بالا هستند. هیچ گروهی رزرو نمی‌شود و داده‌ها تا خروج از این بخش در حافظه می‌مانند.</p>
  {loaded&&<Suspense fallback={<p role="status">در حال آماده‌سازی الگوچین…</p>}><CohortAllocationDemo/></Suspense>}
 </details>;
}
