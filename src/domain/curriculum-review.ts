import type {AcademicRule,AcademicRuleNode,Course,CurriculumCourse,RuleLogicalOperator} from '../types';
import {readDependencySources} from './course-dependency-insights';
import {scopedDependencyErrors} from './curriculum-rule-scope';

/** Display the actual logical expression, including nested groups. */
export function curriculumRuleText(expression:unknown,name:(id:string)=>string):string{
 if(!readDependencySources(expression))return 'ساختار قانون نامعتبر است';
 const render=(node:AcademicRuleNode):string=>node.type==='COURSE'?name(node.courseId!):
  '('+node.operands!.map(render).join(node.operator==='AND'?' و ':' یا ')+')';
 return render(expression as AcademicRuleNode);
}
export function createCurriculumRuleExpression(ids:readonly string[],operator:RuleLogicalOperator,allowed:ReadonlySet<string>,target:string):AcademicRuleNode|null{
 if(!ids.length||ids.length>12||new Set(ids).size!==ids.length||!allowed.has(target)||ids.some(id=>!allowed.has(id)||id===target)||(operator!=='AND'&&operator!=='OR'))return null;
 const operands:AcademicRuleNode[]=ids.map(courseId=>({type:'COURSE',courseId}));
 return operands.length===1?operands[0]:{type:'GROUP',operator,operands};
}
type Outcome='fits'|'late'|'unknown';
/** A proposed semester is not an enrollment rule. An OR with at least one
 * on-time branch is not reported as a mandatory late prerequisite. */
function semesterOutcome(node:AcademicRuleNode,semesters:ReadonlyMap<string,number|null>,target:number):Outcome{
 if(node.type==='COURSE'){
  const source=semesters.get(node.courseId!);
  return source==null?'unknown':source<target?'fits':'late';
 }
 const children=node.operands!.map(child=>semesterOutcome(child,semesters,target));
 if(node.operator==='OR')return children.includes('fits')?'fits':children.includes('unknown')?'unknown':'late';
 return children.includes('late')?'late':children.includes('unknown')?'unknown':'fits';
}
export function reviewCurriculumScope(curriculumId:string,assignments:readonly CurriculumCourse[],courses:readonly Course[],rules:readonly AcademicRule[],trackId:string|null){
 const active=assignments.filter(a=>a.curriculumId===curriculumId&&a.active!==false);
 const scoped=active.filter(a=>!a.trackId||a.trackId===trackId);
 const grouped=new Map<string,CurriculumCourse[]>();
 for(const a of scoped){const rows=grouped.get(a.courseId)??[];rows.push(a);grouped.set(a.courseId,rows);}
 const semesters=new Map<string,number|null>(),issues:{courseId:string;kind:'catalog'|'assignment'|'semester'|'late-prerequisite'|'unknown-prerequisite';ruleId?:string}[]=[];
 const loads=new Map<number,{semester:number;courses:number;units:number|null}>();
 for(const [id,rows] of grouped){
  const common=rows.filter(a=>!a.trackId),preferred=common.length?common:rows;
  const semester=preferred[0].suggestedSemester;
  const consistent=preferred.length===1&&new Set(preferred.map(r=>r.classification)).size===1;
  if(!consistent)issues.push({courseId:id,kind:'assignment'});
  const validSemester=consistent&&Number.isInteger(semester)&&semester>=1&&semester<=16;
  if(!validSemester)issues.push({courseId:id,kind:'semester'});
  semesters.set(id,validSemester?semester:null);
  const matches=courses.filter(c=>c.id===id);
  const units=matches.length===1&&matches[0].active!==false&&Number.isFinite(matches[0].units)&&matches[0].units>=0?matches[0].units:null;
  if(units===null)issues.push({courseId:id,kind:'catalog'});
  if(validSemester){const load=loads.get(semester)??{semester,courses:0,units:0};load.courses++;load.units=load.units===null||units===null?null:load.units+units;loads.set(semester,load);}
 }
 const applicable=rules.filter(r=>r.curriculumId===curriculumId&&(!r.trackId||r.trackId===trackId));
 for(const rule of applicable){
  if(rule.relationshipType!=='PREREQUISITE')continue;
  const target=semesters.get(rule.targetCourseId);
  const outcome=target==null||!readDependencySources(rule.expression)?'unknown':semesterOutcome(rule.expression,semesters,target);
  if(outcome!=='fits')issues.push({courseId:rule.targetCourseId,kind:outcome==='late'?'late-prerequisite':'unknown-prerequisite',ruleId:rule.id});
 }
 return {courseCount:grouped.size,ruleCount:applicable.length,loads:[...loads.values()].sort((a,b)=>a.semester-b.semester),issues,structuralErrors:scopedDependencyErrors(scoped,applicable,curriculumId,trackId)};
}
