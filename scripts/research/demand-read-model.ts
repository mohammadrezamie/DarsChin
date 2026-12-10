/** Isolated research-only aggregate demand reader. The actor is supplied
 * by an already verified server session, never directly by a client.
 * Root-owner access and private exports are deliberately unsupported.
 */
import type {Course,DemandSurvey} from '../../src/types';
import {buildDemandReport,type DemandReportSource} from '../../src/domain/demand-report.ts';
import {exportDemandSummaryCsv,exportDemandQuestionSummaryCsv} from '../../src/domain/course-demand.ts';
import {aggregateDemand,validAggregateSelection,DEMAND_AGGREGATE_MAX} from '../../src/domain/demand-aggregate.ts';
import {runPostgresTransaction,type PostgresTransactionPool} from '../../server/db/postgres-transaction.ts';

export type DemandReadActor=Readonly<{userId:string;sessionVersion:number}>;
type DemandReadSource=DemandReportSource & {surveys:DemandSurvey[];courses:Course[]};
type Failure={status:'denied'|'unavailable'};
const SQL=`
WITH actor AS (
 SELECT payload FROM darschin_domain_research.account
 WHERE id=$1
   AND COALESCE(NULLIF(payload->'sessionVersion','null'::jsonb),'0'::jsonb)=to_jsonb($2::bigint)
   AND (NOT(payload ? 'deactivatedAt') OR payload->'deactivatedAt' IN ('null'::jsonb,'""'::jsonb))
   AND jsonb_typeof(payload->'roles')='array'
   AND payload->'roles' ? 'admin' AND NOT(payload->'roles' ? 'super-admin')
   AND jsonb_typeof(payload->'permissions')='array'
   AND payload->'permissions' ? 'demand.manage'
), requested AS (
 SELECT id,position FROM unnest($3::text[]) WITH ORDINALITY AS req(id,position)
), allowed AS (
 SELECT s.*,req.position FROM darschin_domain_research.demand_survey s JOIN requested req ON req.id=s.id
 WHERE EXISTS(SELECT 1 FROM actor a,
   LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(a.payload->'demandScopes')='array'
     THEN a.payload->'demandScopes' ELSE '[]'::jsonb END) AS scope
   WHERE scope->>'campusId'=s.campus_id
     AND scope->>'degreeLevelId'=s.degree_level_id AND scope->>'majorId'=s.major_id)
), selected AS (
 SELECT * FROM allowed WHERE (SELECT count(*) FROM allowed)=cardinality($3::text[])
), responses AS (
 SELECT r.ordinal,jsonb_build_object('id',r.id,'surveyId',r.survey_id,'userId',r.user_id,
   'courseIds',r.payload->'courseIds','anticipatedGraduation',r.payload->'anticipatedGraduation',
   'updatedAt',r.payload->'updatedAt','answers',CASE WHEN $4::boolean THEN r.payload->'answers' ELSE NULL END,
   'snapshot',jsonb_build_object('campusId',r.payload#>'{snapshot,campusId}',
     'majorId',r.payload#>'{snapshot,majorId}','entryYearId',r.payload#>'{snapshot,entryYearId}',
     'isTrackSelected',r.payload#>'{snapshot,isTrackSelected}','selectedTrackId',r.payload#>'{snapshot,selectedTrackId}')
     || CASE WHEN (r.payload->'snapshot') ? 'curriculumId'
        THEN jsonb_build_object('curriculumId',r.payload#>'{snapshot,curriculumId}') ELSE '{}'::jsonb END
 ) AS payload FROM darschin_domain_research.demand_response r JOIN selected s ON s.id=r.survey_id
), charts AS (
 SELECT c.* FROM darschin_domain_research.curriculum c WHERE c.id IN (SELECT curriculum_id FROM selected)
), assignments AS (
 SELECT cc.* FROM darschin_domain_research.curriculum_course cc WHERE cc.curriculum_id IN (SELECT id FROM charts)
), rules AS (
 SELECT r.* FROM darschin_domain_research.academic_rule r WHERE r.curriculum_id IN (SELECT id FROM charts)
), tracks AS (
 SELECT t.* FROM darschin_domain_research.track t WHERE t.major_id IN (SELECT major_id FROM selected)
), courses AS (
 SELECT c.* FROM darschin_domain_research.course c WHERE c.id IN
 (SELECT sc.course_id FROM darschin_domain_research.survey_course sc JOIN selected s ON s.id=sc.survey_id)
)
SELECT (SELECT count(*) FROM selected)=cardinality($3::text[]) AS allowed,
 COALESCE((SELECT jsonb_agg(payload ORDER BY position) FROM selected),'[]'::jsonb) AS surveys,
 COALESCE((SELECT jsonb_agg(payload ORDER BY ordinal) FROM responses),'[]'::jsonb) AS "demandResponses",
 COALESCE((SELECT jsonb_agg(payload ORDER BY ordinal) FROM charts),'[]'::jsonb) AS curricula,
 COALESCE((SELECT jsonb_agg(payload ORDER BY ordinal) FROM assignments),'[]'::jsonb) AS "curriculumCourses",
 COALESCE((SELECT jsonb_agg(payload ORDER BY ordinal) FROM rules),'[]'::jsonb) AS "academicRules",
 COALESCE((SELECT jsonb_agg(payload ORDER BY ordinal) FROM tracks),'[]'::jsonb) AS tracks,
 COALESCE((SELECT jsonb_agg(payload ORDER BY ordinal) FROM courses),'[]'::jsonb) AS courses
`;
const validId=(id:unknown):id is string=>typeof id==='string'&&id.trim()===id&&id.length>0&&id.length<=120;
async function readAuthorized<T>(pool:PostgresTransactionPool,input:DemandReadActor,ids:readonly string[],includeAnswers:boolean,consume:(source:DemandReadSource)=>T):Promise<T|Failure>{
 const actor={...input},requested=[...ids];
 if(!validId(actor.userId)||!Number.isSafeInteger(actor.sessionVersion)||actor.sessionVersion<0||
    !requested.length||requested.length>DEMAND_AGGREGATE_MAX||requested.some(id=>!validId(id))||
    new Set(requested).size!==requested.length)return {status:'denied'};
 const result=await runPostgresTransaction<T|Failure>(pool,async tx=>{
   const row=(await tx.query(SQL,[actor.userId,actor.sessionVersion,requested,includeAnswers])).rows[0];
   if(!row||row.allowed!==true)return {status:'denied'};
   for(const name of ['surveys','demandResponses','curricula','curriculumCourses','academicRules','tracks','courses'])
     if(!Array.isArray(row[name]))throw Error('Invalid demand report source');
   return consume(row as unknown as DemandReadSource);
 });
 return result.status==='committed'?result.value:{status:'unavailable'};
}
export async function readPostgresDemandReport(pool:PostgresTransactionPool,actor:DemandReadActor,surveyId:string){
 return readAuthorized(pool,actor,[surveyId],true,source=>{
   const survey=source.surveys[0];
   const names=new Map(source.courses.map(c=>[c.id,c.name]));
   const codes=new Map(source.courses.map(c=>[c.id,c.code]));
   return {status:'ready',data:buildDemandReport(survey,source),
     summaryCsv:exportDemandSummaryCsv(survey,source.demandResponses,names,codes),
     questionsCsv:exportDemandQuestionSummaryCsv(survey,source.demandResponses)} as const;
 });
}
export async function readPostgresDemandAggregate(pool:PostgresTransactionPool,actor:DemandReadActor,anchorId:string,ids:readonly string[]){
 if(!Array.isArray(ids)||ids.length<2||!ids.includes(anchorId))return {status:'denied'} as const;
 const selection=[...ids];
 return readAuthorized(pool,actor,selection,false,source=>{
   const anchor=source.surveys.find(s=>s.id===anchorId);
   const selected=anchor&&validAggregateSelection(anchor,source.surveys,selection);
   // The projected term identity is unique and FK-backed; the existing
   // same-term/scope/draft rules still apply to every selected survey.
   if(!selected)return {status:'denied'} as const;
   return {status:'ready',data:aggregateDemand(selected,source.demandResponses)} as const;
 });
}
