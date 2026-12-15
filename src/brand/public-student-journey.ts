import {BookOpen,CalendarDays,ClipboardList,GitBranch,Layers3} from 'lucide-react';

/** One public vocabulary for the actual student tasks. No eligibility or
 * registration logic lives here; these are presentation-only destinations. */
export const studentTools=[
 {icon:BookOpen,title:'پرونده و چارت تحصیلی',desc:'درس‌های گذرانده و باقی‌مانده را بر اساس چارت خود مرور کن.',tab:'passed',stage:'prepare'},
 {icon:GitBranch,title:'شرایط انتخاب درس',desc:'پیش‌نیاز، هم‌نیاز و دلیل وضعیت هر درس را بررسی کن.',tab:'recommendations',stage:'prepare'},
 {icon:Layers3,title:'درس و استاد',desc:'گروه‌های ارائه‌شده و گزینه‌های جایگزین را با هم مقایسه کن.',tab:'offerings',stage:'choose'},
 {icon:CalendarDays,title:'برنامه هفتگی و امتحان',desc:'زمان کلاس‌ها و امتحان‌ها را کنار هم ببین و تداخل‌ها را بررسی کن.',tab:'schedule',stage:'choose'},
 {icon:ClipboardList,title:'صف ثبت در معیار',desc:'اولویت‌ها و کدهای درس را برای ثبت دستی آماده کن.',tab:'registration',stage:'register'},
] as const;
export type StudentTask=typeof studentTools[number]['tab'];
export const semesterStages=[
 {id:'prepare',title:'آماده‌سازی ترم',icon:BookOpen},
 {id:'choose',title:'ساخت برنامه',icon:CalendarDays},
 {id:'register',title:'آماده‌سازی ثبت',icon:ClipboardList},
] as const;
