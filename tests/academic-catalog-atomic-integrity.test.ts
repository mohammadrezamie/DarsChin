import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { db, type DatabaseSchema } from '../server/db/database';
import { academicRouter } from '../server/routes/academic';
import { demandRouter } from '../server/routes/demand';
import { generateToken } from '../server/middleware/auth';
import type { AcademicRule, Course, StudentAcademicProfile } from '../src/types';

const app = express();
app.use(express.json());
app.use('/api/academic', academicRouter);
app.use('/api/demand', demandRouter);
const sensitive = 'SYNTHETIC_PRIVATE_PATH:/operator/secrets/.env';
let previous: DatabaseSchema;
let rootAuth: string;
const prefix = '/api/academic';

beforeAll(async () => { await db.init(true); });
beforeEach(() => {
  previous = db.data;
  const root = previous.users.find(u => u.id === 'usr-super');
  if (!root) throw Error('Expected synthetic test root fixture');
  rootAuth = 'Bearer ' + generateToken(root);
  const cloned = Object.fromEntries([
    'provinces','universities','campuses','degreeLevels','majors','tracks','entryYears',
    'academicTerms','courses','curricula','studentProfiles','academicRules','courseOfferings',
    'curriculumCourses','demandSurveys','studentPassedCourses','importRecords','auditLogs'
  ].map(key => [key, structuredClone((previous as unknown as Record<string, unknown>)[key])]));
  db.data = { ...previous, ...cloned };
});
afterEach(() => { vi.restoreAllMocks(); db.data = previous; });

const post = (path:string,payload:object) =>
  request(app).post(prefix+path).set('Authorization',rootAuth).send(payload);
const put = (path:string,payload:object) =>
  request(app).put(prefix+path).set('Authorization',rootAuth).send(payload);
const remove = (path:string) => request(app).delete(prefix+path).set('Authorization',rootAuth);
const failSave = () => vi.spyOn(db,'save').mockImplementationOnce(() => { throw Error(sensitive); });
const notLeaked = (response:{status:number;body:unknown}) => {
  expect(response.status).toBe(503);
  expect(JSON.stringify(response.body)).not.toContain(sensitive);
};
const syntheticCourse = (id:string): Course => ({
  id, code:'SYNTHETIC-CAT-'+id, name:'درس آزمایشی مستقل',units:2,
  category:'تخصصی',active:true,
});

async function draftChoice(course: Course) {
  const chart=db.curricula.find(c=>c.status==='active'&&db.entryYears.some(y=>y.active&&y.id===c.entryYearId));
  const term=db.academicTerms[0];
  if(!chart||!term)throw Error('Missing synthetic chart or term');
  if(!db.universities.some(u=>u.id===chart.universityId)){
    db.universities.push({id:chart.universityId,name:'Synthetic university',code:'SYN-U',active:true});
  }
  const draft={...chart,id:'synthetic-demand-draft',status:'draft' as const};
  db.curricula.push(draft);
  db.courses.push(course);
  db.curriculumCourses.push({
    id:'synthetic-demand-choice',curriculumId:draft.id,courseId:course.id,
    trackId:null,classification:'MAJOR_REQUIRED',suggestedSemester:1,active:true,
  });
  const result=await request(app).post('/api/demand/surveys').set('Authorization',rootAuth).send({
    title:'Synthetic course deactivation survey',description:'',targetTermId:term.id,
    universityId:draft.universityId,campusId:draft.campusId,degreeLevelId:draft.degreeLevelId,
    majorId:draft.majorId,curriculumId:draft.id,entryYearIds:[draft.entryYearId],
    trackIds:[],courseIds:[course.id],recommendedMinimumByCourse:{[course.id]:2},
  });
  expect(result.status).toBe(201);
  return db.demandSurveys.find(s=>s.id===result.body.data.id)!;
}

