import type { DatabaseSchema } from './database';
import { readDependencySources } from '../../src/domain/course-dependency-insights.ts';

// Every persisted top-level field is classified. A new field must be
// considered before this inventory can compile against a changed schema.
export const SNAPSHOT_INVENTORY = {
  syncJobs:'private-array',syncSnapshots:'private-array',users:'private-array',
  universities:'catalog-array',provinces:'catalog-array',campuses:'catalog-array',
  degreeLevels:'catalog-array',majors:'catalog-array',tracks:'catalog-array',
  entryYears:'catalog-array',academicTerms:'catalog-array',curricula:'catalog-array',
  courses:'catalog-array',curriculumCourses:'catalog-array',academicRules:'catalog-array',
  courseOfferings:'catalog-array',studentProfiles:'private-array',studentPassedCourses:'private-array',
  studentPlans:'optional-array',studentPlanReceipts:'optional-array',demandSurveys:'private-array',
  demandMultiCohortDrafts:'optional-array',demandResponses:'private-array',importBatches:'private-array',
  importRecords:'private-array',academicSettings:'object',supportTickets:'private-array',
  supportMessages:'private-array',bugReports:'private-array',auditLogs:'private-array',errorLogs:'private-array',
  otpChallenges:'private-array',captchaChallenges:'private-array',smsSettings:'optional-object',smsHistory:'optional-array',refreshSessions:'optional-array',smsCampaigns:'optional-array',
} as const satisfies Record<keyof DatabaseSchema,string>;

type Row=Record<string,unknown>;
type Collection=keyof typeof SNAPSHOT_INVENTORY;
const isRecord=(v:unknown):v is Row=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const id=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0;
const list=(v:unknown):unknown[]=>Array.isArray(v)?v:[];
const entries=(v:unknown):Row[]=>list(v).filter(isRecord);
const key=(parts:unknown[])=>JSON.stringify(parts);

// Keys may contain private references. Keep them internal and never log or
// serialize them. The public preflight report exposes fixed codes/counts only.
type Findings=Map<string,{code:string;count:number}>;
function add(out:Findings,code:string,identity:unknown[]){
  const k=key([code,...identity]);const previous=out.get(k);
  out.set(k,{code,count:(previous?.count??0)+1});
}
function mapRows(snapshot:Row,name:Collection,field='id'):Map<string,Row>{
  const result=new Map<string,Row>();
  for(const row of entries(snapshot[name]))if(id(row[field]))result.set(row[field] as string,row);
  return result;
}

/** Additional references not covered by the original restore guard.
 * Compare findings across snapshots, so legacy defects can be repaired and
 * unrelated valid changes are not blocked by unchanged historical defects.
 */
