import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { db } from '../server/db/database';
import { importsRouter } from '../server/routes/imports';
import { generateToken } from '../server/middleware/auth';

const app = express();
app.use(express.json({ limit: '2mb' }));
app.use('/api/imports', importsRouter);

const madeBatchIds: string[] = [];
const testAdminId = 'test-import-staging-root';
let authHeader = '';
let campusId = '';
let termId = '';
let code = '';
let courseName = '';
let activeCourseId = '';

beforeAll(async () => {
  await db.init(true);
  // Never depend on an environment-created production root account.
  // The isolated fixture has the necessary capability and is cleaned up below.
  const fixture = {
    id: testAdminId,
    name: 'مدیر مصنوعی بررسی واردات',
    mobile: '09000000771',
    roles: ['admin'] as ['admin'],
    permissions: ['admin.panel.access', 'offering.manage'],
    createdAt: new Date().toISOString(),
  };
  db.data.users = db.users.filter(user => user.id !== testAdminId);
  db.users.push({ ...fixture, roles: ['admin'] });
  authHeader = 'Bearer ' + generateToken(fixture);
  const course = db.courses.find(item => item.active);
  if (!course || !db.campuses[0] || !db.academicTerms[0]) {
    throw new Error('Synthetic academic fixtures missing');
  }
  code = course.code;
  courseName = course.name;
  activeCourseId = course.id;
  campusId = db.campuses[0].id;
  termId = db.academicTerms[0].id;
});

afterAll(() => {
  db.data.users = db.users.filter(user => user.id !== testAdminId);
  db.data.importBatches = db.data.importBatches.filter(batch => !madeBatchIds.includes(batch.id));
  db.data.importRecords = db.data.importRecords.filter(record => !madeBatchIds.includes(record.batchId));
  db.data.auditLogs = db.auditLogs.filter(log => !(log.adminId === testAdminId && log.action === 'IMPORT_COURSE_MAPPING_REVIEW'));
  db.save();
});

