import type {StudentWorkspaceId} from '../utils/student-workspace-navigation';
import type {AdminTab} from '../utils/admin-navigation';

export type StudentCockpitAction={id:StudentWorkspaceId;label:string;description:string};
const studentActions:readonly StudentCockpitAction[]=[
  {id:'registration',label:'ادامه مسیر انتخاب واحد',description:'درس‌ها، استاد و ترتیب ثبت'},
  {id:'schedule',label:'مرور هفته من',description:'جدول کلاس‌ها و امتحان‌ها'},
  {id:'passed',label:'مرور سوابق من',description:'دروس گذرانده و سوابق'},
  {id:'offerings',label:'بررسی گروه‌های ترم',description:'درس‌های ارائه‌شده'},
  {id:'demand',label:'مرور نیازسنجی من',description:'فرم و سوابق در دسترس'},
];
export function studentCockpitActions(demandAccessible:boolean){
  return studentActions.filter(action=>action.id!=='demand'||demandAccessible);
}
const adminPriority:readonly AdminTab[]=['demand','offerings','curricula','imports','academic-rules','terms','support'];
/** Presentation only: intersect with existing role-filtered navigation. */
export function adminCockpitActions<T extends {id:AdminTab}>(allowed:readonly T[],demandOnly:boolean):T[]{
  return adminPriority.flatMap(id=>{
    if(demandOnly&&id!=='demand')return [];
    const item=allowed.find(a=>a.id===id);
    return item?[item]:[];
  }).slice(0,4);
}
export function displayCockpitCount(value:number|null|undefined):string{
  return typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?new Intl.NumberFormat('fa-IR').format(value):'—';
}

const studentSectionDetails:Record<StudentWorkspaceId,string>={
  offerings:'گروه‌های ارائه‌شده و وضعیت شرایط آموزشی را مرور کن.',
  schedule:'کلاس‌ها، امتحان‌ها و تداخل‌های برنامه را بررسی کن.',
  registration:'درس‌ها، گروه‌ها و ترتیب ثبت دستی را مدیریت کن.',
  recommendations:'پیشنهادها را با شرایط آموزشی و برنامه خودت مقایسه کن.',
  wishlist:'درس‌های مورد علاقه برای بررسی بعدی در این بخش قرار دارند.',
  passed:'سوابق دروس گذرانده را مرور و اصلاح کن.',
  demand:'فرم‌های قابل پاسخ و سوابق نیازسنجی را بررسی کن.',
  support:'راهنما و مسیر گزارش مشکل را پیدا کن.',
};
export function studentSectionDetail(id:StudentWorkspaceId):string{return studentSectionDetails[id];}
