import {BookOpen,CalendarDays,Layers3,MessageCircle,Zap,Sparkles,Bookmark,ClipboardList} from 'lucide-react';
import type {StudentWorkspaceId} from '../utils/student-workspace-navigation';
import type {LucideIcon} from 'lucide-react';

export type StudentWorkspaceItem={id:StudentWorkspaceId;label:string;short:string;dockLabel:string;detail:string;icon:LucideIcon;primary:boolean;productOnly?:boolean};
export const studentWorkspaceItems:readonly StudentWorkspaceItem[]=[
 {id:'offerings',label:'بررسی تطبیقی دروس ارائه‌شده',short:'گروه‌های ارائه‌شده',dockLabel:'دروس',detail:'بررسی گروه‌های ارائه‌شده و شرایط انتخاب',icon:Layers3,primary:true},
 {id:'schedule',label:'برنامه‌ریز و جدول زمانی',short:'برنامه من',dockLabel:'برنامه',detail:'جدول هفتگی و امتحان‌ها',icon:CalendarDays,primary:true},
 {id:'registration',label:'انتخاب درس، استاد و صف ثبت',short:'انتخاب درس و صف ثبت',dockLabel:'صف ثبت',detail:'آماده‌سازی اولویت‌ها و صف ثبت دستی',icon:Zap,primary:true},
 {id:'recommendations',label:'پیشنهاد هوشمند انتخاب واحد',short:'پیشنهادها',dockLabel:'پیشنهادها',detail:'مرور پیشنهادهای آموزشی',icon:Sparkles,primary:false,productOnly:true},
 {id:'wishlist',label:'سبد علاقه‌مندی',short:'سبد من',dockLabel:'سبد من',detail:'درس‌های مورد نظر',icon:Bookmark,primary:false,productOnly:true},
 {id:'passed',label:'دروس پاس‌شده',short:'پاس‌شده‌ها',dockLabel:'پاس‌شده‌ها',detail:'ثبت و مرور سوابق تحصیلی',icon:BookOpen,primary:false},
 {id:'demand',label:'نیازسنجی درس‌های ترم آینده',short:'نیازسنجی',dockLabel:'نیازسنجی',detail:'فرم‌های قابل پاسخ و سوابق ثبت‌شده',icon:ClipboardList,primary:false},
 {id:'support',label:'پشتیبانی و گزارش خطا',short:'پشتیبانی',dockLabel:'پشتیبانی',detail:'راهنما و ارسال درخواست',icon:MessageCircle,primary:false},
];
export function visibleStudentWorkspaceItems(product:boolean){return studentWorkspaceItems.filter(item=>product||!item.productOnly);}
export function studentDockItems(product:boolean){
 const items=visibleStudentWorkspaceItems(product);
 return {primary:items.filter(item=>item.primary),secondary:items.filter(item=>!item.primary)};
}
