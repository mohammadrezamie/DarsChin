import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { InvalidCatalogBackupError, prepareCatalogRestore } from '../server/db/catalog-restore';
import type { DatabaseSchema } from '../server/db/database';

const folders: string[] = [];
const temporary = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'darschin-catalog-restore-'));
  folders.push(dir);
  return dir;
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.resetModules();
  for (const folder of folders.splice(0)) fs.rmSync(folder, { recursive: true, force: true });
});

function fixture(): DatabaseSchema {
  return {
    users: [{ id: 'u1', mobile: '09999999991', password: 'secure-hash', sessionVersion: 9, roles: ['student'] }],
    universities: [{ id: 'u' }],
    provinces: [],
    campuses: [{ id: 'camp', universityId: 'u' }],
    degreeLevels: [{ id: 'deg' }],
    majors: [{ id: 'major', degreeLevelId: 'deg' }],
    tracks: [],
    entryYears: [{ id: 'entry' }],
    academicTerms: [{ id: 'term' }],
    curricula: [{ id: 'chart', universityId: 'u', campusId: 'camp', degreeLevelId: 'deg', majorId: 'major', entryYearId: 'entry' }],
    courses: [{ id: 'course' }],
    curriculumCourses: [{ id: 'cc1', curriculumId: 'chart', courseId: 'course' }],
    academicRules: [],
    courseOfferings: [{ id: 'off1', courseId: 'course', campusId: 'camp', termId: 'term' }],
    academicSettings: { normalMinUnits: 12, normalMaxUnits: 20 },
    studentProfiles: [{ userId: 'u1', universityId: 'u', campusId: 'camp', degreeLevelId: 'deg', majorId: 'major', entryYearId: 'entry', currentTermId: 'term' }],
    studentPassedCourses: [{ id: 'p1', userId: 'u1', courseId: 'course' }],
    studentPlans: [{ id: 'plan', userId: 'u1', termId: 'term', selectedOfferingIds: ['off1'] }],
    studentPlanReceipts: [{userId:'u1',termId:'term',operationId:'a'.repeat(32),requestHash:'b'.repeat(64),planVersion:'c'.repeat(64)}],
    demandSurveys: [{ id: 'survey', courseIds: ['course'], targetTermId: 'term', majorId: 'major' }],
    demandResponses: [{ id: 'response', userId: 'u1', courseIds: ['course'] }],
    importBatches: [],
    importRecords: [],
    supportTickets: [{ id: 'support' }],
    supportMessages: [],
    bugReports: [],
    auditLogs: [{ id: 'audit' }],
    errorLogs: [],
    otpChallenges: [{ id: 'secret-otp' }],
    captchaChallenges: [{ id: 'secret-image' }],
    smsSettings: { apiKey: 'secret-provider-key' },
    smsHistory: [{ id: 'private-sms' }],
    syncJobs: [{ id: 'existing-sync' }],
    syncSnapshots: [],
  } as unknown as DatabaseSchema;
}

function uploaded(current: DatabaseSchema) {
  return {
    ...structuredClone(current),
    courses: [{ id: 'course' }, { id: 'new-course' }],
    users: [{ id: 'u1', password: 'evil-replacement', sessionVersion: 0 }],
    studentPlans: [],
    studentPlanReceipts: [],
    studentProfiles: [],
    studentPassedCourses: [],
    demandResponses: [],
    otpChallenges: [{ id: 'imported-otp' }],
    captchaChallenges: [{ id: 'imported-captcha' }],
    smsSettings: { apiKey: 'imported-private-key' },
    auditLogs: [],
    academicSettings: { normalMinUnits: 99, normalMaxUnits: 100 },
  };
}

