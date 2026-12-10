/** Isolated SQL read candidate: not registered with Express or the live database.
 * The actor comes from a verified server session, never a request body.
 * One SELECT provides a coherent PostgreSQL statement snapshot.
 */
import type { AcademicTerm, CourseOffering, Curriculum, StudentAcademicProfile, StudentPassedCourse, StudentPlan } from '../../src/types';
import { studentCurriculumCandidates } from '../../src/domain/student-curriculum.ts';
import { resolveActiveStudentTerm } from '../../server/utils/student-term.ts';
import { buildWishlistCatalog, sortedWishlistCatalog, type WishlistCatalogSource } from '../../server/utils/student-wishlist.ts';
import { buildStudentEvaluation, type StudentEvaluationSource } from '../../server/utils/student-evaluation.ts';
import { runPostgresTransaction, type PostgresTransactionPool } from '../../server/db/postgres-transaction.ts';

export type AcademicReadActor=Readonly<{userId:string;sessionVersion:number}>;
export type PlanningReadSource=WishlistCatalogSource & Readonly<{
  studentProfiles:readonly StudentAcademicProfile[];
  curricula:readonly Curriculum[];
  academicTerms:readonly AcademicTerm[];
  studentPlans?:readonly StudentPlan[];
  courseOfferings:readonly CourseOffering[];
}>;
export function planningReadModel(userId:string,source:PlanningReadSource){
  const profile=source.studentProfiles.find(p=>p.userId===userId);
  if(!profile)return {status:'needs-setup'} as const;
  const charts=studentCurriculumCandidates(profile,source.curricula);
  const chart=charts.length===1?charts[0]:null;
  const term=resolveActiveStudentTerm(profile.currentTermId,source.academicTerms)??null;
  const passedCourses=source.studentPassedCourses.filter(row=>row.userId===userId);
  const plan=term?source.studentPlans?.find(row=>row.userId===userId&&row.termId===term.id)??null:null;
  const offerings=term?source.courseOfferings.filter(row=>row.termId===term.id&&row.campusId===profile.campusId&&row.active):[];
  return {status:'ready',profile,chart,term,passedCourses,plan,offerings,
    wishlist:chart?sortedWishlistCatalog(buildWishlistCatalog(profile,chart,source)):null} as const;
}
export type AcademicReadOutcome=ReturnType<typeof planningReadModel>|{status:'denied'|'unavailable'};

