import { describe, expect, it } from 'vitest';
import { buildRegistrationQueue, registrationQueueCopyState } from '../src/domain/registration-queue';
import { completedRegistrationCourseIds, pruneRegistrationTokens, registrationProgressToken } from '../src/domain/registration-progress';
import type { AcademicRule, CourseEligibilityResult, StudentPassedCourse } from '../src/types';

const row = (courseId:string, courseName:string, code:string):CourseEligibilityResult => ({
  offeringId:'off-'+courseId,courseId,courseCode:code,courseName,
  units:3,category:'اصلی',groupCode:'01',instructor:'استاد نمونه',
  dayOfWeek:'شنبه',startTime:'08:00',endTime:'10:00',capacity:30,enrolledCount:10,
  overallStatus:'AVAILABLE',isEligible:true,canSelect:true,
  primaryReason:'نمونه آزمایشی',allReasons:[],missingPrerequisites:[],missingCorequisites:[],
});
const math=row('math2','ریاضی عمومی ۲','DEMO-101');
const diff=row('diff','معادلات دیفرانسیل','DEMO-109');
const physics=row('physics','فیزیک','DEMO-103');
const profile={majorId:'ee',entryYearId:'1403',selectedTrackId:'power'};
const rule=(relationshipType:AcademicRule['relationshipType'],targetCourseId:string,expression:AcademicRule['expression']):AcademicRule=>({
  id:relationshipType+targetCourseId,curriculumId:'c1',relationshipType,targetCourseId,expression,
});
const passed=(courseId:string,status:'PASSED'|'FAILED'='PASSED',grade=15):StudentPassedCourse=>({
  id:'pass-'+courseId,userId:'s1',courseId,status,grade,passedAt:'2026-01-01',
});
const input=(rules:AcademicRule[], passedCourses:StudentPassedCourse[]=[])=>({
  evaluations:[diff,math,physics],
  selectedOfferingIds:['off-diff','off-math2','off-physics'],
  preferredCourseIds:['diff','physics','math2'],
  profile,rules,passedCourses,
});
const coreq=rule('COREQUISITE','diff',{type:'COURSE',courseId:'math2'});