describe('P0 catalogue backup restore must protect live student data', () => {
  it('restores validated academic catalogue while retaining students, queues, sessions, audit and secrets', () => {
    const current = fixture();
    const source = uploaded(current);
    const next = prepareCatalogRestore(current, source);
    expect(next.courses.map(x => x.id)).toEqual(['course', 'new-course']);
    expect(next.users).toBe(current.users);
    expect(next.studentPlans).toBe(current.studentPlans);
    expect(next.studentPlanReceipts).toBe(current.studentPlanReceipts);
    expect(next.studentProfiles).toBe(current.studentProfiles);
    expect(next.studentPassedCourses).toBe(current.studentPassedCourses);
    expect(next.demandResponses).toBe(current.demandResponses);
    expect(next.auditLogs).toBe(current.auditLogs);
    expect(next.smsSettings).toBe(current.smsSettings);
    expect(next.smsHistory).toBe(current.smsHistory);
    expect(next.otpChallenges).toBe(current.otpChallenges);
    expect(next.captchaChallenges).toBe(current.captchaChallenges);
    expect(next.syncJobs).toBe(current.syncJobs);
    expect(next.academicSettings).toBe(current.academicSettings);
    expect(current.courses).toHaveLength(1);
    source.courses[0].id = 'mutated-after-upload';
    expect(next.courses[0].id).toBe('course');
  });

  it('rejects malformed, partial and duplicate-ID uploads without altering the live data', () => {
    const current = fixture();
    for (const incoming of [
      undefined, null, 'bad', [], {},
      { courses: [] },
      { ...uploaded(current), courses: 'invalid' },
      { ...uploaded(current), courses: [{ id: 'course' }, { id: 'course' }] },
      { ...uploaded(current), courses: [{ id: '' }] },
      { ...uploaded(current), academicRules: [null] },
      { ...uploaded(current), academicSettings: [] },
    ]) {
      expect(() => prepareCatalogRestore(current, incoming)).toThrow(InvalidCatalogBackupError);
    }
    expect(current.courses).toHaveLength(1);
    expect(current.studentPlans?.[0].selectedOfferingIds).toEqual(['off1']);
  });

  it('refuses a catalogue that would orphan a live plan, passed course, profile or survey', () => {
    const current = fixture();
    for (const incoming of [
      { ...uploaded(current), courseOfferings: [] },
      { ...uploaded(current), courses: [{ id: 'other' }] },
      { ...uploaded(current), campuses: [{ id: 'foreign-campus' }] },
      { ...uploaded(current), academicTerms: [{ id: 'other-term' }] },
      { ...uploaded(current), curriculumCourses: [{ id: 'bad', courseId: 'missing', curriculumId: 'chart' }] },
      { ...uploaded(current), curricula: [{ id: 'chart', universityId: 'missing', campusId: 'camp', degreeLevelId: 'deg', majorId: 'major', entryYearId: 'entry' }] },
      { ...uploaded(current), academicRules: [{ id: 'r1', curriculumId: 'chart', targetCourseId: 'missing' }] },
    ]) {
      expect(() => prepareCatalogRestore(current, incoming)).toThrow(InvalidCatalogBackupError);
    }
  });

  it('rolls back in-memory state and leaves existing bytes intact if rename fails', async () => {
    const dir = temporary();
    vi.stubEnv('DARSCHYN_DATA_DIR', dir);
    vi.resetModules();
    const { LocalDatabase } = await import('../server/db/database');
    const instance = new LocalDatabase();
    instance.data = fixture();
    instance.save();
    const oldData = instance.data;
    const dbPath = path.join(dir, 'darschyn-db.json');
    const original = fs.readFileSync(dbPath);

    const spy = vi.spyOn(fs, 'renameSync').mockImplementationOnce(() => {
      throw new Error('simulated rename failure');
    });
    expect(() => instance.importBackup(uploaded(instance.data))).toThrow('simulated rename failure');
    spy.mockRestore();
    expect(instance.data).toBe(oldData);
    expect(fs.readFileSync(dbPath)).toEqual(original);
    expect(fs.readdirSync(dir)).toEqual(['darschyn-db.json']);
  });

  it('keeps memory aligned with the already-renamed file when directory fsync fails late', async () => {
    const dir = temporary();
    vi.stubEnv('DARSCHYN_DATA_DIR', dir);
    vi.resetModules();
    const { LocalDatabase } = await import('../server/db/database');
    const instance = new LocalDatabase();
    instance.data = fixture();
    instance.save();
    const dbPath = path.join(dir, 'darschyn-db.json');
    let calls = 0;
    const realFsync = fs.fsyncSync;
    const spy = vi.spyOn(fs, 'fsyncSync').mockImplementation(fd => {
      calls += 1;
      if (calls === 2) throw new Error('simulated directory sync failure');
      return realFsync(fd);
    });
    expect(() => instance.importBackup(uploaded(instance.data))).toThrow('directory sync failure');
    spy.mockRestore();
    expect(instance.data.courses.map(x => x.id)).toEqual(['course', 'new-course']);
    expect(instance.data.studentPlans?.[0].selectedOfferingIds).toEqual(['off1']);
    expect(JSON.parse(fs.readFileSync(dbPath, 'utf8')).courses).toEqual(instance.data.courses);
  });

  it('does not export provider credentials or transient OTP state in admin backups', async () => {
    const dir = temporary();
    vi.stubEnv('DARSCHYN_DATA_DIR', dir);
    vi.resetModules();
    const { LocalDatabase } = await import('../server/db/database');
    const instance = new LocalDatabase();
    instance.data = fixture();
    const backup = instance.exportBackup();
    expect(backup.users[0].password).toBeUndefined();
    expect(backup.users[0].recoveryKey).toBeUndefined();
    expect(backup.smsSettings).toBeUndefined();
    expect(backup.studentPlanReceipts).toBeUndefined();
    expect(instance.data.studentPlanReceipts).toHaveLength(1);
    expect(backup.smsHistory).toEqual([]);
    expect(backup.otpChallenges).toEqual([]);
    expect(backup.captchaChallenges).toEqual([]);
    expect(instance.data.smsSettings).toMatchObject({ apiKey: 'secret-provider-key' });
  });
});

