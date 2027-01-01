import {reviewDepartmentDraft,type DepartmentScope,type DepartmentCourse,type DraftSection,type TeachingResource} from './department-offering-planner';
import {cloneTeachingResources} from './teaching-resource-editor';

export type DraftAction='save'|'submit'|'return'|'approve';
export type DraftStatus='draft'|'submitted'|'returned'|'approved';
export type DraftSnapshot={sections:DraftSection[];resources:TeachingResource[]};
export type DraftVersion={revision:number;status:DraftStatus;snapshot:DraftSnapshot;actorId:string;at:number;submittedBy:string|null;note:string};
export type DepartmentDraftState={scope:DepartmentScope;versions:DraftVersion[]};
export type PlannerGrant={scope:DepartmentScope;actions:readonly DraftAction[];expiresAt:number;revoked:boolean};
export type PlannerActor={id:string;grants:readonly PlannerGrant[]};
export type DraftCommand={expectedRevision:number;action:DraftAction;snapshot?:DraftSnapshot;note?:string};
export type DraftRejection='forbidden'|'stale-revision'|'invalid-transition'|'invalid-snapshot'|'invalid-note'|'version-limit';
export type DraftResult={ok:true;state:DepartmentDraftState}|{ok:false;reason:DraftRejection};

const scopeFields:readonly (keyof DepartmentScope)[]=['universityId','campusId','degreeLevelId','majorId','termId'];
export function matchesDepartmentScope(a:DepartmentScope,b:DepartmentScope):boolean{
 return scopeFields.every(k=>typeof a[k]==='string'&&a[k].trim().length>0&&a[k]===b[k]);
}
/** Actor and time must come from trusted server context, not a request payload.
 * This is a proposed authorization contract, not a live grant store. */
export function mayPerformDraftAction(actor:PlannerActor,scope:DepartmentScope,action:DraftAction,now:number):boolean{
 return Boolean(actor.id.trim())&&Number.isFinite(now)&&actor.grants.some(g=>g.revoked===false&&
  Number.isFinite(g.expiresAt)&&g.expiresAt>now&&matchesDepartmentScope(g.scope,scope)&&g.actions.includes(action));
}
export function cloneDraftSnapshot(snapshot:DraftSnapshot):DraftSnapshot{
 return {sections:snapshot.sections.map(s=>({...s,sessions:s.sessions.map(w=>({...w}))})),resources:cloneTeachingResources(snapshot.resources)};
}
export function createDepartmentDraft(scope:DepartmentScope,snapshot:DraftSnapshot):DepartmentDraftState{
 return {scope:{...scope},versions:[{revision:0,status:'draft',snapshot:cloneDraftSnapshot(snapshot),actorId:'',at:0,submittedBy:null,note:''}]};
}
export function currentDraftVersion(state:DepartmentDraftState):DraftVersion{
 return state.versions[state.versions.length-1];
}
function validShape(snapshot:DraftSnapshot):boolean{
 if(snapshot.sections.length>100||snapshot.resources.length>100)return false;
 const ids=(items:readonly {id:string}[])=>items.every(x=>typeof x.id==='string'&&x.id.trim().length>0&&x.id.length<=120)&&new Set(items.map(x=>x.id)).size===items.length;
 return ids(snapshot.sections)&&ids(snapshot.resources)&&
  snapshot.sections.every(s=>s.sessions.length<=5)&&snapshot.resources.every(r=>r.name.trim().length>0&&r.name.length<=100&&r.availability.length<=50&&r.commitments.length<=50);
}
/** Pure, bounded transition over a trusted typed snapshot. No database or live API.
 * A future repository must reload grants and compare revision inside its transaction.
 * Versions include audit metadata; failed transitions return no replacement state. */
export function applyDepartmentDraftCommand(state:DepartmentDraftState,actor:PlannerActor,command:DraftCommand,courses:readonly DepartmentCourse[],now:number):DraftResult{
 const reject=(reason:DraftRejection):DraftResult=>({ok:false,reason});
 if(!mayPerformDraftAction(actor,state.scope,command.action,now))return reject('forbidden');
 const current=currentDraftVersion(state);
 if(command.expectedRevision!==current.revision)return reject('stale-revision');
 if(state.versions.length>=50)return reject('version-limit');
 const note=(command.note??'').trim();
 if(note.length>500||(command.action==='return'&&!note))return reject('invalid-note');
 const editable=current.status==='draft'||current.status==='returned';
 let status:DraftStatus=current.status;
 let submittedBy=current.submittedBy;
 let snapshot=current.snapshot;
 switch(command.action){
  case 'save':
   if(!editable)return reject('invalid-transition');
   if(!command.snapshot||!validShape(command.snapshot))return reject('invalid-snapshot');
   snapshot=command.snapshot;status='draft';submittedBy=null;break;
  case 'submit':
   if(current.status!=='draft'||current.revision===0||command.snapshot)return reject('invalid-transition');
   if(!validShape(snapshot)||!snapshot.sections.length||snapshot.sections.some(s=>s.capacity===null)||
      !reviewDepartmentDraft(state.scope,courses,snapshot.resources,snapshot.sections).valid)return reject('invalid-snapshot');
   status='submitted';submittedBy=actor.id;break;
  case 'return':
  case 'approve':
   if(current.status!=='submitted'||command.snapshot||!submittedBy||submittedBy===actor.id)return reject('invalid-transition');
   if(command.action==='approve'&&(!validShape(snapshot)||!snapshot.sections.length||snapshot.sections.some(s=>s.capacity===null)||
      !reviewDepartmentDraft(state.scope,courses,snapshot.resources,snapshot.sections).valid))return reject('invalid-snapshot');
   status=command.action==='approve'?'approved':'returned';break;
  default:return reject('invalid-transition');
 }
 const version:DraftVersion={revision:current.revision+1,status,snapshot:cloneDraftSnapshot(snapshot),actorId:actor.id,at:now,submittedBy,note};
 return {ok:true,state:{scope:{...state.scope},versions:[...state.versions,version]}};
}
