import {clockMinutes} from './plan-conflicts';

export type DepartmentBreakRule={kind:'unknown'}|{kind:'none'}|{kind:'interval';start:string;end:string};
export type DepartmentSlotRule={credits:number;minutesPerCredit:number|null;start:string;end:string|null;breakRule:DepartmentBreakRule;verified:boolean;draftEnd?:string|null};
export type DepartmentSlot={start:number;end:number;teachingSegments:readonly {start:number;end:number}[];instructionMinutes:number;occupiedMinutes:number;provisional:boolean};
export type SlotRuleIssue='invalid-rule'|'unknown-duration'|'unknown-end'|'unknown-break'|'unverified-rule';
export type SlotRuleResult={slots:DepartmentSlot[];issues:SlotRuleIssue[];provisional:boolean};
const invalid=():SlotRuleResult=>({slots:[],issues:['invalid-rule'],provisional:true});
export const departmentClock=(n:number)=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');

/** A per-credit-type rule is an explicit input, not a university policy.
 * No assumed break or closing time. A draft horizon is computational only.
 * Half-open occupied intervals include any break; teaching segments do not. */
export function generateDepartmentSlots(rule:DepartmentSlotRule):SlotRuleResult{
 if(!Number.isSafeInteger(rule.credits)||rule.credits<1||rule.credits>12||typeof rule.verified!=='boolean')return invalid();
 const start=clockMinutes(rule.start),end=rule.end===null?null:clockMinutes(rule.end),draft=rule.draftEnd==null?null:clockMinutes(rule.draftEnd);
 if(start===null||(rule.end!==null&&end===null)||(rule.draftEnd!=null&&draft===null)||(end!==null&&end<=start)||(draft!==null&&draft<=start))return invalid();
 if(rule.minutesPerCredit!==null&&(!Number.isSafeInteger(rule.minutesPerCredit)||rule.minutesPerCredit<1||rule.minutesPerCredit>720))return invalid();
 const issues:SlotRuleIssue[]=[];
 if(rule.minutesPerCredit===null)issues.push('unknown-duration');
 if(end===null)issues.push('unknown-end');
 if(rule.breakRule.kind==='unknown')issues.push('unknown-break');
 if(!rule.verified)issues.push('unverified-rule');
 const limit=end??draft;
 let pause:{start:number;end:number}|null=null;
 if(rule.breakRule.kind==='interval'){
  const a=clockMinutes(rule.breakRule.start),b=clockMinutes(rule.breakRule.end);
  if(a===null||b===null||a<start||b<=a||(end!==null&&b>end))return invalid();
  pause={start:a,end:b};
 }else if(rule.breakRule.kind!=='none'&&rule.breakRule.kind!=='unknown')return invalid();
 const provisional=issues.length>0;
 if(limit===null||rule.minutesPerCredit===null)return {slots:[],issues,provisional};
 const duration=rule.credits*rule.minutesPerCredit;
 if(duration>1440)return invalid();
 const slots:DepartmentSlot[]=[];
 let cursor=start;
 while(cursor<limit){
  if(pause&&cursor>=pause.start&&cursor<pause.end)cursor=pause.end;
  const begin=cursor;
  let left=duration;
  const teachingSegments:{start:number;end:number}[]=[];
  if(pause&&cursor<pause.start&&cursor+left>pause.start){
   teachingSegments.push({start:cursor,end:pause.start});left-=pause.start-cursor;cursor=pause.end;
  }
  if(cursor+left>limit)break;
  teachingSegments.push({start:cursor,end:cursor+left});cursor+=left;
  slots.push({start:begin,end:cursor,teachingSegments,instructionMinutes:duration,occupiedMinutes:cursor-begin,provisional});
 }
 return {slots,issues,provisional};
}
/** Only complete, independently verified rules may be used for strict allocation. */
export function confirmedDepartmentSlots(rule:DepartmentSlotRule):DepartmentSlot[]{
 const result=generateDepartmentSlots(rule);return result.provisional?[]:result.slots;
}
