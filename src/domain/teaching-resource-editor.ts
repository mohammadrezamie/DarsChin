import type {DraftSection,TeachingResource} from './department-offering-planner';

/** Editing helpers for a detached draft. Never change assigned groups implicitly. */
export function cloneTeachingResources(resources:readonly TeachingResource[]):TeachingResource[]{
 return resources.map(r=>({...r,eligibleCourseIds:[...r.eligibleCourseIds],availability:r.availability.map(w=>({...w})),commitments:r.commitments.map(w=>({...w}))}));
}
export function updateTeachingResource(resources:readonly TeachingResource[],id:string,patch:Partial<Omit<TeachingResource,'id'>>):TeachingResource[]{
 return resources.map(r=>r.id===id?{...r,...patch,id:r.id}:r);
}
export function removeTeachingResource(resources:TeachingResource[],sections:readonly DraftSection[],id:string):TeachingResource[]{
 return sections.some(s=>s.instructorId===id)?resources:resources.filter(r=>r.id!==id);
}
export function newTeachingResource(id:string):TeachingResource{
 return {id,name:'عضو نمونه جدید',role:'assistant',mayLead:false,eligibleCourseIds:[],maxWeeklyMinutes:null,availability:[],commitments:[]};
}
export function changeTeachingRole(resource:TeachingResource,role:TeachingResource['role']):Partial<TeachingResource>{
 // Role change is never itself proof of lead-teaching authorization.
 return role===resource.role?{}:{role,mayLead:false};
}

/** Changing affiliation never confers teaching authority. */
export function changeTeachingAffiliation(resource:TeachingResource,affiliation:'home'|'external'):Partial<TeachingResource>{
 return affiliation===(resource.affiliation??'home')?{}:{affiliation,externalDepartment:'',mayLead:false};
}
