import { describe,expect,it } from 'vitest';
import { catalogReferenceRegressions, inspectMigrationSnapshot, SNAPSHOT_INVENTORY } from '../server/db/academic-reference-integrity';
import { prepareCatalogRestore,InvalidCatalogBackupError } from '../server/db/catalog-restore';
import type { DatabaseSchema } from '../server/db/database';

function fixture(){
  const data=Object.fromEntries(Object.entries(SNAPSHOT_INVENTORY).filter(([,kind])=>!kind.startsWith('optional')).map(([name,kind])=>[name,kind.endsWith('array')?[]:{}]));
  return Object.assign(data,{
    users:[{id:'synthetic-user',name:'PRIVATE_FIXTURE_NAME',password:'PRIVATE_FIXTURE_HASH'}],
    universities:[{id:'u'}],provinces:[{id:'province'}],
    campuses:[{id:'camp',universityId:'u',provinceId:'province'},{id:'other',universityId:'u'}],
    degreeLevels:[{id:'level'}],majors:[{id:'major',degreeLevelId:'level'}],
    entryYears:[{id:'entry'}],academicTerms:[{id:'term'},{id:'historic'}],
    curricula:[{id:'chart',universityId:'u',campusId:'camp',degreeLevelId:'level',majorId:'major',entryYearId:'entry',version:'draft-1',status:'draft'}],
    courses:['course','fallback-course','interest','priority','history','response-only','source'].map(id=>({id})),
    curriculumCourses:[{id:'assignment',curriculumId:'chart',courseId:'course'}],
    academicRules:[{id:'rule',curriculumId:'chart',targetCourseId:'course',relationshipType:'PREREQUISITE',expression:{type:'GROUP',operator:'OR',operands:[{type:'COURSE',courseId:'source'}]}}],
    courseOfferings:[{id:'main',courseId:'course',termId:'term',campusId:'camp'},{id:'fallback',courseId:'fallback-course',termId:'term',campusId:'camp'}],
    studentProfiles:[{userId:'synthetic-user',universityId:'u',provinceId:'province',campusId:'camp',degreeLevelId:'level',majorId:'major',entryYearId:'entry',currentTermId:'term'}],
    studentPassedCourses:[{id:'past',userId:'synthetic-user',courseId:'history',termId:'historic'}],
    studentPlans:[{id:'plan',userId:'synthetic-user',termId:'term',updatedAt:'2026-01-01T00:00:00.000Z',selectedOfferingIds:['main'],wishlistCourseIds:['interest'],coursePriorities:{priority:1},offeringPriorities:{'fallback-course':['fallback']}}],
    demandSurveys:[{id:'survey',majorId:'major',targetTermId:'term',courseIds:['course']}],
    demandResponses:[{id:'response',surveyId:'survey',userId:'synthetic-user',courseIds:['response-only'],snapshot:{campusId:'other',majorId:'major',entryYearId:'entry'}}],
    studentPlanReceipts:[{userId:'synthetic-user',termId:'term',operationId:'a'.repeat(32),requestHash:'b'.repeat(64),planVersion:'c'.repeat(64)}],
  }) as unknown as DatabaseSchema;
}
describe('catalogue restore and private migration preflight',()=>{
  it('inventories the whole snapshot without disclosing values or modifying it',()=>{
    const source=fixture(),before=structuredClone(source);
    const report=inspectMigrationSnapshot(source);
    expect(report.readyForFurtherReview).toBe(true);
    expect(report.issueCounts).toEqual({});
    expect(report.collectionCounts.studentPlans).toBe(1);
    expect(report.collectionCounts.studentPlanReceipts).toBe(1);
    expect(Object.keys(report.collectionCounts).sort()).toEqual(Object.keys(SNAPSHOT_INVENTORY).sort());
    expect(JSON.stringify(report)).not.toMatch(/PRIVATE_FIXTURE|synthetic-user|fallback-course/);
    expect(source).toEqual(before);
  });
  it.each(['interest','priority','fallback-course','response-only','source'])('blocks deletion of a retained reference (%s)',course=>{
    const current=fixture(),candidate=structuredClone(current);
    candidate.courses=candidate.courses.filter(row=>row.id!==course);
    expect(Object.keys(catalogReferenceRegressions(current,candidate)).length).toBeGreaterThan(0);
    expect(()=>prepareCatalogRestore(current,candidate)).toThrow(InvalidCatalogBackupError);
  });
  it.each(['main','fallback'])('blocks reuse of saved offering identity (%s)',offering=>{
    const current=fixture();
    for(const change of [{courseId:'source'},{termId:'historic'},{campusId:'other'}]){
      const candidate=structuredClone(current);
      Object.assign(candidate.courseOfferings.find(row=>row.id===offering)!,change);
      expect(catalogReferenceRegressions(current,candidate).REFERENCED_OFFERING_IDENTITY).toBe(1);
      expect(()=>prepareCatalogRestore(current,candidate)).toThrow(InvalidCatalogBackupError);
    }
  });
  it('protects historical terms, response campuses and optional province references',()=>{
    const current=fixture();
    for(const candidate of [
      {...current,academicTerms:current.academicTerms.filter(x=>x.id!=='historic')},
      {...current,campuses:current.campuses.filter(x=>x.id!=='other')},
      {...current,provinces:[]},
    ]){
      expect(Object.keys(catalogReferenceRegressions(current,candidate)).length).toBeGreaterThan(0);
      expect(()=>prepareCatalogRestore(current,candidate)).toThrow(InvalidCatalogBackupError);
    }
  });
  it('rejects newly invalid nested rule expressions but allows an existing defect to be repaired',()=>{
    const current=fixture(),candidate=structuredClone(current);
    candidate.academicRules[0].expression={type:'GROUP',operator:'AND',operands:[]};
    expect(catalogReferenceRegressions(current,candidate)).toEqual({RULE_EXPRESSION:1});
    expect(()=>prepareCatalogRestore(current,candidate)).toThrow(InvalidCatalogBackupError);
    expect(catalogReferenceRegressions(candidate,current)).toEqual({});
    expect(prepareCatalogRestore(candidate,current).academicRules).toEqual(current.academicRules);
  });
  it('allows unrelated catalogue work with unchanged legacy fallback gaps, and permits repair',()=>{
    const current=fixture();
    current.studentPlans![0].offeringPriorities!['fallback-course'].push('legacy-missing');
    const changed=structuredClone(current);changed.courses.push({id:'new-course'} as DatabaseSchema['courses'][number]);
    expect(catalogReferenceRegressions(current,changed)).toEqual({});
    expect(prepareCatalogRestore(current,changed).studentPlans).toBe(current.studentPlans);
    expect(inspectMigrationSnapshot(current).issueCounts.PLAN_OFFERING).toBe(1);
    changed.courseOfferings.push({...changed.courseOfferings[1],id:'legacy-missing'});
    expect(catalogReferenceRegressions(current,changed)).toEqual({});
    expect(inspectMigrationSnapshot(changed).issueCounts).toEqual({});
  });
  it('counts duplicate scopes and receipts, malformed collections, and unknown fields without exposing them',()=>{
    const source=fixture();
    source.studentPlans!.push({...source.studentPlans![0],id:'duplicate-scope'});
    source.studentPlanReceipts!.push({...source.studentPlanReceipts![0]});
    const invalid={...source,users:[...source.users,...source.users],courses:null,PRIVATE_UNKNOWN_FIELD:'PRIVATE_FIXTURE_VALUE'};
    const report=inspectMigrationSnapshot(invalid);
    expect(report.readyForFurtherReview).toBe(false);
    expect(report.issueCounts).toMatchObject({DUPLICATE_IDENTITY:2,DUPLICATE_PLAN_SCOPE:1,COLLECTION_SHAPE:1,UNCLASSIFIED_FIELD:1});
    expect(JSON.stringify(report)).not.toMatch(/PRIVATE_|synthetic-user|duplicate-scope/);
  });
  it('flags baseline catalogue, import and support relationships without inventing repairs',()=>{
    const source=fixture();
    source.curricula[0].universityId='missing-university';
    source.courseOfferings[0].courseId='missing-course';
    source.importRecords.push({id:'synthetic-import',batchId:'missing-batch'} as DatabaseSchema['importRecords'][number]);
    source.supportMessages.push({id:'synthetic-message',ticketId:'missing-ticket',senderId:'synthetic-user'} as DatabaseSchema['supportMessages'][number]);
    const report=inspectMigrationSnapshot(source);
    expect(report.issueCounts.BASE_REFERENCE).toBe(4);
    expect(report.issueCounts.CHART_SCOPE).toBe(1);
    expect(report.readyForFurtherReview).toBe(false);
    expect(JSON.stringify(report)).not.toContain('missing-');
  });
  it('checks complete plan payload shapes rather than normalizing corrupt values',()=>{
    const source=fixture();
    Object.assign(source.studentPlans![0],{updatedAt:'bad',journeyStep:7,coursePriorities:{priority:'bad'},wishlistCourseIds:null});
    expect(inspectMigrationSnapshot(source).issueCounts.PLAN_SHAPE).toBe(1);
  });
  it('does not silently treat an orphaned or malformed receipt as migration-ready',()=>{
    const source=fixture();
    source.studentPlanReceipts![0]={...source.studentPlanReceipts![0],termId:'missing',requestHash:'bad'};
    expect(inspectMigrationSnapshot(source).issueCounts).toMatchObject({RECEIPT_SCOPE:1,RECEIPT_SHAPE:1});
  });
  it('preserves private receipts, history, and response snapshots during valid catalogue repair',()=>{
    const current=fixture(),candidate=structuredClone(current);
    candidate.studentPlanReceipts=[];candidate.studentPlans=[];candidate.demandResponses=[];
    candidate.courses.push({id:'new-course'} as DatabaseSchema['courses'][number]);
    const next=prepareCatalogRestore(current,candidate);
    expect(next.studentPlanReceipts).toBe(current.studentPlanReceipts);
    expect(next.studentPlans).toBe(current.studentPlans);
    expect(next.demandResponses).toBe(current.demandResponses);
    expect(next.studentPassedCourses).toBe(current.studentPassedCourses);
  });
});