describe('academic catalogue validation and irreversible reference protection', () => {
  it('rejects missing or invalid degree, year, term and course payloads before mutation',async()=>{
    const before={
      degrees:db.degreeLevels.length,years:db.entryYears.length,
      terms:db.academicTerms.length,courses:db.courses.length,
    };
    const bad=[
      await post('/degrees',{name:{text:'bad'},code:'NO'}),
      await post('/entry-years',{year:'NaN'}),
      await post('/entry-years',{year:1403}),
      await post('/terms',{name:'fake',year:2088,termNumber:9,isCurrent:true}),
      await post('/courses',{name:'X',code:'NEW-INVALID',units:'NaN',category:'تخصصی'}),
      await post('/courses',{name:'X',code:'NEW-INVALID',units:2,practicalUnits:4,category:'تخصصی'}),
      await post('/courses',{name:'X',code:'NEW-INVALID',units:2,category:'INCORRECT'}),
    ];
    for(const response of bad) expect([400,409]).toContain(response.status);
    expect({degrees:db.degreeLevels.length,years:db.entryYears.length,
      terms:db.academicTerms.length,courses:db.courses.length}).toEqual(before);
  });

  it('creates an extra-unit course only after explicit valid input and detects code duplication',async()=>{
    const response=await post('/courses',{name:'درس جدید آزمایشی',code:'SYN-UNIQUE-101',
      units:2,practicalUnits:0,category:'عمومی',isExtraUnit:true});
    expect(response.status).toBe(200);
    expect(response.body.data.isExtraUnit).toBe(true);
    const duplicated=await post('/courses',{name:'درس دوم',code:'syn-unique-101',
      units:2,category:'عمومی'});
    expect(duplicated.status).toBe(409);
    const edited=await put('/courses/'+response.body.data.id,{units:3,isExtraUnit:false});
    expect(edited.status).toBe(200);
    expect(edited.body.data.isExtraUnit).toBe(false);
    expect(edited.body.data.units).toBe(3);
  });

  it('rolls back course creation and updates, including the extra-unit academic flag',async()=>{
    const course=syntheticCourse('rollback');
    db.courses.push(course);
    const snapshot=JSON.stringify(db.courses);
    let spy=failSave();
    const create=await post('/courses',{name:'درس آزمایشی',code:'SYNTH-ROLLBACK-NEW',
      units:2,category:'تخصصی'});
    spy.mockRestore();notLeaked(create);
    expect(JSON.stringify(db.courses)).toBe(snapshot);
    spy=failSave();
    const update=await put('/courses/'+course.id,{units:7,isExtraUnit:true});
    spy.mockRestore();notLeaked(update);
    expect(JSON.stringify(db.courses)).toBe(snapshot);
  });

  it('preserves an authorized draft survey choice when its catalog course is edited',async()=>{
    const course=syntheticCourse('demand-draft');
    await draftChoice(course);
    const dbFile=path.join(process.env.DARSCHYN_DATA_DIR!,'darschyn-db.json');
    const before=readFileSync(dbFile);
    const dbBefore=structuredClone(db.data);
    const save=vi.spyOn(db,'save');
    const response=await put('/courses/'+course.id,{active:false,name:'Must not partially update'});
    expect(response.status).toBe(409);
    expect(response.body.error).toContain('نیازسنجی');
    expect(db.data).toEqual(dbBefore);
    expect(readFileSync(dbFile)).toEqual(before);
    expect(save).not.toHaveBeenCalled();
  });

  it('protects a valid choice even when a different choice is already stale',async()=>{
    const course=syntheticCourse('demand-stale-neighbor');
    const survey=await draftChoice(course);
    survey.courseIds.push('retired-neighbor');
    const response=await put('/courses/'+course.id,{active:false});
    expect(response.status).toBe(409);
    expect(course.active).toBe(true);
  });

  it('allows catalog changes that do not invalidate a valid open or draft survey choice',async()=>{
    const course=syntheticCourse('demand-history');
    const unrelated=syntheticCourse('demand-unrelated');
    const survey=await draftChoice(course);
    db.courses.push(unrelated);
    expect((await put('/courses/'+unrelated.id,{active:false})).status).toBe(200);
    expect((await put('/courses/'+course.id,{description:'New description'})).status).toBe(200);
    course.active=false;
    expect((await put('/courses/'+course.id,{active:true})).status).toBe(200);
    survey.status='CLOSED';
    expect((await put('/courses/'+course.id,{active:false})).status).toBe(200);
    expect(survey.courseIds).toEqual([course.id]);
  });

  it('does not freeze a course once its stored draft choice is already unselectable',async()=>{
    const course=syntheticCourse('demand-unselectable');
    const survey=await draftChoice(course);
    db.curriculumCourses.find(x=>x.curriculumId===survey.curriculumId&&x.courseId===course.id)!.active=false;
    expect((await put('/courses/'+course.id,{active:false})).status).toBe(200);
    expect(survey.courseIds).toEqual([course.id]);
  });

  it('never deletes a course used as a nested prerequisite source',async()=>{
    const source=syntheticCourse('source-dependency');
    db.courses.push(source);
    const chart=db.curricula.find(c=>c.status==='active');
    const target=db.courses.find(c=>c.active && c.id!==source.id);
    if(!chart||!target)throw Error('Missing synthetic chart/target');
    const rule:AcademicRule={
      id:'synthetic-nested-rule',curriculumId:chart.id,targetCourseId:target.id,
      relationshipType:'PREREQUISITE',expression:{
        type:'GROUP',operator:'OR',operands:[
          {type:'GROUP',operator:'AND',operands:[{type:'COURSE',courseId:source.id}]},
          {type:'COURSE',courseId:target.id},
        ]
      },
    };
    db.academicRules.push(rule);
    const response=await remove('/courses/'+source.id);
    expect(response.status).toBe(409);
    expect(db.courses.some(c=>c.id===source.id)).toBe(true);
  });

  it('soft-deactivates a referenced campus without destroying student or chart references',async()=>{
    const base=db.campuses[0];
    const chart=db.curricula.find(c=>c.status==='active');
    if(!base || !chart)throw Error('Missing campus and chart');
    const campus={...base,id:'synthetic-referenced-campus',code:'SYN-REFERENCED',active:true};
    db.campuses.push(campus);
    const profile:StudentAcademicProfile={
      userId:'synthetic-referenced-student',universityId:campus.universityId,campusId:campus.id,
      degreeLevelId:chart.degreeLevelId,majorId:chart.majorId,entryYearId:chart.entryYearId,
      isTrackSelected:false,desiredTrackIds:[],updatedAt:new Date().toISOString(),
    };
    db.studentProfiles.push(profile);
    db.curricula.push({...chart,id:'synthetic-reference-curriculum',campusId:campus.id});
    const edited=await put('/campuses/'+campus.id,{universityId:
      db.universities.find(u=>u.id!==campus.universityId)?.id||'synthetic-nonexistent'});
    expect([400,409]).toContain(edited.status);
    expect(db.campuses.find(c=>c.id===campus.id)?.universityId).toBe(campus.universityId);
    const response=await remove('/campuses/'+campus.id);
    expect(response.status).toBe(200);
    expect(db.campuses.find(c=>c.id===campus.id)?.active).toBe(false);
    expect(db.curricula.some(c=>c.campusId===campus.id)).toBe(true);
    expect(db.studentProfiles.some(p=>p.campusId===campus.id)).toBe(true);
  });

  it('rolls back changing the current term when persistence fails',async()=>{
    const snapshot=JSON.stringify(db.academicTerms);
    const spy=failSave();
    const failed=await post('/terms',{name:'ترم آزمایشی',year:2088,termNumber:1,isCurrent:true});
    spy.mockRestore();notLeaked(failed);
    expect(JSON.stringify(db.academicTerms)).toBe(snapshot);
    const committed=await post('/terms',{name:'ترم آزمایشی',year:2088,termNumber:1,isCurrent:true});
    expect(committed.status).toBe(200);
    expect(db.academicTerms.filter(t=>t.isCurrent)).toHaveLength(1);
    expect((await post('/terms',{name:'تکراری',year:2088,termNumber:1})).status).toBe(409);
  });

  it('does not delete a requested track stored in a student preference list',async()=>{
    const major=db.majors[0];
    const track={id:'synthetic-desired-track',majorId:major.id,
      name:'گرایش آزمایشی',code:'SYN-TRACK',active:true};
    db.tracks.push(track);
    db.studentProfiles.push({
      userId:'synthetic-track-preference',universityId:'synthetic-u',campusId:'synthetic-c',
      degreeLevelId:major.degreeLevelId,majorId:major.id,entryYearId:'synthetic-year',
      isTrackSelected:false,desiredTrackIds:[track.id],updatedAt:new Date().toISOString(),
    });
    expect((await remove('/tracks/'+track.id)).status).toBe(409);
    expect(db.tracks.some(t=>t.id===track.id)).toBe(true);
  });
  it('accepts exactly the international and comprehensive unit types shown in the real admin form',async()=>{
    const university=db.universities.find(u=>u.active);
    if (!university) throw Error('Missing active university');
    const international=await post('/campuses',{universityId:university.id,
      name:'واحد بین‌الملل آزمایشی',code:'SYNTH-INTL',type:'INTERNATIONAL'});
    expect(international.status).toBe(200);
    expect(international.body.data.type).toBe('INTERNATIONAL');
    const comprehensive=await post('/campuses',{universityId:university.id,
      name:'واحد جامع مستقل آزمایشی',code:'SYNTH-COMP',type:'COMPREHENSIVE_INDEPENDENT'});
    expect(comprehensive.status).toBe(200);
    expect(comprehensive.body.data.type).toBe('COMPREHENSIVE_INDEPENDENT');
  });

});