function academicFindings(snapshot:Row):Findings{
  const out:Findings=new Map();
  const maps=new Map<Collection,Map<string,Row>>();
  const lookup=(name:Collection)=>{let m=maps.get(name);if(!m){m=mapRows(snapshot,name,name==='studentProfiles'?'userId':'id');maps.set(name,m);}return m;};
  const link=(code:string,owner:unknown[],target:Collection,value:unknown,optional=false)=>{
    if(optional&&(value===undefined||value===null||value===''))return;
    if(!id(value)||!lookup(target).has(value))add(out,code,[...owner,value??null]);
  };
  const offerings=lookup('courseOfferings');
  const courseIds=lookup('courses');
  for(const plan of entries(snapshot.studentPlans)){
    const owner=[plan.id,plan.userId,plan.termId];
    link('PLAN_ACCOUNT',owner,'users',plan.userId);
    link('PLAN_TERM',owner,'academicTerms',plan.termId);
    const priorities=Array.isArray(plan.coursePriorities)?plan.coursePriorities:
      isRecord(plan.coursePriorities)?Object.keys(plan.coursePriorities):[];
    for(const course of [...list(plan.wishlistCourseIds),...priorities])link('PLAN_COURSE',owner,'courses',course);
    const checkOffering=(offeringId:unknown,courseId?:string)=>{
      const row=id(offeringId)?offerings.get(offeringId):undefined;
      if(!row){add(out,'PLAN_OFFERING',[...owner,courseId??null,offeringId]);return;}
      if(row.termId!==plan.termId)add(out,'PLAN_OFFERING_TERM',[...owner,offeringId,row.termId]);
      if(courseId!==undefined&&row.courseId!==courseId)add(out,'PLAN_FALLBACK_COURSE',[...owner,courseId,offeringId,row.courseId]);
    };
    for(const selected of list(plan.selectedOfferingIds))checkOffering(selected);
    if(isRecord(plan.offeringPriorities))for(const [course,groups] of Object.entries(plan.offeringPriorities)){
      link('PLAN_FALLBACK_KEY',owner,'courses',course);
      if(!Array.isArray(groups))add(out,'PLAN_FALLBACK_SHAPE',[...owner,course]);
      for(const group of list(groups))checkOffering(group,course);
    }
  }
  for(const row of entries(snapshot.studentPassedCourses)){
    const owner=[row.id,row.userId];
    link('HISTORY_ACCOUNT',owner,'users',row.userId);
    link('HISTORY_COURSE',owner,'courses',row.courseId);
    link('HISTORY_TERM',owner,'academicTerms',row.termId,true);
  }
  for(const row of entries(snapshot.studentProfiles)){
    const owner=[row.userId];
    link('PROFILE_ACCOUNT',owner,'users',row.userId);
    link('PROFILE_PROVINCE',owner,'provinces',row.provinceId,true);
    link('PROFILE_CHART',owner,'curricula',row.curriculumId,true);
    const campus=id(row.campusId)?lookup('campuses').get(row.campusId):undefined;
    const major=id(row.majorId)?lookup('majors').get(row.majorId):undefined;
    if(campus&&campus.universityId!==row.universityId)add(out,'PROFILE_CAMPUS_SCOPE',[...owner,row.campusId,row.universityId,campus.universityId]);
    if(major&&major.degreeLevelId!==row.degreeLevelId)add(out,'PROFILE_MAJOR_SCOPE',[...owner,row.majorId,row.degreeLevelId,major.degreeLevelId]);
  }
  for(const survey of entries(snapshot.demandSurveys)){
    const owner=[survey.id];
    link('SURVEY_UNIVERSITY',owner,'universities',survey.universityId,true);
    link('SURVEY_CAMPUS',owner,'campuses',survey.campusId,true);
    link('SURVEY_LEVEL',owner,'degreeLevels',survey.degreeLevelId,true);
    for(const year of list(survey.entryYearIds))link('SURVEY_ENTRY',owner,'entryYears',year);
    for(const course of list(survey.courseIds))link('SURVEY_COURSE',owner,'courses',course);
    const campus=id(survey.campusId)?lookup('campuses').get(survey.campusId):undefined;
    const major=id(survey.majorId)?lookup('majors').get(survey.majorId):undefined;
    if(campus&&survey.universityId!=null&&campus.universityId!==survey.universityId)add(out,'SURVEY_CAMPUS_SCOPE',[...owner,survey.campusId,campus.universityId]);
    if(major&&survey.degreeLevelId!=null&&major.degreeLevelId!==survey.degreeLevelId)add(out,'SURVEY_MAJOR_SCOPE',[...owner,survey.majorId,major.degreeLevelId]);
  }
  for(const response of entries(snapshot.demandResponses)){
    const owner=[response.id,response.userId,response.surveyId];
    link('RESPONSE_ACCOUNT',owner,'users',response.userId);
    link('RESPONSE_SURVEY',owner,'demandSurveys',response.surveyId,true);
    for(const course of list(response.courseIds))link('RESPONSE_COURSE',owner,'courses',course);
    if(isRecord(response.snapshot)){
      const s=response.snapshot;
      link('RESPONSE_CHART',owner,'curricula',s.curriculumId,true);
      link('RESPONSE_CAMPUS',owner,'campuses',s.campusId,true);
      link('RESPONSE_MAJOR',owner,'majors',s.majorId,true);
      link('RESPONSE_ENTRY',owner,'entryYears',s.entryYearId,true);
      link('RESPONSE_TRACK',owner,'tracks',s.selectedTrackId,true);
    }
  }
  for(const rule of entries(snapshot.academicRules)){
    const owner=[rule.id,rule.curriculumId,rule.targetCourseId];
    const sources=readDependencySources(rule.expression);
    if(!sources)add(out,'RULE_EXPRESSION',owner);
    else for(const source of sources)link('RULE_SOURCE',owner,'courses',source.id);
    link('RULE_MAJOR',owner,'majors',rule.majorId,true);
    link('RULE_ENTRY',owner,'entryYears',rule.entryYearId,true);
  }
  for(const row of entries(snapshot.campuses))link('CAMPUS_PROVINCE',[row.id],'provinces',row.provinceId,true);
  for(const course of courseIds.values())for(const code of entries(course.courseCodes)){
    link('COURSE_CODE_MAJOR',[course.id,code.code],'majors',code.majorId,true);
    link('COURSE_CODE_TRACK',[course.id,code.code],'tracks',code.trackId,true);
  }
  return out;
}

