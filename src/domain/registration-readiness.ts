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