describe('authenticated import preview can never publish offerings', () => {
  it('requires a real signed-in user', async () => {
    const response = await request(app).post('/api/imports/process').send({
      payload: { records: [{ courseCode: 'X' }] },
      campusId, termId,
    });
    expect(response.status).toBe(401);
  });

  it('accepts the object the UI submits, stores a review batch, not global offerings', async () => {
    const before = db.courseOfferings.map(o => o.id);
    const payload = { schemaVersion: '1.0', records: [{
      courseCode: code, courseName, group: '91',
      instructor: 'مدرس آزمایشی', day: 'شنبه',
      startTime: '08:00', endTime: '10:00',
      capacity: 30, availableCapacity: 9,
    }] };
    const response = await request(app).post('/api/imports/process')
      .set('Authorization', authHeader).send({ payload, termId, campusId });
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.requiresReview).toBe(true);
    expect(response.body.data.createdOfferingsCount).toBe(0);
    expect(response.body.data.batch.rawJson).toBeUndefined();
    madeBatchIds.push(response.body.data.batch.id);
    expect(db.courseOfferings.map(o => o.id)).toEqual(before);
    expect(db.importRecords.some(record => record.batchId === response.body.data.batch.id)).toBe(true);
  });

  it('requires an explicit term and campus for a recoverable student upload', async () => {
    const student:import('../src/types').User={id:'synthetic-import-scope',
      name:'Synthetic student',mobile:'09000000773',roles:['student'],createdAt:new Date().toISOString()};
    const previousUsers=db.users,previousProfiles=db.studentProfiles;
    const before=db.importBatches.length;
    const studentToken='Bearer '+generateToken(student);
    const requestId=randomUUID();
    db.data.users=[...previousUsers,student];
    db.data.studentProfiles=[...previousProfiles,{userId:student.id,universityId:db.campuses[0].universityId,
      campusId,degreeLevelId:'synthetic-degree',majorId:'synthetic-major',entryYearId:'synthetic-year',
      isTrackSelected:false,desiredTrackIds:[],currentTermId:termId,updatedAt:new Date().toISOString()}];
    try{
      const payload={records:[{courseCode:code,courseName,group:'75'}]};
      const implicit=await request(app).post('/api/imports/process').set('Authorization',studentToken)
        .send({payload,requestId});
      if(implicit.status===200)madeBatchIds.push(implicit.body.data.batch.id);
      expect(implicit.status).toBe(400);
      expect(db.importBatches).toHaveLength(before);
      const studentProfile=db.studentProfiles.find(p=>p.userId===student.id)!;
      studentProfile.currentTermId=null;
      const lostContext=await request(app).post('/api/imports/process').set('Authorization',studentToken)
        .send({payload,requestId,termId,campusId});
      if(lostContext.status===200)madeBatchIds.push(lostContext.body.data.batch.id);
      expect(lostContext.status).toBe(403);
      expect(db.importBatches).toHaveLength(before);
      studentProfile.currentTermId=termId;
      const pinned=await request(app).post('/api/imports/process').set('Authorization',studentToken)
        .send({payload,requestId,termId,campusId});
      if(pinned.status===200)madeBatchIds.push(pinned.body.data.batch.id);
      expect(pinned.status).toBe(200);
      expect(pinned.body.data.batch.termId).toBe(termId);
    }finally{db.data.users=previousUsers;db.data.studentProfiles=previousProfiles;}
  });

  it('looks up only the signed-in uploader operation and refuses a duplicated stage', async () => {
    const requestId = randomUUID();
    const before = [...db.courseOfferings];
    const payload = {payload:{records:[{courseCode:code,courseName,group:'71'}]},termId,campusId,requestId};
    const endpoint = '/api/imports/operations/' + requestId;
    const beforeStage=await request(app).get(endpoint).set('Authorization',authHeader);
    expect(beforeStage.body.data).toEqual({requestId,outcome:'NOT_OBSERVED'});
    const staged=await request(app).post('/api/imports/process').set('Authorization',authHeader).send(payload);
    if(staged.status===200) madeBatchIds.push(staged.body.data.batch.id);
    expect(staged.status).toBe(200);
    expect(staged.body.data.requestId).toBe(requestId);
    const duplicate=await request(app).post('/api/imports/process').set('Authorization',authHeader)
      .send({...payload,payload:{records:[{courseCode:code,courseName,group:'different'}]}});
    if(duplicate.status===200) madeBatchIds.push(duplicate.body.data.batch.id);
    expect(duplicate.status).toBe(409);
    const observed=await request(app).get(endpoint).set('Authorization',authHeader);
    expect(observed.headers['cache-control']).toContain('no-store');
    expect(observed.body.data).toMatchObject({outcome:'STAGED',requestId,review:{
      batch:{id:staged.body.data.batch.id},records:[{rawData:{group:'71'}}],requiresReview:true,createdOfferingsCount:0,
    }});
    const other={id:'synthetic-import-other',name:'Synthetic reviewer',mobile:'09000000772',
      roles:['admin'] as ['admin'],permissions:['offering.manage'],createdAt:new Date().toISOString()};
    db.users.push(other);
    try{
      const denied=await request(app).get(endpoint).set('Authorization','Bearer '+generateToken(other));
      expect(denied.body.data).toEqual({requestId,outcome:'NOT_OBSERVED'});
    }finally{db.data.users=db.users.filter(user=>user.id!==other.id);}
    expect(db.courseOfferings).toEqual(before);
  });

  it.skipIf(process.platform==='win32')('keeps an uncertain but already-visible review batch after late filesystem failure', async () => {
    const requestId=randomUUID(),oldBatches=db.importBatches.length;
    const payload = {payload:{records:[{courseCode:code,courseName,group:'72'}]},termId,campusId,requestId};
    const rename=vi.spyOn(fs,'renameSync'),realSync=fs.fsyncSync;
    const fail=vi.spyOn(fs,'fsyncSync').mockImplementation(fd=>{
      if(fs.fstatSync(fd).isDirectory())throw Error('Synthetic directory sync');
      return realSync(fd);
    });
    let staged;
    try{staged=await request(app).post('/api/imports/process').set('Authorization',authHeader).send(payload);}
    finally{fail.mockRestore();}
    const target=rename.mock.calls[0]?.[1];rename.mockRestore();
    const batch=db.importBatches.find(item=>item.userId===testAdminId&&!madeBatchIds.includes(item.id));
    if(batch)madeBatchIds.push(batch.id);
    expect(staged.status).toBe(503);
    expect(staged.body.data).toBeUndefined();
    expect(db.importBatches).toHaveLength(oldBatches+1);
    expect(JSON.parse(fs.readFileSync(target!,'utf8')).importBatches).toEqual(db.importBatches);
    const observed=await request(app).get('/api/imports/operations/'+requestId).set('Authorization',authHeader);
    expect(observed.body.data.review.batch.id).toBe(batch?.id);
    expect(observed.body.data.review.records).toHaveLength(1);
    expect((await request(app).post('/api/imports/process').set('Authorization',authHeader).send(payload)).status).toBe(409);
  });

  it('keeps quoted delimiters and line breaks in their source import fields', async () => {
    const before = db.courseOfferings.map(o => o.id);
    const header = ['code','course name','group','instructor','day','start','end','capacity'];
    const instructor = 'مدرس نمونه, گروه "الف"\nدانشکده';
    for (const delimiter of [',', ';', '\t']) {
      const field = (value: string) => '"' + value.replaceAll('"', '""') + '"';
      const payload = '\uFEFF' + header.map(field).join(delimiter) + '\r\n' +
        [code, courseName, '91', instructor, 'شنبه', '۰۸:۰۰', '۱۰:۰۰', '۳۰']
          .map(field).join(delimiter);
      const response = await request(app).post('/api/imports/process')
        .set('Authorization', authHeader).send({ payload, termId, campusId });
      expect(response.status).toBe(200);
      madeBatchIds.push(response.body.data.batch.id);
      expect(response.body.data.records).toHaveLength(1);
      expect(response.body.data.records[0].rawData).toMatchObject({
        courseCode: code, courseName, group: '91', instructor, day: 'شنبه',
        startTime: '۰۸:۰۰', endTime: '۱۰:۰۰', capacity: 30,
      });
      expect(response.body.data.requiresReview).toBe(true);
      expect(response.body.data.createdOfferingsCount).toBe(0);
    }
    expect(db.courseOfferings.map(o => o.id)).toEqual(before);
  });

  it('stages the first headerless row and refuses duplicate headings without publishing', async () => {
    const beforeOfferings = [...db.courseOfferings];
    const title = 'برنامه‌نویسی پیشرفته';
    const payload = [
      [code,title,'01','مدرس نمونه','شنبه','۰۸:۰۰ - ۱۰:۰۰','30'].join('\t'),
      ['',title,'02','مدرس نمونه','یکشنبه','۰۹:۰۰ - ۱۱:۰۰','30'].join('\t'),
    ].join('\r\n');
    const response = await request(app).post('/api/imports/process')
      .set('Authorization', authHeader).send({ payload, termId, campusId });
    if (response.status === 200) madeBatchIds.push(response.body.data.batch.id);
    expect(response.status).toBe(200);
    expect(response.body.data.records.map((record: { rawData: unknown }) => record.rawData)).toEqual([
      expect.objectContaining({ courseCode: code, courseName: title, group: '01', startTime: '۰۸:۰۰' }),
      expect.objectContaining({ courseCode: '', courseName: title, group: '02', startTime: '۰۹:۰۰' }),
    ]);
    expect(response.body.data.requiresReview).toBe(true);
    expect(response.body.data.createdOfferingsCount).toBe(0);
    const beforeBatches = [...db.importBatches];
    const beforeRecords = [...db.importRecords];
    const ambiguous = await request(app).post('/api/imports/process')
      .set('Authorization', authHeader).send({
        payload: 'code,course code,name\n' + [code,'WRONG',courseName].join(','), termId, campusId,
      });
    if (ambiguous.status === 200) madeBatchIds.push(ambiguous.body.data.batch.id);
    expect(ambiguous.status).toBe(400);
    expect(db.importBatches).toEqual(beforeBatches);
    expect(db.importRecords).toEqual(beforeRecords);
    expect(db.courseOfferings).toEqual(beforeOfferings);
  });

  it.each(['', '\uFEFF', '\r\n'])('keeps a blank code in the first staged TSV row with prefix %j', async prefix => {
    const beforeOfferings = [...db.courseOfferings];
    const title = 'عنوان مصنوعی بدون کد';
    const payload = prefix + [
      ['',title,'07','مدرس نمونه','شنبه','۰۸:۰۰ - ۱۰:۰۰','30',''].join('\t'),
      [code,courseName,'08','مدرس نمونه','یکشنبه','۰۹:۰۰ - ۱۱:۰۰','35','12'].join('\t'),
    ].join('\r\n');
    const response = await request(app).post('/api/imports/process')
      .set('Authorization', authHeader).send({ payload, termId, campusId });
    if (response.status === 200) madeBatchIds.push(response.body.data.batch.id);
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      createdOfferingsCount: 0, requiresReview: true, summary: { total: 2, review: 1, matched: 1, invalid: 0 },
    });
    const batch = response.body.data.batch.id;
    const review = await request(app).get('/api/imports/batches/' + batch).set('Authorization', authHeader);
    expect(review.status).toBe(200);
    expect(review.body.data.records.map((record: { rawData: unknown; status: string }) =>
      [record.status, record.rawData])).toEqual([
      ['NEEDS_REVIEW', expect.objectContaining({ courseCode: '', courseName: title, group: '07',
        day: 'شنبه', startTime: '۰۸:۰۰', endTime: '۱۰:۰۰', capacity: 30 })],
      ['MATCHED', expect.objectContaining({ courseCode: code, courseName, group: '08',
        capacity: 35, availableCapacity: 12 })],
    ]);
    expect(db.courseOfferings).toEqual(beforeOfferings);
  });

  it('stages ambiguous timetable cells for review instead of matching the first session', async () => {
    const before = [...db.courseOfferings];
    const payload = [
      'code,name,group,instructor,day,time,capacity',
      [code,courseName,'01','مدرس نمونه','شنبه','۰۸:۰۰ - ۱۰:۰۰ / ۱۲:۰۰ - ۱۴:۰۰','30'].join(','),
      [code,courseName,'02','مدرس نمونه','شنبه','۰۸:۰۰ - ۱۰:۰۰ (موقت)','30'].join(','),
      [code,courseName,'03','مدرس نمونه','شنبه','۰۸:۰۰ — ۱۰:۰۰','30'].join(','),
    ].join('\n');
    const response = await request(app).post('/api/imports/process')
      .set('Authorization', authHeader).send({ payload, termId, campusId });
    expect(response.status).toBe(200);
    madeBatchIds.push(response.body.data.batch.id);
    expect(response.body.data.records.map((record: { status: string }) => record.status))
      .toEqual(['NEEDS_REVIEW', 'NEEDS_REVIEW', 'MATCHED']);
    for (const record of response.body.data.records.slice(0, 2)) {
      expect(record.rawData).toMatchObject({ startTime: '', endTime: '' });
    }
    expect(response.body.data.records[2].rawData).toMatchObject({
      startTime: '۰۸:۰۰', endTime: '۱۰:۰۰',
    });
    expect(response.body.data.createdOfferingsCount).toBe(0);
    expect(db.courseOfferings).toEqual(before);
  });

  it('rejects malformed delimited files without staging their valid prefix', async () => {
    const goodPrefix = 'code,name,group,instructor,day,start,end,capacity\n' +
      [code,courseName,'01','مدرس نمونه','شنبه','08:00','10:00','30'].join(',');
    const beforeBatches = [...db.importBatches];
    const beforeRecords = [...db.importRecords];
    for (const badRow of ['"unclosed,course', '"value"x,course']) {
      const response = await request(app).post('/api/imports/process')
        .set('Authorization', authHeader).send({ payload: goodPrefix + '\n' + badRow, termId, campusId });
      if (response.status === 200) madeBatchIds.push(response.body.data.batch.id);
      expect(response.status).toBe(400);
      expect(db.importBatches).toEqual(beforeBatches);
      expect(db.importRecords).toEqual(beforeRecords);
    }
  });

  it('rolls back unsaved import records and never exposes persistence paths', async () => {
    const marker = 'SYNTHETIC_PRIVATE_PATH:/etc/darschyn/runtime.env';
    const beforeBatches = [...db.importBatches];
    const beforeRecords = [...db.importRecords];
    const beforeOfferings = [...db.courseOfferings];
    const spy = vi.spyOn(db, 'save').mockImplementationOnce(() => {
      throw new Error(marker);
    });
    try {
      const response = await request(app).post('/api/imports/process')
        .set('Authorization', authHeader).send({
          payload: { records: [{
            courseCode: code, courseName, group: '91',
            instructor: 'مدرس ساختگی', day: 'شنبه', startTime: '08:00',
            endTime: '10:00', capacity: 20,
          }] },
          termId, campusId,
        });
      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
      expect(JSON.stringify(response.body)).not.toContain(marker);
      expect(response.body.error).toContain('ذخیره');
      expect(db.importBatches).toEqual(beforeBatches);
      expect(db.importRecords).toEqual(beforeRecords);
      expect(db.courseOfferings).toEqual(beforeOfferings);
    } finally {
      spy.mockRestore();
    }
  });

  it('reviews course matches with an audit trail, never publishing an offering', async () => {
    const upload = await request(app).post('/api/imports/process')
      .set('Authorization', authHeader).send({
        payload: { records: [{ courseCode: code, courseName, group: '51',
          instructor: 'مدرس ساختگی', day: 'شنبه', startTime: '09:00',
          endTime: '11:00', capacity: 25 }] },
        termId, campusId,
      });
    expect(upload.status).toBe(200);
    const batchId = upload.body.data.batch.id;
    const recordId = upload.body.data.records[0].id;
    madeBatchIds.push(batchId);
    const initialOfferings = db.courseOfferings.map(o => o.id);
    const beforeAudit = db.auditLogs.length;
    const endpoint = `/api/imports/batches/${batchId}/records/${recordId}/review`;
    const missingReason = await request(app).put(endpoint)
      .set('Authorization', authHeader).send({
        action: 'CONFIRM_MATCH', courseId: activeCourseId, reason: 'x',
      });
    expect(missingReason.status).toBe(400);
    const confirmed = await request(app).put(endpoint)
      .set('Authorization', authHeader).send({
        action: 'CONFIRM_MATCH', courseId: activeCourseId,
        reason: 'شناسه و نام درس در کاتالوگ با نمونه بررسی شد.',
      });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.data.reviewDecision).toBe('COURSE_MATCH_CONFIRMED');
    expect(confirmed.body.publicationStatus).toBe('NOT_PUBLISHED');
    expect(db.courseOfferings.map(o => o.id)).toEqual(initialOfferings);
    expect(db.auditLogs.length).toBe(beforeAudit + 1);
    expect(db.auditLogs.at(-1)?.entityId).toBe(recordId);
    const denied = await request(app).put(endpoint)
      .set('Authorization', authHeader).send({
        action: 'CONFIRM_MATCH', courseId: 'unknown-course',
        reason: 'شناسه درس در کاتالوگ وجود ندارد و قابل انتخاب نیست.',
      });
    expect(denied.status).toBe(400);
    const rejected = await request(app).put(endpoint)
      .set('Authorization', authHeader).send({
        action: 'REJECT_MATCH', reason: 'نام و کد این رکورد با اسناد معتبر تطابق ندارند.',
      });
    expect(rejected.status).toBe(200);
    expect(rejected.body.data.reviewDecision).toBe('REJECTED');
    expect(rejected.body.data.matchedCourseId).toBeNull();
    expect(db.courseOfferings.map(o => o.id)).toEqual(initialOfferings);
  });

  it('never exposes a legacy raw source blob in import batch lists or details', async () => {
    const batchId = 'legacy-private-import-' + Date.now();
    madeBatchIds.push(batchId);
    db.importBatches.push({
      id: batchId,
      userId: testAdminId,
      termId,
      source: 'extension',
      schemaVersion: '1.0',
      totalRecords: 0,
      matchedRecords: 0,
      reviewRecords: 0,
      invalidRecords: 0,
      rawJson: '{"privateStudentField":"DO_NOT_DISCLOSE"}',
      createdAt: new Date().toISOString(),
    });
    db.save();
    const list = await request(app).get('/api/imports/batches')
      .set('Authorization', authHeader);
    expect(list.status).toBe(200);
    expect(list.body.data.find((item: { id: string }) => item.id === batchId)?.rawJson).toBeUndefined();
    expect(list.headers['cache-control']).toContain('no-store');

    const detail = await request(app).get(`/api/imports/batches/${batchId}`)
      .set('Authorization', authHeader);
    expect(detail.status).toBe(200);
    expect(detail.body.data.batch.rawJson).toBeUndefined();
    expect(detail.headers['cache-control']).toContain('no-store');
    expect(db.importBatches.find(batch => batch.id === batchId)?.rawJson).toContain('DO_NOT_DISCLOSE');
  });

  it('refuses to treat arbitrary campus IDs as a valid imported term context', async () => {
    const response = await request(app).post('/api/imports/process')
      .set('Authorization', authHeader)
      .send({ payload: { records: [{ courseCode: code, courseName }] },
        termId, campusId: 'unknown-campus' });
    expect(response.status).toBe(400);
  });
});