describe('Published course academic identity',()=>{
  it.each(['active','archived'] as const)('protects academic fields referenced by %s charts while allowing descriptive corrections',async status=>{
    const base=db.curricula.find(c=>c.status==='active')!;
    const course=syntheticCourse('published-'+status);
    db.courses.push(course);
    const chart={...base,id:'synthetic-course-identity-'+status,status};
    db.curricula.push(chart);
    db.curriculumCourses.push({id:'synthetic-course-identity-row',curriculumId:chart.id,courseId:course.id,
      classification:'MAJOR_REQUIRED',suggestedSemester:1,active:true});
    const before=structuredClone(db.courses);
    for(const change of [{units:3},{practicalUnits:1},{category:'عمومی'},{active:false},{isExtraUnit:true},{code:'DIFFERENT-CODE'}]){
      expect((await put('/courses/'+course.id,change)).status).toBe(409);
      expect(db.courses).toEqual(before);
    }
    const descriptive=await put('/courses/'+course.id,{name:'Corrected synthetic title',description:'Corrected description',
      units:'2',practicalUnits:0,isExtraUnit:false});
    expect(descriptive.status).toBe(200);
    expect(descriptive.body.data.name).toBe('Corrected synthetic title');
    expect(descriptive.body.data.units).toBe(2);
  });
  it('protects a nested prerequisite source even without an assignment row',async()=>{
    const course=syntheticCourse('published-rule-source');
    db.courses.push(course);
    const chart=db.curricula.find(c=>c.status==='active')!;
    const target=db.courses.find(c=>c.id!==course.id)!;
    db.academicRules.push({id:'synthetic-protected-rule-source',curriculumId:chart.id,targetCourseId:target.id,
      relationshipType:'PREREQUISITE',expression:{type:'GROUP',operator:'AND',operands:[{type:'COURSE',courseId:course.id}]}});
    expect((await put('/courses/'+course.id,{units:4})).status).toBe(409);
  });
  it('allows academic changes to a course referenced only by a draft',async()=>{
    const base=db.curricula.find(c=>c.status==='active')!;
    const course=syntheticCourse('draft-only-course');
    db.courses.push(course);
    db.curricula.push({...base,id:'synthetic-draft-course-chart',status:'draft'});
    db.curriculumCourses.push({id:'synthetic-draft-course-link',curriculumId:'synthetic-draft-course-chart',
      courseId:course.id,classification:'MAJOR_REQUIRED',suggestedSemester:1,active:true});
    expect((await put('/courses/'+course.id,{units:4,practicalUnits:1})).status).toBe(200);
  });
});

