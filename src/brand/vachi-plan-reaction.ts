import type {DemoPlanReaction} from '../demo/vahedchi-plan-studio';
import type {PashoMood} from './pasho-state';

/** Local, explicitly fictional guidance. Never represents official eligibility or registration. */
export const vachiPlanReactions:Record<DemoPlanReaction,{mood:PashoMood;message:string}>={
  empty:{mood:'guide',message:'از یک درس نمونه شروع کنیم؟'},
  conflict:{mood:'review',message:'در برنامه نمونه تداخل ساعت هست؛ ساعت درس‌ها رو بررسی کن.'},
  clear:{mood:'thinking',message:'در این نمونه تداخل ساعت نداریم. شرایط آموزشی جداگانه بررسی می‌شه.'},
  applied:{mood:'celebrate',message:'برنامه نمونه اعمال شد! ثبت یا مجوز دانشگاه نیست.'},
};
