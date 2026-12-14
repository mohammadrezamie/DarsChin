import type {RegistrationStep} from './registration-queue';
/** A local checklist projection, never confirmation from Me'yar. */
export function registrationReadiness(steps:readonly RegistrationStep[],chosenIds:readonly string[]|undefined,marked:ReadonlySet<string>,verified:boolean){
 const queued=new Set(steps.map(step=>step.courseId));
 const chosen=[...new Set(chosenIds??[...queued])];
 const chosenSet=new Set(chosen),visible=steps.filter(step=>chosenSet.has(step.courseId));
 const usableMarks=new Set(visible.filter(step=>!step.ambiguousPrimary&&marked.has(step.courseId)).map(step=>step.courseId));
 const canCopy=(step:RegistrationStep)=>!step.ambiguousPrimary&&step.ready&&Boolean(step.copyCode);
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
 if(marked.has(step.courseId))return 'marked';
 if(!verified)return 'checking';
 if(!step.ready||!step.copyCode||!step.groupCode)return 'review';
 if(step.dependencyCourseIds.some(id=>!marked.has(id)))return 'waiting';
 return 'ready';
}