describe('Track reference integrity',()=>{
  it('refuses deletion when only an academic rule references the track',async()=>{
    const chart=db.curricula.find(c=>c.status==='active')!;
    const course=db.courses.find(c=>c.active)!;
    const track={id:'synthetic-rule-only-track',majorId:chart.majorId,code:'RULE-ONLY',name:'Synthetic track',active:true};
    db.tracks.push(track);
    db.academicRules.push({id:'synthetic-track-rule',curriculumId:chart.id,trackId:track.id,
      targetCourseId:course.id,relationshipType:'COREQUISITE',expression:{type:'COURSE',courseId:course.id}});
    const before=structuredClone(db.tracks);
    expect((await remove('/tracks/'+track.id)).status).toBe(409);
    expect(db.tracks).toEqual(before);
  });
  it('refuses deletion of a track referenced only by a scoped course code',async()=>{
    const major=db.majors[0];
    const track={id:'synthetic-code-only-track',majorId:major.id,code:'CODE-ONLY',name:'Synthetic track',active:true};
    db.tracks.push(track);
    db.courses.push({...syntheticCourse('scoped-code-track'),courseCodes:[{code:'SYN-CODE-ALIAS',trackId:track.id}]});
    expect((await remove('/tracks/'+track.id)).status).toBe(409);
    expect(db.tracks.some(row=>row.id===track.id)).toBe(true);
  });
  it('still permits deleting an unused track',async()=>{
    const track={id:'synthetic-unused-track',majorId:db.majors[0].id,code:'UNUSED',name:'Synthetic track',active:true};
    db.tracks.push(track);
    expect((await remove('/tracks/'+track.id)).status).toBe(200);
    expect(db.tracks.some(row=>row.id===track.id)).toBe(false);
  });
});