it('keeps mapping and audit together on early and late persistence failures without publishing an offering',async()=>{
 const upload=await request(app).post('/api/imports/process').set('Authorization',authHeader).send({
  payload:{schemaVersion:'1.0',records:[{courseCode:code,courseName,group:'93'}]},termId,campusId
 });
 expect(upload.status).toBe(200);
 const batchId=upload.body.data.batch.id,recordId=upload.body.data.records[0].id;
 madeBatchIds.push(batchId);
 const endpoint='/api/imports/batches/'+batchId+'/records/'+recordId+'/review';
 const submit=()=>request(app).put(endpoint).set('Authorization',authHeader).send({action:'CONFIRM_MATCH',courseId:activeCourseId,reason:'Synthetic mapping confirmation for test only'});
 const original=structuredClone(db.importRecords.find(row=>row.id===recordId)),auditLength=db.auditLogs.length,offerings=structuredClone(db.courseOfferings);
 const sensitive='synthetic-private-disk-detail';
 const spy=vi.spyOn(db,'save');
 try{
  spy.mockImplementationOnce(()=>{throw Error(sensitive);});
  const early=await submit();expect(early.status).toBe(503);expect(JSON.stringify(early.body)).not.toContain(sensitive);
  expect(db.importRecords.find(row=>row.id===recordId)).toEqual(original);expect(db.auditLogs).toHaveLength(auditLength);
  spy.mockImplementationOnce(onReplaced=>{onReplaced?.();throw Error(sensitive);});
  const late=await submit();expect(late.status).toBe(503);expect(JSON.stringify(late.body)).not.toContain(sensitive);
  expect(db.importRecords.find(row=>row.id===recordId)).toMatchObject({reviewDecision:'COURSE_MATCH_CONFIRMED',matchedCourseId:activeCourseId});
  expect(db.auditLogs).toHaveLength(auditLength+1);expect(db.auditLogs.at(-1)?.entityId).toBe(recordId);
  const observed=await request(app).get('/api/imports/batches/'+batchId).set('Authorization',authHeader);
  expect(observed.status).toBe(200);expect(observed.body.data.records.find((row:{id:string})=>row.id===recordId)).toMatchObject({reviewDecision:'COURSE_MATCH_CONFIRMED'});
  expect(db.courseOfferings).toEqual(offerings);
 }finally{spy.mockRestore();}
});