function totals(findings:Findings):Record<string,number>{
  const counts:Record<string,number>={};
  for(const {code,count} of findings.values())counts[code]=(counts[code]??0)+count;
  return Object.fromEntries(Object.entries(counts).sort(([a],[b])=>a.localeCompare(b)));
}

/** Preserve meaning, not merely the existence of a reused group identifier. */
function referencedOfferingIds(snapshot:Row):Set<string>{
  const result=new Set<string>();
  for(const plan of entries(snapshot.studentPlans)){
    for(const v of list(plan.selectedOfferingIds))if(id(v))result.add(v);
    if(isRecord(plan.offeringPriorities))for(const groups of Object.values(plan.offeringPriorities))
      for(const v of list(groups))if(id(v))result.add(v);
  }
  return result;
}
export function catalogReferenceRegressions(current:unknown,candidate:unknown):Record<string,number>{
  if(!isRecord(current)||!isRecord(candidate))return {INVALID_SNAPSHOT:1};
  const before=academicFindings(current),after=academicFindings(candidate);
  const added:Findings=new Map();
  for(const [k,v] of after){const count=v.count-(before.get(k)?.count??0);if(count>0)added.set(k,{code:v.code,count});}
  const old=mapRows(current,'courseOfferings'),next=mapRows(candidate,'courseOfferings');
  for(const offeringId of referencedOfferingIds(current)){
    const a=old.get(offeringId),b=next.get(offeringId);
    if(a&&(!b||a.courseId!==b.courseId||a.termId!==b.termId||a.campusId!==b.campusId))
      add(added,'REFERENCED_OFFERING_IDENTITY',[offeringId]);
  }
  return totals(added);
}

/** Read-only, conservative preflight. Unknown fields require classification;
 * shape and relationship checks are not a complete migration certificate.
 */
