import type {AdminTab} from './admin-navigation';

type NavigationItem={id:AdminTab;label:string};
type NavigationGroup<T extends NavigationItem>={title:string;items:readonly T[]};
const aliases:Partial<Record<AdminTab,readonly string[]>>={
  overview:['آمار','داشبورد','پیشخوان'],
  provinces:['استان','جغرافیا'],
  campuses:['دانشگاه','پردیس','واحد دانشگاهی'],
  degrees:['کارشناسی','کارشناسی ارشد','دکتری'],
  majors:['رشته','رشته تحصیلی'],
  tracks:['گرایش','تخصص'],
  'entry-years':['ورودی','سال ورود'],
  curricula:['چارت','برنامه درسی','سرفصل'],
  courses:['درس','کد درس','بانک درس'],
  'academic-rules':['پیش نیاز','پیشنیاز','هم نیاز','همنیاز','شرایط درس'],
  terms:['ترم','نیمسال'],
  offerings:['برنامه کلاس','برنامه ارائه','استاد','ساعت کلاس','گروه درسی'],
  imports:['اکسل','ورود اطلاعات','وارد کردن داده'],
  demand:['نیاز سنجی','تقاضای درس','گزارش دانشجو','درخواست درس'],
  'academic-settings':['سقف واحد','آیین نامه','معدل'],
  users:['حساب کاربری','نقش','مجوز','سطح دسترسی'],
  diagnostics:['سلامت سامانه','عیب یابی'],
  logs:['گزارش رخداد','سوابق سیستم'],
  support:['تیکت','پشتیبانی'],
  'sms-center':['پیامک','sms'],
};

/** Search presentation labels, not records. Physical Arabic/Persian variants,
 * half-spaces, diacritics and digits map to a single searchable form. */
export function normalizeAdminSearch(value:string):string{
  return value.normalize('NFKC').toLowerCase()
    .replace(/[يى]/g,'ی').replace(/ك/g,'ک')
    .replace(/[\u064B-\u065F\u0670\u0640]/g,'')
    .replace(/[۰-۹٠-٩]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.includes(d)?'۰۱۲۳۴۵۶۷۸۹'.indexOf(d):'٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[\u200c\u200d\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,' ')
    .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}

/** The caller must supply its already role-filtered menu. This function
 * cannot create destinations or expand permission. Group order is stable. */
export function filterAdminNavigation<T extends NavigationItem>(groups:readonly NavigationGroup<T>[],query:string){
  const normalized=normalizeAdminSearch(query),tokens=normalized.split(/\s+/).filter(Boolean);
  return groups.map(group=>({
    ...group,items:group.items.filter(item=>{
      if(!tokens.length)return true;
      const fields=[group.title,item.label,...(aliases[item.id]??[])].map(normalizeAdminSearch);
      const searchable=fields.join(' ');
      return tokens.every(token=>searchable.includes(token)||fields.some(field=>field.replace(/\s+/g,'').includes(token)));
    }),
  })).filter(group=>group.items.length>0);
}

/** Recent history is explicit navigation only, scoped to the current
 * account/menu and intersected with currently permitted items on every read. */
export type AdminRecentNavigation={scope:string;ids:readonly AdminTab[]};
export function recentAdminItems<T extends NavigationItem>(recent:AdminRecentNavigation,scope:string,allowed:readonly T[]):T[]{
  if(recent.scope!==scope)return [];
  return [...new Set(recent.ids)].flatMap(id=>{const item=allowed.find(a=>a.id===id);return item?[item]:[];}).slice(0,3);
}
export function rememberAdminDestination(recent:AdminRecentNavigation,scope:string,id:AdminTab,allowed:readonly NavigationItem[]):AdminRecentNavigation{
  if(!allowed.some(item=>item.id===id))return recent.scope===scope?recent:{scope,ids:[]};
  const prior=recentAdminItems(recent,scope,allowed).map(item=>item.id);
  return {scope,ids:[id,...prior.filter(other=>other!==id)].slice(0,3)};
}