describe('Catalogue restore protects referenced curriculum versions',()=>{
  function versioned(){
    const current=fixture();
    Object.assign(current.curricula[0],{status:'active',version:'v1'});
    return current;
  }
  it('rejects removal, draft downgrade, version mutation and scope changes of a pinned chart',()=>{
    const current=versioned();
    current.studentProfiles[0].curriculumId='chart';
    const original=structuredClone(current);
    const alternate={...current.curricula[0],id:'alternate',version:'v2'};
    for(const charts of [
      [alternate],
      [{...current.curricula[0],status:'draft'},alternate],
      [{...current.curricula[0],version:'v2'}],
      [{...current.curricula[0],campusId:'other-campus'},alternate],
    ]){
      expect(()=>prepareCatalogRestore(current,{
        ...uploaded(current),curricula:charts,
        campuses:[...current.campuses,{...current.campuses[0],id:'other-campus'}],
        curriculumCourses:[],academicRules:[],
      })).toThrow(InvalidCatalogBackupError);
    }
    expect(current).toEqual(original);
    const next=prepareCatalogRestore(current,{...uploaded(current),curricula:[
      {...current.curricula[0],status:'archived'},alternate,
    ]});
    expect(next.studentProfiles[0].curriculumId).toBe('chart');
    expect(next.curricula[0].status).toBe('archived');
  });
  it('does not silently replace or make ambiguous an existing unique legacy chart',()=>{
    const current=versioned();
    const alternate={...current.curricula[0],id:'alternate',version:'v2'};
    for(const charts of [[alternate],[current.curricula[0],alternate]]){
      expect(()=>prepareCatalogRestore(current,{...uploaded(current),curricula:charts,curriculumCourses:[]}))
        .toThrow(InvalidCatalogBackupError);
    }
    expect(prepareCatalogRestore(current,uploaded(current)).studentProfiles).toBe(current.studentProfiles);
  });
  it('protects usable course choices in draft surveys from restoring an older catalogue',()=>{
    const current=fixture();
    Object.assign(current.curricula[0],{status:'draft',version:'draft-v1'});
    Object.assign(current.courses[0],{active:true});
    Object.assign(current.demandSurveys[0],{curriculumId:'chart',universityId:'u',campusId:'camp',
      degreeLevelId:'deg',entryYearIds:['entry'],trackIds:[],status:'DRAFT'});
    const original=structuredClone(current);
    const assignment=current.curriculumCourses[0];
    const otherTrack={id:'other-track',majorId:'major',name:'Synthetic alternate track',code:'ALT',active:true};
    for(const override of [
      {curriculumCourses:[]},
      {curriculumCourses:[{...assignment,active:false}]},
      {tracks:[otherTrack],curriculumCourses:[{...assignment,trackId:otherTrack.id}]},
      {courses:[{...current.courses[0],active:false}]},
    ]){
      expect(()=>prepareCatalogRestore(current,{...uploaded(current),courses:current.courses,...override}))
        .toThrow(InvalidCatalogBackupError);
    }
    expect(current).toEqual(original);

    const exact={...uploaded(current),courses:current.courses};
    const safe=prepareCatalogRestore(current,{...exact,curriculumCourses:[{...assignment,id:'same-scope-restored'}]});
    expect(safe.demandSurveys).toBe(current.demandSurveys);
    expect(safe.demandResponses).toBe(current.demandResponses);
    expect(safe.curriculumCourses[0].id).toBe('same-scope-restored');
  });

  it('allows catalogue repair without forcing already unavailable draft choices to be valid first',()=>{
    const current=fixture();
    Object.assign(current.curricula[0],{status:'draft',version:'draft-v1'});
    Object.assign(current.courses[0],{active:true});
    Object.assign(current.demandSurveys[0],{curriculumId:'chart',universityId:'u',campusId:'camp',
      degreeLevelId:'deg',entryYearIds:['entry'],trackIds:[],status:'DRAFT'});
    current.curriculumCourses=[];
    const candidate=prepareCatalogRestore(current,{...uploaded(current),courses:current.courses,
      curriculumCourses:[{id:'restored',curriculumId:'chart',courseId:'course',active:true}]});
    expect(candidate.curriculumCourses.map(link=>link.id)).toEqual(['restored']);
    expect(candidate.demandSurveys).toBe(current.demandSurveys);
  });

  it('preserves survey-linked chart identity and rejects archiving an open survey chart',()=>{
    const current=versioned();
    Object.assign(current.demandSurveys[0],{curriculumId:'chart',universityId:'u',campusId:'camp',
      degreeLevelId:'deg',entryYearIds:['entry'],status:'OPEN'});
    // Isolate survey protection from student version checks.
    current.studentProfiles=[];
    const alternate={...current.curricula[0],id:'alternate',version:'v2'};
    for(const charts of [[alternate],[{...current.curricula[0],status:'archived'}],[{...current.curricula[0],version:'v2'}]]){
      expect(()=>prepareCatalogRestore(current,{...uploaded(current),curricula:charts,curriculumCourses:[]}))
        .toThrow(InvalidCatalogBackupError);
    }
    current.demandSurveys[0].status='CLOSED';
    expect(prepareCatalogRestore(current,{...uploaded(current),curricula:[{...current.curricula[0],status:'archived'}]}).demandSurveys)
      .toBe(current.demandSurveys);
  });
});