// Fixed identifiers and bound parameters only. No account payload, credential,
// receipt hash or unrelated private record is returned. Only the server
// principal may run this statement; database role mapping is a separate gate.
const SQL=`
WITH authorized AS (
  SELECT id FROM darschin_domain_research.account
  WHERE id=$1
    AND COALESCE(NULLIF(payload->'sessionVersion','null'::jsonb),'0'::jsonb)=to_jsonb($2::bigint)
    AND (NOT(payload ? 'deactivatedAt') OR payload->'deactivatedAt' IN ('null'::jsonb,'""'::jsonb))
), profile AS (
  SELECT p.* FROM darschin_domain_research.student_profile p JOIN authorized a ON a.id=p.user_id
), terms AS (
  SELECT t.* FROM darschin_domain_research.academic_term t,profile p
  WHERE t.payload->'active'='true'::jsonb AND
    ((p.current_term_id IS NOT NULL AND t.id=p.current_term_id) OR
     (p.current_term_id IS NULL AND t.payload->'isCurrent'='true'::jsonb))
), chosen_term AS (
  SELECT id FROM terms ORDER BY ordinal LIMIT 1
), charts AS (
  SELECT c.* FROM darschin_domain_research.curriculum c,profile p
  WHERE c.university_id=p.university_id AND c.campus_id=p.campus_id
    AND c.degree_level_id=p.degree_level_id AND c.major_id=p.major_id AND c.entry_year_id=p.entry_year_id
), assignments AS (
  SELECT cc.* FROM darschin_domain_research.curriculum_course cc
  WHERE cc.curriculum_id IN (SELECT id FROM charts)
), rules AS (
  SELECT r.* FROM darschin_domain_research.academic_rule r WHERE r.curriculum_id IN (SELECT id FROM charts)
), tracks AS (
  SELECT t.* FROM darschin_domain_research.track t,profile p WHERE t.major_id=p.major_id
), history AS (
  SELECT h.* FROM darschin_domain_research.passed_course h,profile p WHERE h.user_id=p.user_id
), plans AS (
  SELECT s.* FROM darschin_domain_research.student_plan s,profile p,chosen_term t
  WHERE s.user_id=p.user_id AND s.term_id=t.id
), offerings AS (
  SELECT o.* FROM darschin_domain_research.offering o,profile p,chosen_term t
  WHERE o.term_id=t.id AND o.campus_id=p.campus_id AND o.payload->'active'='true'::jsonb
), catalogue AS (
  SELECT c.* FROM darschin_domain_research.course c WHERE c.id IN (
    SELECT course_id FROM assignments UNION SELECT course_id FROM offerings
    UNION SELECT target_course_id FROM rules
    UNION SELECT src #>> '{}' FROM rules r,
      LATERAL jsonb_path_query(r.payload->'expression','$.**.courseId') AS src
      WHERE jsonb_typeof(src)='string'
  )
)
SELECT EXISTS(SELECT 1 FROM authorized) AS allowed,
  COALESCE((SELECT jsonb_agg(payload ORDER BY ordinal) FROM profile),'[]'::jsonb) AS "studentProfiles",
  COALESCE((SELECT jsonb_agg(payload ORDER BY ordinal) FROM charts),'[]'::jsonb) AS curricula,
  COALESCE((SELECT jsonb_agg(t.payload ORDER BY t.ordinal) FROM darschin_domain_research.academic_term t WHERE EXISTS(SELECT 1 FROM profile)),'[]'::jsonb) AS "academicTerms",
  COALESCE((SELECT jsonb_agg(payload ORDER BY ordinal) FROM assignments),'[]'::jsonb) AS "curriculumCourses",
  COALESCE((SELECT jsonb_agg(payload ORDER BY ordinal) FROM catalogue),'[]'::jsonb) AS courses,
  COALESCE((SELECT jsonb_agg(payload ORDER BY ordinal) FROM tracks),'[]'::jsonb) AS tracks,
  COALESCE((SELECT jsonb_agg(payload ORDER BY ordinal) FROM history),'[]'::jsonb) AS "studentPassedCourses",
  COALESCE((SELECT jsonb_agg(payload ORDER BY ordinal) FROM plans),'[]'::jsonb) AS "studentPlans",
  COALESCE((SELECT jsonb_agg(payload ORDER BY ordinal) FROM offerings),'[]'::jsonb) AS "courseOfferings",
  COALESCE((SELECT jsonb_agg(payload ORDER BY ordinal) FROM rules),'[]'::jsonb) AS "academicRules",
  COALESCE((SELECT jsonb_agg(c.payload ORDER BY c.ordinal) FROM darschin_domain_research.campus c,profile p WHERE c.id=p.campus_id),'[]'::jsonb) AS campuses,
  COALESCE((SELECT jsonb_agg(m.payload ORDER BY m.ordinal) FROM darschin_domain_research.major m,profile p WHERE m.id=p.major_id),'[]'::jsonb) AS majors,
  (SELECT payload FROM darschin_domain_research.academic_settings WHERE EXISTS(SELECT 1 FROM profile)) AS "academicSettings"
`;
type ReadFailure={status:'denied'|'unavailable'};
type FullAcademicSource=PlanningReadSource & StudentEvaluationSource;
async function readAuthorizedSource<T>(pool:PostgresTransactionPool,input:AcademicReadActor,consume:(source:FullAcademicSource)=>T):Promise<T|ReadFailure>{
  const actor={...input};
  if(typeof actor.userId!=='string'||!actor.userId.trim()||actor.userId.length>256||
    !Number.isSafeInteger(actor.sessionVersion)||actor.sessionVersion<0)return {status:'denied'};
  const result=await runPostgresTransaction<T|ReadFailure>(pool,async tx=>{
    const row=(await tx.query(SQL,[actor.userId,actor.sessionVersion])).rows[0];
    if(!row||row.allowed!==true)return {status:'denied'};
    for(const key of ['studentProfiles','curricula','academicTerms','curriculumCourses','courses','tracks','studentPassedCourses','studentPlans','courseOfferings','academicRules','campuses','majors'])
      if(!Array.isArray(row[key]))throw Error('Invalid academic read result');
    return consume(row as unknown as FullAcademicSource);
  });
  return result.status==='committed'?result.value:{status:'unavailable'};
}
export async function readPostgresAcademicModel(pool:PostgresTransactionPool,input:AcademicReadActor):Promise<AcademicReadOutcome>{
  const actor={...input};
  return readAuthorizedSource(pool,actor,source=>planningReadModel(actor.userId,source));
}
export type EligibilityReadOutcome=ReturnType<typeof buildStudentEvaluation>|ReadFailure;
export async function readPostgresEligibilityModel(pool:PostgresTransactionPool,input:AcademicReadActor,plannedIds:readonly string[]):Promise<EligibilityReadOutcome>{
  const actor={...input};
  if(!Array.isArray(plannedIds)||plannedIds.length>100||plannedIds.some(id=>typeof id!=='string'||!id.trim()||id.length>120))
    return {status:'unavailable'};
  const planned=[...plannedIds];
  return readAuthorizedSource(pool,actor,source=>{
    if(source.studentProfiles.length){
      const settings=source.academicSettings;
      if(!settings||typeof settings.finalSemesterRuleEnabled!=='boolean'||
        !['normalMinUnits','normalMaxUnits','gpaBonusThreshold','gpaBonusMaxUnits','summerMinUnits','summerMaxUnits','finalSemesterMaxUnits','finalSemesterThresholdUnits']
          .every(key=>Number.isFinite(settings[key as keyof typeof settings])))throw Error('Invalid academic settings');
    }
    return buildStudentEvaluation(actor.userId,planned,source);
  });
}
