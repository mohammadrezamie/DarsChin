import type {AcademicRule,AcademicRuleNode,Curriculum,CurriculumCourse} from '../types';
import {isCurriculumRecord} from './curriculum-receipt';
import {sameCurriculumScope} from './student-curriculum';
import {readDependencySources} from './course-dependency-insights';

export type ChartVersionSnapshot={curriculum:Curriculum;courses:CurriculumCourse[];prerequisites:AcademicRule[];corequisites:AcademicRule[]};
const id=(value:unknown):value is string=>typeof value==='string'&&value.length>0&&value.trim()===value;
const optionalId=(value:unknown)=>value==null||id(value);
const classification=new Set(['MAJOR_REQUIRED','MAJOR_ELECTIVE','TRACK_REQUIRED','TRACK_ELECTIVE']);
const unique=(values:string[])=>new Set(values).size===values.length;
const assignmentKey=(a:CurriculumCourse)=>JSON.stringify([a.courseId,a.trackId??null]);
const assignmentValue=(a:CurriculumCourse)=>JSON.stringify([a.classification,a.suggestedSemester,a.categoryOverride??null]);
/** Accept only the requested version and exact scope. Never silently omit
 * malformed entries or collapse duplicate active course/track assignments. */
export function readChartVersionSnapshot(value:unknown,expected:Curriculum):ChartVersionSnapshot|null{
 if(!value||typeof value!=='object')return null;
 const s=value as ChartVersionSnapshot;
 if(!isCurriculumRecord(s.curriculum)||s.curriculum.id!==expected.id||s.curriculum.version!==expected.version||s.curriculum.status!==expected.status||!sameCurriculumScope(s.curriculum,expected))return null;
 if(!Array.isArray(s.courses)||!Array.isArray(s.prerequisites)||!Array.isArray(s.corequisites))return null;
 if(!s.courses.every(a=>a&&id(a.id)&&a.curriculumId===expected.id&&id(a.courseId)&&optionalId(a.trackId)&&typeof a.active==='boolean'&&classification.has(a.classification)&&Number.isSafeInteger(a.suggestedSemester)&&a.suggestedSemester>=1&&a.suggestedSemester<=16&&(a.categoryOverride==null||typeof a.categoryOverride==='string')))return null;
 if(!unique(s.courses.map(a=>a.id))||!unique(s.courses.filter(a=>a.active).map(assignmentKey)))return null;
 const rules=[...s.prerequisites,...s.corequisites];
 if(!unique(rules.map(r=>r?.id))||!s.prerequisites.every(r=>r?.relationshipType==='PREREQUISITE')||!s.corequisites.every(r=>r?.relationshipType==='COREQUISITE'))return null;
 if(!rules.every(r=>r&&id(r.id)&&r.curriculumId===expected.id&&id(r.targetCourseId)&&optionalId(r.trackId)&&optionalId(r.majorId)&&optionalId(r.entryYearId)&&(r.notes==null||typeof r.notes==='string')&&readDependencySources(r.expression)))return null;
 return s;
}
/** Reordering operands does not alter a logical condition; preserve grouping,
 * duplicate clauses, and AND vs OR. This is structural, not SAT equivalence. */
function expressionKey(node:AcademicRuleNode):string{
 return node.type==='COURSE'?JSON.stringify(['COURSE',node.courseId]):JSON.stringify(['GROUP',node.operator,node.operands!.map(expressionKey).sort()]);
}
const ruleKey=(r:AcademicRule)=>JSON.stringify([r.targetCourseId,r.relationshipType,r.trackId??null,r.majorId??null,r.entryYearId??null,expressionKey(r.expression),r.notes??'']);
function multisetDifference<T>(left:T[],right:T[],key:(item:T)=>string):T[]{
 const remaining=new Map<string,number>();
 for(const item of right){const k=key(item);remaining.set(k,(remaining.get(k)??0)+1);}
 return left.filter(item=>{const k=key(item),n=remaining.get(k)??0;if(!n)return true;remaining.set(k,n-1);return false;});
}
export function compareChartVersions(before:ChartVersionSnapshot,after:ChartVersionSnapshot){
 if(before.curriculum.id===after.curriculum.id||!sameCurriculumScope(before.curriculum,after.curriculum)||!readChartVersionSnapshot(before,before.curriculum)||!readChartVersionSnapshot(after,after.curriculum))return null;
 const old=before.courses.filter(a=>a.active),next=after.courses.filter(a=>a.active);
 const oldByKey=new Map(old.map(a=>[assignmentKey(a),a])),nextByKey=new Map(next.map(a=>[assignmentKey(a),a]));
 const added=next.filter(a=>!oldByKey.has(assignmentKey(a)));
 const removed=old.filter(a=>!nextByKey.has(assignmentKey(a)));
 const changed=next.flatMap(a=>{const previous=oldByKey.get(assignmentKey(a));return previous&&assignmentValue(previous)!==assignmentValue(a)?[{before:previous,after:a}]:[];});
 const beforeRules=[...before.prerequisites,...before.corequisites],afterRules=[...after.prerequisites,...after.corequisites];
 return {added,removed,changed,rulesAdded:multisetDifference(afterRules,beforeRules,ruleKey),rulesRemoved:multisetDifference(beforeRules,afterRules,ruleKey),beforeCount:old.length,afterCount:next.length};
}