describe('Catalogue restore preserves survey-bound cohort availability',()=>{
  function boundSurvey(status: DatabaseSchema['demandSurveys'][number]['status']) {
    const current=fixture();
    current.entryYears=[
      {id:'entry',year:1403,active:true},
      {id:'unrelated-entry',year:1404,active:true},
    ];
    Object.assign(current.curricula[0],{status:status==='DRAFT'?'draft':'active',version:'v1'});
    Object.assign(current.courses[0],{active:true});
    Object.assign(current.demandSurveys[0],{curriculumId:'chart',universityId:'u',campusId:'camp',
      degreeLevelId:'deg',entryYearIds:['entry'],trackIds:[],status});
    return current;
  }
  function changeYear(current: DatabaseSchema,id:string,active:boolean){
    return {...uploaded(current),courses:current.courses,entryYears:current.entryYears.map(year=>
      year.id===id?{...year,active}:year)};
  }

  it('rejects a draft cohort deactivation before changing any catalogue or survey state',()=>{
    const current=boundSurvey('DRAFT');
    const before=structuredClone(current);
    expect(()=>prepareCatalogRestore(current,changeYear(current,'entry',false)))
      .toThrow(InvalidCatalogBackupError);
    expect(current).toEqual(before);
  });

  it('lets an authenticated student continue to see the open survey after a rejected root restore',async()=>{
    const dir=temporary();
    vi.stubEnv('DARSCHYN_DATA_DIR',dir);
    vi.stubEnv('ROOT_OWNER_MOBILE','09999999999');
    vi.stubEnv('JWT_SECRET','test-only-catalog-restore-synthetic-session-key');
    vi.resetModules();
    const {db}=await import('../server/db/database');
    const {adminRouter}=await import('../server/routes/admin');
    const {demandRouter}=await import('../server/routes/demand');
    const {generateToken}=await import('../server/middleware/auth');
    const current=boundSurvey('OPEN');
    // This student has not already submitted a response; visibility requires a live cohort.
    current.demandResponses=[];
    current.users.push({id:'usr-super',name:'Synthetic root',mobile:'09999999999',
      roles:['super-admin'],createdAt:new Date(0).toISOString()});
    db.data=current;
    db.save();
    const dbPath=path.join(dir,'darschyn-db.json');
    const original=fs.readFileSync(dbPath);
    const app=express();
    app.use(express.json());
    app.use('/api/admin',adminRouter);
    app.use('/api/demand',demandRouter);
    const studentAuth='Bearer '+generateToken(current.users[0]);
    const rootAuth='Bearer '+generateToken(current.users[1]);
    const list=()=>request(app).get('/api/demand/surveys').set('Authorization',studentAuth);
    const before=await list();
    expect(before.status).toBe(200);
    expect(before.body.data).toMatchObject([{id:'survey',canRespond:true}]);
    const restore=await request(app).post('/api/admin/restore').set('Authorization',rootAuth)
      .send(changeYear(current,'entry',false));
    expect(restore.status).toBe(400);
    expect(restore.body.success).toBe(false);
    expect(db.data).toBe(current);
    expect(fs.readFileSync(dbPath)).toEqual(original);
    const after=await list();
    expect(after.status).toBe(200);
    expect(after.body.data).toEqual(before.body.data);
  });

  it('allows deactivating an unrelated year and repairing an already inactive bound year',()=>{
    const current=boundSurvey('OPEN');
    const unrelated=prepareCatalogRestore(current,changeYear(current,'unrelated-entry',false));
    expect(unrelated.entryYears.map(year=>year.active)).toEqual([true,false]);
    expect(unrelated.demandSurveys).toBe(current.demandSurveys);
    current.entryYears[0].active=false;
    const repaired=prepareCatalogRestore(current,changeYear(current,'entry',true));
    expect(repaired.entryYears[0].active).toBe(true);
    expect(repaired.demandSurveys).toBe(current.demandSurveys);
    expect(repaired.demandResponses).toBe(current.demandResponses);
  });

  it.each(['CLOSED','ARCHIVED'] as const)('preserves %s history without freezing the cohort activity flag',status=>{
    const current=boundSurvey(status);
    const next=prepareCatalogRestore(current,changeYear(current,'entry',false));
    expect(next.entryYears[0].active).toBe(false);
    expect(next.demandSurveys).toBe(current.demandSurveys);
    expect(next.demandResponses).toBe(current.demandResponses);
  });
});