export function inspectMigrationSnapshot(input:unknown){
  const issues:Findings=new Map();
  const collectionCounts:Record<string,number>={};
  const snapshot=isRecord(input)?input:{};
  if(!isRecord(input))add(issues,'INVALID_SNAPSHOT',[]);
  for(const [name,kind] of Object.entries(SNAPSHOT_INVENTORY)){
    const v=snapshot[name],optional=kind.startsWith('optional');
    if(v===undefined&&optional){collectionCounts[name]=0;continue;}
    if(kind.endsWith('array')){
      if(!Array.isArray(v)){add(issues,'COLLECTION_SHAPE',[name]);continue;}
      collectionCounts[name]=v.length;
      const seen=new Set<string>();
      for(let i=0;i<v.length;i++){
        const row=v[i];
        if(!isRecord(row)){add(issues,'ROW_SHAPE',[name,i]);continue;}
        // Receipt identity is compound; opaque legacy sync/SMS/draft rows
        // are inventoried but not assigned a fabricated identifier contract.
        if(['syncJobs','syncSnapshots','smsHistory','demandMultiCohortDrafts'].includes(name))continue;
        const identity=name==='refreshSessions'?row.digest:name==='studentProfiles'?row.userId:name==='studentPlanReceipts'?
          (id(row.userId)&&id(row.termId)&&id(row.operationId)?key([row.userId,row.termId,row.operationId]):null):row.id;
        if(!id(identity)){add(issues,'ROW_IDENTITY',[name,i]);continue;}
        if(name==='refreshSessions'&&(!/^[a-f0-9]{64}$/.test(identity)||!id(row.userId)||typeof row.expiresAt!=='number'||!Number.isSafeInteger(row.expiresAt)||typeof row.sessionVersion!=='number'||!Number.isSafeInteger(row.sessionVersion)))add(issues,'REFRESH_SESSION_SHAPE',[i]);
        if(seen.has(identity))add(issues,'DUPLICATE_IDENTITY',[name,identity]);else seen.add(identity);
      }
    }else if(!isRecord(v))add(issues,'OBJECT_SHAPE',[name]);
    else collectionCounts[name]=1;
  }
  for(const name of Object.keys(snapshot))if(!Object.hasOwn(SNAPSHOT_INVENTORY,name))add(issues,'UNCLASSIFIED_FIELD',[name]);
  // Strict baseline links for the offline review, independently of the
  // differential restore guard. No guessing at historical missing fields.
  const indexes=new Map<Collection,Map<string,Row>>();
  const get=(name:Collection)=>{let v=indexes.get(name);if(!v){v=mapRows(snapshot,name);indexes.set(name,v);}return v;};
  const reference=(row:Row,source:Collection,field:string,target:Collection,optional=false)=>{
    const value=row[field];
    if(optional&&(value===undefined||value===null||value===''))return;
    if(!id(value)||!get(target).has(value))add(issues,'BASE_REFERENCE',[source,row.id??row.userId,field,value??null]);
  };
  const links:Partial<Record<Collection,readonly [string,Collection,boolean?][]>>={
    campuses:[['universityId','universities']],
    majors:[['degreeLevelId','degreeLevels']],
    tracks:[['majorId','majors']],
    curricula:[['universityId','universities'],['campusId','campuses'],['degreeLevelId','degreeLevels'],['majorId','majors'],['entryYearId','entryYears']],
    curriculumCourses:[['curriculumId','curricula'],['courseId','courses'],['trackId','tracks',true]],
    academicRules:[['curriculumId','curricula'],['targetCourseId','courses'],['trackId','tracks',true]],
    courseOfferings:[['courseId','courses'],['termId','academicTerms'],['campusId','campuses']],
    studentProfiles:[['universityId','universities'],['campusId','campuses'],['degreeLevelId','degreeLevels'],['majorId','majors'],['entryYearId','entryYears'],['currentTermId','academicTerms',true],['selectedTrackId','tracks',true]],
    demandSurveys:[['targetTermId','academicTerms'],['majorId','majors'],['curriculumId','curricula',true]],
    importBatches:[['userId','users'],['termId','academicTerms']],
    importRecords:[['batchId','importBatches'],['matchedCourseId','courses',true]],
    supportTickets:[['userId','users']],
    supportMessages:[['ticketId','supportTickets'],['senderId','users']],
  };
  for(const [name,fields] of Object.entries(links)){
    for(const row of entries(snapshot[name]))for(const [field,target,optional] of fields)
      reference(row,name as Collection,field,target,optional);
  }
  for(const chart of entries(snapshot.curricula)){
    const campus=id(chart.campusId)?get('campuses').get(chart.campusId):undefined;
    const major=id(chart.majorId)?get('majors').get(chart.majorId):undefined;
    if(campus&&campus.universityId!==chart.universityId)add(issues,'CHART_SCOPE',[chart.id,'university']);
    if(major&&major.degreeLevelId!==chart.degreeLevelId)add(issues,'CHART_SCOPE',[chart.id,'level']);
  }
  const planScopes=new Set<string>();
  for(const plan of entries(snapshot.studentPlans)){
    const validIds=(v:unknown)=>Array.isArray(v)&&v.every(id);
    const cp=plan.coursePriorities,op=plan.offeringPriorities;
    if(!id(plan.userId)||!id(plan.termId)||!validIds(plan.selectedOfferingIds)||
      typeof plan.updatedAt!=='string'||!Number.isFinite(Date.parse(plan.updatedAt))||
      (plan.wishlistCourseIds!==undefined&&!validIds(plan.wishlistCourseIds))||
      (cp!==undefined&&!validIds(cp)&&!(isRecord(cp)&&Object.values(cp).every(v=>typeof v==='number'&&Number.isFinite(v))))||
      (op!==undefined&&!(isRecord(op)&&Object.values(op).every(validIds)))||
      (plan.journeyStep!==undefined&&!(typeof plan.journeyStep==='number'&&Number.isInteger(plan.journeyStep)&&plan.journeyStep>=0&&plan.journeyStep<=6)))
      add(issues,'PLAN_SHAPE',[plan.id]);
    const scope=key([plan.userId,plan.termId]);
    if(planScopes.has(scope))add(issues,'DUPLICATE_PLAN_SCOPE',[scope]);else planScopes.add(scope);
  }
  for(const receipt of entries(snapshot.studentPlanReceipts)){
    if(!planScopes.has(key([receipt.userId,receipt.termId])))add(issues,'RECEIPT_SCOPE',[receipt.userId,receipt.termId,receipt.operationId]);
    if(![receipt.requestHash,receipt.planVersion].every(v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v))||
      typeof receipt.operationId!=='string'||!/^[a-f0-9]{32}$/.test(receipt.operationId))add(issues,'RECEIPT_SHAPE',[receipt.operationId]);
  }
  for(const [k,v] of academicFindings(snapshot))issues.set(k,v);
  const issueCounts=totals(issues);
  return {formatVersion:1,readyForFurtherReview:Object.keys(issueCounts).length===0,collectionCounts,issueCounts};
}
