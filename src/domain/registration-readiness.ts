import type {RegistrationStep} from './registration-queue';
import type {CourseEligibilityResult} from '../types';
import {registrationMarkIdentityKnown} from './registration-progress';
import {canPrioritizeOffering} from './student-flow-stage';
export const registrationStepCopyable=(step:RegistrationStep)=>registrationMarkIdentityKnown(step)&&step.ready;
/** A local checklist projection, never confirmation from Me'yar. */
export function registrationReadiness(steps:readonly RegistrationStep[],chosenIds:readonly string[]|undefined,marked:ReadonlySet<string>,verified:boolean){
 const queued=new Set(steps.map(step=>step.courseId));
 const chosen=[...new Set(chosenIds??[...queued])];
 const chosenSet=new Set(chosen),visible=steps.filter(step=>chosenSet.has(step.courseId));
 const usableMarks=new Set(visible.filter(step=>registrationMarkIdentityKnown(step)&&marked.has(step.courseId)).map(step=>step.courseId));
 const canCopy=registrationStepCopyable;
 const actionable=verified?visible.filter(step=>canCopy(step)&&!usableMarks.has(step.courseId)&&step.dependencyCourseIds.every(id=>usableMarks.has(id))):[];
 return {chosen:chosen.length,queued:new Set(visible.map(step=>step.courseId)).size,missing:chosen.filter(id=>!queued.has(id)),
  manualMarks:usableMarks.size,actionable:verified?actionable.length:null,
  needsReview:verified?visible.filter(step=>!canCopy(step)).length:null,
  waitingForDependency:verified?visible.filter(step=>canCopy(step)&&!usableMarks.has(step.courseId)&&step.dependencyCourseIds.some(id=>!usableMarks.has(id))).length:null,
  next:actionable[0]};
}

export type RegistrationRowState='marked'|'ready'|'waiting'|'review'|'checking';
/** A single read-only status model for the visible checklist and its filters.
 * Manual marks remain manual, not proof of official enrollment. */
export function registrationRowState(step:RegistrationStep,marked:ReadonlySet<string>,verified:boolean):RegistrationRowState{
 if(step.ambiguousPrimary)return 'review';
 if(registrationMarkIdentityKnown(step)&&marked.has(step.courseId))return 'marked';
 if(!verified)return 'checking';
 if(!registrationStepCopyable(step))return 'review';
 if(step.dependencyCourseIds.some(id=>!marked.has(id)))return 'waiting';
 return 'ready';
}

/** Keep the exact saved fallback order, including gaps. A duplicate or
 * wrong-course row must never masquerade as an available replacement. */
export function registrationAlternativeSlots(courseId:string,primaryId:string,stored:readonly string[],evaluations:readonly CourseEligibilityResult[]){
 const matches=new Map<string,CourseEligibilityResult[]>();
 for(const row of evaluations){
  const list=matches.get(row.offeringId)??[];
  list.push(row);matches.set(row.offeringId,list);
 }
 return [...new Set(stored)].filter(id=>id!==primaryId).map((id,index)=>{
  const candidates=matches.get(id)??[];
  const row=candidates.length===1&&candidates[0].courseId===courseId?candidates[0]:null;
  return {id,rank:index+2,row,eligible:row!==null&&canPrioritizeOffering(row)};
 });
}
