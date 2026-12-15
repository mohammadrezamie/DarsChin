import type {AdminTab} from '../utils/admin-navigation';
import {displayCockpitCount} from './workspace-cockpit-model';

export const overviewMetricGroups=[
 {id:'people',title:'جامعهٔ آموزشی',metrics:[{key:'totalUsers',label:'کل کاربران ثبت‌نامی'},{key:'totalStudents',label:'دانشجویان ثبت‌نام‌شده'}]},
 {id:'curriculum',title:'داده‌های برنامه‌ریزی',metrics:[{key:'totalCourses',label:'عناوین دروس در بانک'},{key:'totalCurricula',label:'چارت‌های تحصیلی'},{key:'totalMajors',label:'رشته‌های تحصیلی'},{key:'totalTracks',label:'گرایش‌های تخصصی'},{key:'totalDegreeLevels',label:'مقاطع تحصیلی'}]},
 {id:'organization',title:'ساختار دانشگاه',metrics:[{key:'totalUniversities',label:'دانشگاه‌ها'},{key:'totalCampuses',label:'واحدهای دانشگاهی'},{key:'totalProvinces',label:'استان‌ها'}]},
] as const;
export type AdminOverviewMetric=typeof overviewMetricGroups[number]['metrics'][number]['key'];
export type AdminOverviewStats=Partial<Record<AdminOverviewMetric,number>>;
export function adminOverviewValue(stats:AdminOverviewStats|null,key:AdminOverviewMetric,loading:boolean,failed:boolean){
 return displayCockpitCount(loading||failed?null:stats?.[key]);
}
const actions=[
 {id:'demand',title:'نیازسنجی ترم آینده',description:'درخواست‌های درس و گزارش‌های گروه را بررسی کنید.'},
 {id:'offerings',title:'مدیریت ارائهٔ درس‌ها',description:'گروه‌های درسی، استادان و زمان‌های ارائه را مرور کنید.'},
 {id:'curricula',title:'چارت‌های تحصیلی',description:'ساختار دروس و چارت ورودی‌ها را مدیریت کنید.'},
 {id:'courses',title:'بانک دروس',description:'کد، عنوان و اطلاعات پایهٔ درس‌ها را بررسی کنید.'},
 {id:'academic-rules',title:'قوانین آموزشی',description:'پیش‌نیازها و هم‌نیازها را در محدوده مجاز مدیریت کنید.'},
 {id:'imports',title:'پایش داده‌های ورودی',description:'فایل‌های ورودی و خطاهای داده را مرور کنید.'},
 {id:'diagnostics',title:'دیاگنوستیک سامانه',description:'وضعیت واقعی سرویس‌ها را از مسیر عیب‌یابی بررسی کنید.'},
] as const satisfies readonly {id:AdminTab;title:string;description:string}[];
/** Do not derive authorization from metrics or text; intersect existing menu. */
export function adminOverviewActions<T extends {id:AdminTab}>(allowed:readonly T[]){
 return actions.flatMap(action=>{
  const item=allowed.find(row=>row.id===action.id);
  return item?[{...action,item}]:[];
 });
}
