import type {CourseRecommendation,CourseEligibilityResult} from '../types';
import {canPrioritizeOffering} from './student-flow-stage';
import {catalogSearchKey} from '../utils/catalog-search';

export type RecommendationCourseGroup={evaluation:CourseEligibilityResult;selected:boolean;eligible:boolean;ambiguous:boolean};
export type RecommendationCourseView={recommendation:CourseRecommendation;groups:RecommendationCourseGroup[];selected:boolean;selectedCount:number;hasUnresolvedSelection:boolean};

/** Presentation only: one course per engine rank, every distinct current group.
 * Never equate the representative engine offering with the saved primary.
 * Duplicate group IDs fail closed even when duplicated across courses. */
export function recommendationCourseViews(recommendations:readonly CourseRecommendation[],evaluations:readonly CourseEligibilityResult[],selectedIds:readonly string[]):RecommendationCourseView[]{
 const frequency=new Map<string,number>(),byCourse=new Map<string,CourseEligibilityResult[]>();
 const selected=new Set(selectedIds);
 for(const e of evaluations){frequency.set(e.offeringId,(frequency.get(e.offeringId)??0)+1);const list=byCourse.get(e.courseId)??[];list.push(e);byCourse.set(e.courseId,list);}
 const seen=new Set<string>(),result:RecommendationCourseView[]=[];
 const unresolved=[...selected].some(id=>frequency.get(id)!==1);
 for(const recommendation of recommendations){
  if(seen.has(recommendation.courseId))continue;seen.add(recommendation.courseId);
  const local=new Set<string>();
  const groups=(byCourse.get(recommendation.courseId)??[]).filter(e=>{if(local.has(e.offeringId))return false;local.add(e.offeringId);return true;}).map(e=>({evaluation:e,selected:selected.has(e.offeringId),ambiguous:frequency.get(e.offeringId)!==1,eligible:frequency.get(e.offeringId)===1&&canPrioritizeOffering(e)}));
  const selectedCount=groups.filter(g=>g.selected).length;
  result.push({recommendation,groups,selected:selectedCount>0,selectedCount,hasUnresolvedSelection:unresolved});
 }
 return result;
}
export function filterRecommendationCourses(rows:readonly RecommendationCourseView[],search:string,priority:'all'|CourseRecommendation['priority'],selection:'all'|'selected'|'unselected'){
 const query=catalogSearchKey(search);
 return rows.filter(r=>(priority==='all'||r.recommendation.priority===priority)&&(selection==='all'||(selection==='selected'?r.selected:!r.selected))&&(!query||[r.recommendation.courseName,r.recommendation.courseCode].some(value=>catalogSearchKey(value).includes(query))));
}
export function recommendationGroupAction(row:RecommendationCourseView,group:RecommendationCourseGroup,locked:boolean):'add'|'remove'|'manage'|'blocked'{
 if(locked||group.ambiguous||row.hasUnresolvedSelection)return 'blocked';
 if(row.selectedCount>1)return 'manage';
 if(group.selected)return 'remove';
 if(!group.eligible)return 'blocked';
 return row.selected?'manage':'add';
}