describe('Catalogue restore preserves published chart content',()=>{
  function published(status:'active'|'archived'){
    const current=fixture();
    current.studentProfiles=[];
    current.demandSurveys=[];
    Object.assign(current.curricula[0],{status,version:'v1'});
    Object.assign(current.curriculumCourses[0],{classification:'MAJOR_REQUIRED',suggestedSemester:2,active:true,trackId:null});
    current.academicRules.push({id:'protected-rule',curriculumId:'chart',targetCourseId:'course',
      relationshipType:'COREQUISITE',expression:{type:'COURSE',courseId:'course'}});
    return current;
  }
  it.each(['active','archived'] as const)('rejects membership, classification, semester, and rule changes for %s charts',status=>{
    const current=published(status);
    const original=structuredClone(current);
    const row=current.curriculumCourses[0],rule=current.academicRules[0];
    for(const changes of [
      {curriculumCourses:[]},
      {curriculumCourses:[{...row,suggestedSemester:5}]},
      {curriculumCourses:[{...row,classification:'MAJOR_ELECTIVE'}]},
      {curriculumCourses:[{...row,active:false}]},
      {curriculumCourses:[row,{...row,id:'added-row'}]},
      {academicRules:[]},
      {academicRules:[{...rule,relationshipType:'PREREQUISITE'}]},
      {academicRules:[rule,{...rule,id:'added-rule'}]},
    ]){
      expect(()=>prepareCatalogRestore(current,{...uploaded(current),...changes})).toThrow(InvalidCatalogBackupError);
    }
    expect(current).toEqual(original);
  });
  it('preserves unreferenced published identity even when no students or surveys exist',()=>{
    const current=published('archived');
    const chart=current.curricula[0];
    for(const charts of [[{...chart,id:'replacement'}],[{...chart,status:'draft'}],[{...chart,version:'v2'}]]){
      expect(()=>prepareCatalogRestore(current,{...uploaded(current),curricula:charts,
        curriculumCourses:[],academicRules:[]})).toThrow(InvalidCatalogBackupError);
    }
  });
  it('accepts reordered rows and independent changes to draft assignments',()=>{
    const current=published('active');
    current.curricula.push({...current.curricula[0],id:'draft',version:'v2',status:'draft'});
    current.curriculumCourses.push({...current.curriculumCourses[0],id:'published-second',suggestedSemester:3},
      {...current.curriculumCourses[0],id:'draft-row',curriculumId:'draft'});
    const incoming=uploaded(current);
    incoming.curriculumCourses.reverse();
    incoming.curriculumCourses.find(row=>row.id==='draft-row')!.suggestedSemester=7;
    const restored=prepareCatalogRestore(current,incoming);
    expect(restored.curriculumCourses.find(row=>row.id==='draft-row')?.suggestedSemester).toBe(7);
    expect(restored.curriculumCourses.find(row=>row.id==='cc1')?.suggestedSemester).toBe(2);
  });
});