describe('manual Me’yar registration priority queue',()=>{
  it('places a planned unpassed corequisite before its dependent course without changing other priorities',()=>{
    const queue=buildRegistrationQueue(input([coreq]));
    expect(queue.steps.map(s=>s.courseId)).toEqual(['physics','math2','diff']);
    expect(queue.steps.find(s=>s.courseId==='diff')?.dependencyNames).toEqual(['ریاضی عمومی ۲']);
    expect(queue.steps.find(s=>s.courseId==='diff')?.advancedForCorequisite).toBe(true);
  });
  it('does not force registering the corequisite first when it was already passed',()=>{
    const queue=buildRegistrationQueue(input([coreq],[passed('math2')]));
    expect(queue.steps.map(s=>s.courseId)).toEqual(['diff','physics','math2']);
    expect(queue.steps[0].dependencyNames).toEqual([]);
  });
  it('does not treat failed or low-grade attempts as passed',()=>{
    for(const attempt of [passed('math2','FAILED',14),passed('math2','PASSED',9)]){
      expect(buildRegistrationQueue(input([coreq],[attempt])).steps.at(-1)?.courseId).toBe('diff');
    }
  });
  it('warns when a corequisite is absent rather than silently claiming readiness',()=>{
    const data={...input([coreq]),selectedOfferingIds:['off-diff']};
    const queue=buildRegistrationQueue(data);
    expect(queue.hasUnresolvedRules).toBe(true);
    expect(queue.steps[0].ready).toBe(false);
    expect(queue.steps[0].warnings.join(' ')).toContain('ریاضی عمومی ۲');
  });
  it('keeps prerequisites distinct from same-semester corequisites',()=>{
    const prerequisite=rule('PREREQUISITE','diff',{type:'COURSE',courseId:'math2'});
    const queue=buildRegistrationQueue(input([prerequisite]));
    expect(queue.steps[0].courseId).toBe('diff');
    expect(queue.steps[0].ready).toBe(false);
    expect(queue.steps[0].warnings.join(' ')).toContain('پیش‌نیاز');
  });
  it('does not apply another track or entry-year rule to this cohort',()=>{
    const other={...coreq,id:'scoped-other-track',trackId:'control',entryYearId:'1402'};
    const queue=buildRegistrationQueue(input([other]));
    expect(queue.steps.map(s=>s.courseId)).toEqual(['diff','physics','math2']);
  });
  it('handles OR without automatically forcing all alternatives',()=>{
    const either=rule('COREQUISITE','diff',{type:'GROUP',operator:'OR',operands:[
      {type:'COURSE',courseId:'math2'},{type:'COURSE',courseId:'physics'},
    ]});
    const queue=buildRegistrationQueue(input([either]));
    expect(queue.steps.find(s=>s.courseId==='diff')?.dependencyNames).toHaveLength(1);
    expect(queue.steps.find(s=>s.courseId==='diff')?.warnings.join(' ')).toContain('یا');
  });
  it('flags cyclic configuration instead of claiming a safe queue',()=>{
    const reverse=rule('COREQUISITE','math2',{type:'COURSE',courseId:'diff'});
    const queue=buildRegistrationQueue(input([coreq,reverse]));
    expect(queue.hasCycle).toBe(true);
    expect(queue.steps).toHaveLength(3);
    expect(queue.steps.find(s=>s.courseId==='diff')?.warnings.join(' ')).toContain('چرخه');
  });
  it('keeps independent courses actionable when another dependency chain contains a cycle',()=>{
    const reverse=rule('COREQUISITE','math2',{type:'COURSE',courseId:'diff'});
    const downstream=rule('COREQUISITE','controls',{type:'COURSE',courseId:'diff'});
    const controls=row('controls','کنترل','510044');
    const data=input([coreq,reverse,downstream]);
    const queue=buildRegistrationQueue({
      ...data,
      evaluations:[diff,math,physics,controls].map((item,i)=>({...item,rawCourseCode:String(510041+i)})),
      selectedOfferingIds:[...data.selectedOfferingIds,'off-controls'],
    });
    expect(queue.hasCycle).toBe(true);
    expect(queue.hasUnresolvedRules).toBe(true);
    expect(queue.steps.map(step=>[step.courseId,step.ready])).toEqual([
      ['physics',true],['diff',false],['math2',false],['controls',false],
    ]);
    expect(queue.steps[0].warnings).toEqual([]);
    expect(queue.steps.find(step=>step.courseId==='controls')?.dependencyCourseIds).toEqual(['diff']);
  });
  it.each([
    ['null corequisite child', 'COREQUISITE', {type:'GROUP',operator:'AND',operands:[null]}],
    ['null prerequisite root', 'PREREQUISITE', null],
    ['invalid OR alternative alongside a passed course', 'COREQUISITE', {
      type:'GROUP',operator:'OR',operands:[{type:'COURSE',courseId:'math2'},{type:'COURSE',courseId:47}],
    }],
  ] as const)('keeps the affected row locked and unrelated rows usable: %s', (_case, type, expression)=>{
    const data=input([rule(type,'diff',expression as AcademicRule['expression'])],[passed('math2')]);
    const queue=buildRegistrationQueue({
      ...data,
      evaluations:data.evaluations.map((item,i)=>({...item,rawCourseCode:String(510041+i)})),
    });
    expect(queue.hasUnresolvedRules).toBe(true);
    expect(queue.hasCycle).toBe(false);
    expect(queue.steps.map(step=>[step.courseId,step.ready])).toEqual([
      ['diff',false],['physics',true],['math2',true],
    ]);
    expect(queue.steps[0].warnings.join(' ')).toContain('بررسی شود');
    expect(queue.steps[0].dependencyCourseIds).toEqual([]);
  });
  it('does not advertise synthetic DEMO codes as ready even when an offering is AVAILABLE',()=>{
    for(const code of ['DEMO-101','demo_test']) {
      const result=buildRegistrationQueue({
        ...input([]),
        evaluations:[{...diff,courseCode:code,rawCourseCode:code},math,physics],
        selectedOfferingIds:['off-diff'],
      });
      expect(result.steps).toHaveLength(1);
      expect(result.steps[0].copyCode).toBe(code); // visible for demo/manual inspection
      expect(result.steps[0].ready).toBe(false);
      expect(result.hasUnresolvedRules).toBe(true);
      expect(result.steps[0].warnings.join(' ')).toContain('DEMO');
    }
  });
  it('names the current Me’yar portal without changing the catalog or demo readiness policy',()=>{
    const result=buildRegistrationQueue({
      ...input([]),
      evaluations:[
        {...diff,courseCode:'410019',rawCourseCode:''},
        {...physics,courseCode:'DEMO-103',rawCourseCode:'DEMO-103'},
      ],
      selectedOfferingIds:['off-diff','off-physics'],
    });
    const [catalog, demo]=result.steps;
    expect([catalog.copyCode,catalog.codeFromOffering,catalog.ready]).toEqual(['410019',false,true]);
    expect(catalog.warnings.join(' ')).toContain('معیار');
    expect(catalog.warnings.join(' ')).toContain('تأیید نشده');
    expect([demo.copyCode,demo.ready]).toEqual(['DEMO-103',false]);
    expect(demo.warnings.join(' ')).toContain('معیار');
    expect(demo.warnings.join(' ')).toContain('معتبر نیست');
    expect([...catalog.warnings,...demo.warnings].join(' ')).not.toContain('آموزشیار');
  });
  it('does not silently claim readiness when neither imported nor catalog code exists',()=>{
    const result=buildRegistrationQueue({
      ...input([]),
      evaluations:[{...diff,rawCourseCode:'',courseCode:'---'},math,physics],
      selectedOfferingIds:['off-diff'],
    });
    expect(result.steps[0].copyCode).toBeNull();
    expect(result.steps[0].ready).toBe(false);
    expect(result.hasUnresolvedRules).toBe(true);
    expect(result.steps[0].warnings.join(' ')).toContain('نامشخص');
  });
  it('retains real imported code as ready when eligibility and rules are clean',()=>{
    const result=buildRegistrationQueue({
      ...input([]),
      evaluations:[{...diff,rawCourseCode:'410019'},math,physics],
      selectedOfferingIds:['off-diff'],
    });
    expect(result.steps[0].copyCode).toBe('410019');
    expect(result.steps[0].ready).toBe(true);
    expect(result.hasUnresolvedRules).toBe(false);
  });

  it('prioritizes actual imported course codes but warns if only catalog code exists',()=>{
    const imported={...diff,rawCourseCode:'410019'};
    const q=buildRegistrationQueue({...input([]),evaluations:[imported,math,physics]});
    expect(q.steps[0].copyCode).toBe('410019');
    expect(q.steps[0].codeFromOffering).toBe(true);
    expect(q.steps[1].codeFromOffering).toBe(false);
    expect(q.steps[1].warnings.join(' ')).toContain('تأیید نشده');
  });
});