describe('Stored student plan and catalogue durability boundaries',()=>{
 it('protects wishlist and both legacy and current priority references from hard deletion',async()=>{
  for(const kind of ['wishlist','ordered','legacy','groups']){
   const course=syntheticCourse('plan-reference-'+kind);db.courses.push(course);
   db.data.studentPlans=[{id:'synthetic-plan',userId:'synthetic-user',termId:'synthetic-term',selectedOfferingIds:[],
    coursePriorities:kind==='ordered'?[course.id]:kind==='legacy'?{[course.id]:1}:[],
    offeringPriorities:kind==='groups'?{[course.id]:['synthetic-group']}:{},
    wishlistCourseIds:kind==='wishlist'?[course.id]:[],updatedAt:new Date().toISOString()}];
   const before=structuredClone(db.courses);
   const save=vi.spyOn(db,'save');
   expect((await remove('/courses/'+course.id)).status).toBe(409);
   expect(db.courses).toEqual(before);expect(save).not.toHaveBeenCalled();save.mockRestore();
   db.data.studentPlans=[];
   expect((await remove('/courses/'+course.id)).status).toBe(200);
  }
 });
 it('retains the visible catalogue mutation after replacement but refuses success',async()=>{
  const course=syntheticCourse('late-catalogue-save');db.courses.push(course);
  vi.spyOn(db,'save').mockImplementationOnce(onReplaced=>{onReplaced?.();throw Error(sensitive);});
  const response=await put('/courses/'+course.id,{description:'Visible synthetic edit'});
  notLeaked(response);expect(db.courses.find(row=>row.id===course.id)?.description).toBe('Visible synthetic edit');
 });
});