describe('Catalogue restore protects shared academic course fields',()=>{
  it('rejects indirect changes to published course definitions but permits descriptive and unrelated edits',()=>{
    const current=fixture();
    Object.assign(current.curricula[0],{status:'active',version:'v1'});
    Object.assign(current.courses[0],{code:'SYN-CODE',name:'Synthetic course',units:3,practicalUnits:0,
      category:'تخصصی',active:true,isExtraUnit:false});
    const course=current.courses[0];
    const original=structuredClone(current);
    for(const changes of [{units:4},{practicalUnits:1},{category:'عمومی'},{active:false},{isExtraUnit:true},
      {code:'DIFFERENT'},{alternateCodes:['new-alias']}]){
      expect(()=>prepareCatalogRestore(current,{...uploaded(current),courses:[{...course,...changes}]}))
        .toThrow(InvalidCatalogBackupError);
    }
    const result=prepareCatalogRestore(current,{...uploaded(current),courses:[
      {...course,name:'Corrected title',description:'Corrected description'},{id:'independent-course',units:5},
    ]});
    expect(result.courses[0].name).toBe('Corrected title');
    expect(current).toEqual(original);
  });
});

describe('Catalogue restore protects track scope and historical references',()=>{
  function scoped(){
    const current=fixture();
    const track={id:'protected-track',majorId:'major',code:'SYN-TRACK',name:'Synthetic track',active:true};
    current.tracks.push(track);
    current.majors.push({...current.majors[0],id:'other-major'});
    return {current,track};
  }
  it.each(['assignment','rule','student','survey','course-code'] as const)('protects a track referenced by %s',kind=>{
    const {current,track}=scoped();
    if(kind==='assignment')current.curriculumCourses[0].trackId=track.id;
    if(kind==='rule')current.academicRules.push({id:'track-rule',curriculumId:'chart',targetCourseId:'course',
      trackId:track.id,relationshipType:'COREQUISITE',expression:{type:'COURSE',courseId:'course'}});
    if(kind==='student')current.studentProfiles[0].desiredTrackIds=[track.id];
    if(kind==='survey')current.demandSurveys[0].trackIds=[track.id];
    if(kind==='course-code')current.courses[0].courseCodes=[{code:'SCOPED',trackId:track.id}];
    const original=structuredClone(current);
    const incoming={...uploaded(current),courses:structuredClone(current.courses)};
    for(const tracks of [[],[{...track,majorId:'other-major'}],[{...track,active:false}],[{...track,code:'CHANGED'}]]){
      expect(()=>prepareCatalogRestore(current,{...incoming,tracks})).toThrow(InvalidCatalogBackupError);
    }
    const restored=prepareCatalogRestore(current,{...incoming,tracks:[{...track,name:'Corrected title'}]});
    expect(restored.tracks[0].name).toBe('Corrected title');
    expect(current).toEqual(original);
  });
  it('rejects new assignments and rules for missing or foreign-major tracks',()=>{
    const {current,track}=scoped();
    const foreign={...track,id:'foreign-track',majorId:'other-major'};
    const incoming={...uploaded(current),tracks:[track,foreign]};
    for(const trackId of ['missing-track',foreign.id]){
      expect(()=>prepareCatalogRestore(current,{...incoming,curriculumCourses:[{...current.curriculumCourses[0],trackId}]}))
        .toThrow(InvalidCatalogBackupError);
      expect(()=>prepareCatalogRestore(current,{...incoming,academicRules:[{id:'foreign-rule',curriculumId:'chart',
        targetCourseId:'course',relationshipType:'COREQUISITE',trackId,expression:{type:'COURSE',courseId:'course'}}]}))
        .toThrow(InvalidCatalogBackupError);
    }
  });
  it('allows replacing an unrelated unused track',()=>{
    const {current}=scoped();
    expect(prepareCatalogRestore(current,{...uploaded(current),tracks:[]}).tracks).toEqual([]);
  });
});