describe('manual queue quick-copy status', () => {
  const available = { total: 3, marked: 1, saving: false, sorting: false, checking: false,
    rulesReady: true, next: { codeFromOffering: true } };
  it('explains the existing action without claiming a catalog code is verified', () => {
    expect(registrationQueueCopyState(available)).toBe('ready');
    expect(registrationQueueCopyState({ ...available, next: { codeFromOffering: false } })).toBe('verify-catalog');
    expect(registrationQueueCopyState({ ...available, next: undefined })).toBe('unavailable');
  });
  it('distinguishes missing saved group coverage from an empty or completed queue', () => {
    const partial = { ...available, unverifiedCount: 1 };
    expect(registrationQueueCopyState({ ...partial, total: 0, marked: 0, next: undefined })).toBe('partial');
    expect(registrationQueueCopyState({ ...partial, marked: 3, next: undefined })).toBe('partial');
    expect(registrationQueueCopyState({ ...partial, next: undefined })).toBe('partial');
    expect(registrationQueueCopyState(partial)).toBe('ready');
    expect(registrationQueueCopyState({ ...partial, checking: true })).toBe('checking');
    expect(registrationQueueCopyState({ ...available, ambiguousCount:1, next:undefined })).toBe('partial');
    expect(registrationQueueCopyState({ ...available, missingCourseCount:1, marked:3, next:undefined })).toBe('partial');
    expect(registrationQueueCopyState({ ...available, missingCourseCount:2, total:0, marked:0, next:undefined })).toBe('partial');
    expect(registrationQueueCopyState({ ...available, missingCourseCount:1 })).toBe('ready');
    expect(registrationQueueCopyState({ ...partial, saving: true })).toBe('saving');
  });
  it('distinguishes loading, failed verification, empty, sorting, saving and manual marks', () => {
    expect(registrationQueueCopyState({ ...available, total: 0, marked: 0 })).toBe('empty');
    expect(registrationQueueCopyState({ ...available, saving: true, sorting: true })).toBe('saving');
    expect(registrationQueueCopyState({ ...available, sorting: true, checking: true })).toBe('sorting');
    expect(registrationQueueCopyState({ ...available, rulesReady: false, checking: true, next: undefined })).toBe('checking');
    expect(registrationQueueCopyState({ ...available, rulesReady: false, next: undefined })).toBe('manual');
    expect(registrationQueueCopyState({ ...available, marked: 3, next: undefined })).toBe('marked');
  });
});


it('never guesses a primary code or group for two distinct saved offerings, regardless of evaluation order',()=>{
  const a={...math,rawCourseCode:'510042',groupCode:'01'};
  const b={...a,offeringId:'off-math-02',rawCourseCode:'510042',groupCode:'02'};
  const data={...input([coreq]),evaluations:[b,{...diff,rawCourseCode:'510049'},{...physics,rawCourseCode:'510043'},a]};
  for(const order of [[a.offeringId,b.offeringId],[b.offeringId,a.offeringId]]){
    const result=buildRegistrationQueue({...data,selectedOfferingIds:[...order,'off-diff','off-physics']});
    const step=result.steps.find(row=>row.courseId==='math2');
    expect(step).toMatchObject({copyCode:null,groupCode:'',offeringId:'',ready:false,ambiguousPrimary:true});
    expect(step?.warnings.join(' ')).toContain('بیش از یک گروه');
    const stale=registrationProgressToken({courseId:'math2',offeringId:a.offeringId,groupCode:a.groupCode,copyCode:a.rawCourseCode!});
    expect(completedRegistrationCourseIds(result.steps,[stale])).not.toContain('math2');
    expect(pruneRegistrationTokens(result.steps,[stale])).toEqual([]);
    expect(result.steps.find(row=>row.courseId==='physics')?.ready).toBe(true);
    expect(result.steps.find(row=>row.courseId==='diff')?.dependencyCourseIds).toEqual(['math2']);
    expect(result.steps.find(row=>row.courseId==='diff')?.ready).toBe(false);
  }
  expect(buildRegistrationQueue({...data,selectedOfferingIds:[a.offeringId,a.offeringId]}).steps[0].ready).toBe(true);
});

it('quarantines repeated report identities without guessing a code or blocking unrelated courses',()=>{
 const a={...math,rawCourseCode:'510042'},b={...physics,rawCourseCode:'510043'};
 const result=buildRegistrationQueue({...input([]),evaluations:[a,{...a,courseId:'other',groupCode:'99'},b],selectedOfferingIds:[a.offeringId,b.offeringId,'missing']});
 expect(result.unresolvedOfferingIds).toEqual([a.offeringId,'missing']);expect(result.steps.map(s=>s.courseId)).toEqual(['physics']);expect(result.steps[0].ready).toBe(true);expect(result.hasUnresolvedRules).toBe(true);
});
it('does not make incomplete or placeholder group codes ready',()=>{
 for(const groupCode of ['','  ','---','؟','نامشخص']){
 const result=buildRegistrationQueue({...input([]),evaluations:[{...math,rawCourseCode:'510042',groupCode}],selectedOfferingIds:[math.offeringId]});
 expect(result.steps[0]).toMatchObject({ready:false,groupCode:'',copyCode:'510042'});expect(result.steps[0].warnings.join(' ')).toContain('شمارهٔ گروه');
 }
 const fallback=buildRegistrationQueue({...input([]),evaluations:[{...math,rawCourseCode:'---',courseCode:'510042'}],selectedOfferingIds:[math.offeringId]});
 expect(fallback.steps[0]).toMatchObject({ready:true,codeFromOffering:false,copyCode:'510042'});
});
