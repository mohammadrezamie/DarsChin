import {beforeAll,beforeEach,afterEach,describe,expect,it} from 'vitest';
import express from 'express';
import request from 'supertest';
import {db,type DatabaseSchema} from '../server/db/database';
import {demandRouter} from '../server/routes/demand';
import {generateToken} from '../server/middleware/auth';
import type {DemandSurvey,DemandResponse,User} from '../src/types';

const app=express();app.use(express.json());app.use('/api/demand',demandRouter);
let original:DatabaseSchema,auth='',foreignAuth='',surveyId='test-summary-only-scope';
let courseId='';
beforeAll(async()=>{await db.init(true);});
beforeEach(()=>{
  original=db.data;db.data=structuredClone(original);
  const c=db.courses.find(course=>course.active)!;
  const campus=db.campuses.find(item=>item.active)!;
  const major=db.majors.find(item=>item.active)!;
  const year=db.entryYears.find(item=>item.active)!;
  if(!c||!campus||!major||!year)throw Error('Missing synthetic fixtures');
  courseId=c.id;
  const now=new Date().toISOString();
  const chart=db.curricula.find(item=>item.campusId===campus.id&&item.majorId===major.id&&item.entryYearId===year.id);
  const survey:DemandSurvey={
    id:surveyId,title:'نیازسنجی فقط آمار',description:'',targetTermId:'t',
    universityId:campus.universityId,campusId:campus.id,degreeLevelId:major.degreeLevelId,
    majorId:major.id,curriculumId:chart?.id,entryYearIds:[year.id],trackIds:[],
    courseIds:[courseId],recommendedMinimumByCourse:{[courseId]:2},status:'OPEN',
    createdBy:'summary-manager',createdAt:now,updatedAt:now,
  };
  const answer:DemandResponse={
    id:'summary-answer',surveyId,userId:'summary-student',studentNumber:'4010027416',
    anticipatedGraduation:'YES',courseIds:[courseId],submittedAt:now,updatedAt:now,
    snapshot:{studentName:'نام محرمانه برای آزمایش',campusId:campus.id,majorId:major.id,
      entryYearId:year.id,isTrackSelected:false},
  };
  db.demandSurveys.push(survey);db.demandResponses.push(answer);
  const owner:User={id:'summary-manager',mobile:'09950007301',name:'مدیر محدود',
    roles:['admin'],permissions:['demand.manage'],
    demandScopes:[{campusId:campus.id,degreeLevelId:major.degreeLevelId,majorId:major.id}],
    createdAt:now};
  const outsider:User={...owner,id:'summary-outsider',mobile:'09950007302',
    demandScopes:[{campusId:'other-campus',degreeLevelId:major.degreeLevelId,majorId:major.id}]};
  db.users.push(owner,outsider);
  auth='Bearer '+generateToken(owner);foreignAuth='Bearer '+generateToken(outsider);
});
afterEach(()=>{db.data=original;});
describe('صادرات جمع‌آوری تقاضا فقط با دسترسی مدیریتی همان حوزه',()=>{
  it('مدیر دارای مجوز گزارش تجمیعی را بدون مشخصات افراد دریافت می‌کند',async()=>{
    const r=await request(app).get('/api/demand/surveys/'+surveyId+'/summary.csv?format=json')
      .set('Authorization',auth);
    expect(r.status).toBe(200);
    const csv=r.body.data.csv as string;
    expect(csv).toContain('تعداد تقاضا');
    expect(csv).toContain('حدنصاب');
    expect(csv).toContain('1');
    expect(csv).not.toContain('4010027416');
    expect(csv).not.toContain('نام محرمانه');
    expect(csv).not.toContain('summary-student');
  });
  it('کاربر بدون مجوز حوزه یا هویت معتبر آمار را دریافت نمی‌کند',async()=>{
    expect((await request(app).get('/api/demand/surveys/'+surveyId+'/summary.csv')
      .set('Authorization',foreignAuth)).status).toBe(403);
    expect((await request(app).get('/api/demand/surveys/'+surveyId+'/summary.csv')).status).toBe(401);
    expect((await request(app).get('/api/demand/surveys/'+surveyId+'/export.csv?format=json')
      .set('Authorization',auth)).status).toBe(403);
  });
});

describe('خروجی آماری سؤال‌های نیازسنجی',()=>{
  beforeEach(()=>{
    const survey=db.demandSurveys.find(item=>item.id===surveyId)!;
    survey.questions=[
      {id:'day',kind:'multiple_choice',title:'روزهای پیشنهادی',required:false,options:['شنبه','دوشنبه']},
      {id:'note',kind:'short_text',title:'توضیحات',required:false},
      {id:'choice',kind:'single_choice',title:'سؤال عددی',required:false,options:['10','2']},
    ];
    const answer=db.demandResponses.find(item=>item.surveyId===surveyId)!;
    answer.answers={day:['شنبه','دوشنبه'],note:'متن خصوصی آزمایشی',choice:'2'};
  });
  it('آمار گزینه‌ها و درصد تکمیل را بدون پاسخ متنی یا هویت صادر می‌کند',async()=>{
    const r=await request(app).get('/api/demand/surveys/'+surveyId+'/questions.csv?format=json')
      .set('Authorization',auth);
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    const csv=r.body.data.csv as string;
    expect(csv).toContain('"روزهای پیشنهادی","چندانتخابی","1","1","100.0%","شنبه","1","100.0%"');
    expect(csv).toContain('"توضیحات","متن کوتاه","1","1","100.0%","متن خصوصی است","",""');
    expect(csv).not.toContain('متن خصوصی آزمایشی');
    expect(csv).not.toContain('4010027416');
    expect(csv).not.toContain('نام محرمانه');
    expect(csv).not.toContain('summary-student');
    expect(csv.indexOf('"10"')).toBeLessThan(csv.indexOf('"2"'));
  });
  it('دانلود مستقیم و منع دسترسی حوزهٔ دیگر را بررسی می‌کند',async()=>{
    const endpoint='/api/demand/surveys/'+surveyId+'/questions.csv';
    const r=await request(app).get(endpoint).set('Authorization',auth);
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toContain('text/csv');
    expect(r.headers['content-disposition']).toContain('attachment');
    expect((await request(app).get(endpoint).set('Authorization',foreignAuth)).status).toBe(403);
    expect((await request(app).get(endpoint)).status).toBe(401);
  });
  it('درصد بدون پاسخ را به صورت ناموجود و نه صفر قطعی نشان می‌دهد',async()=>{
    db.data.demandResponses=db.demandResponses.filter(item=>item.surveyId!==surveyId);
    const r=await request(app).get('/api/demand/surveys/'+surveyId+'/questions.csv?format=json')
      .set('Authorization',auth);
    expect(r.status).toBe(200);
    expect(r.body.data.csv).toContain('"روزهای پیشنهادی","چندانتخابی","0","0","—","شنبه","0","—"');
  });
});

it('uses the same historical binding for every manager report without altering stored answers',async()=>{
  const survey=db.demandSurveys.find(item=>item.id===surveyId)!;
  const legacy=db.demandResponses.find(item=>item.surveyId===surveyId)!;
  survey.curriculumId='synthetic-reviewed-chart';
  survey.trackIds=['synthetic-reviewed-track'];
  survey.questions=[{id:'note',kind:'short_text',title:'Synthetic note',required:false}];
  legacy.snapshot.isTrackSelected=true;
  legacy.snapshot.selectedTrackId=survey.trackIds[0];
  legacy.answers={note:'legacy-valid'};
  const variants=[
    ['bound-valid',{curriculumId:survey.curriculumId}],
    ['wrong-chart',{curriculumId:'other-chart'}],
    ['wrong-campus',{campusId:'other-campus'}],
    ['wrong-major',{majorId:'other-major'}],
    ['wrong-cohort',{entryYearId:'other-cohort'}],
    ['wrong-track',{selectedTrackId:'other-track'}],
    ['not-declared',{isTrackSelected:false}],
  ] as const;
  const sample=(label:string,i:number,delta:Partial<DemandResponse['snapshot']>):DemandResponse=>({
    ...legacy,id:'synthetic-'+label,userId:'synthetic-'+label,studentNumber:String(60000000+i),
    snapshot:{...legacy.snapshot,studentName:label,...delta},answers:{note:label},
  });
  db.demandResponses.push(...variants.map(([label,delta],i)=>sample(label,i,delta)));
  db.users.find(u=>u.id==='summary-manager')!.permissions!.push('demand.export');
  const get=(part:string)=>request(app).get('/api/demand/surveys/'+surveyId+'/'+part).set('Authorization',auth);
  const post=(part:string)=>request(app).post('/api/demand/surveys/'+surveyId+'/'+part).set('Authorization',auth).send({});
  const before=structuredClone(db.demandResponses);
  const [report,summary,questions,csv,answers,participants,filtered,download]=await Promise.all([
    get('report'), get('summary.csv?format=json'), get('questions.csv?format=json'),
    get('export.csv?format=json'), get('answers.csv?format=json'),
    get('participants'), post('participants'), post('participants/export'),
  ]);
  for(const response of [report,summary,questions,csv,answers,participants,filtered,download])expect(response.status).toBe(200);
  expect(report.body.data.participantCount).toBe(2);
  expect(report.body.data.byCourse[0].count).toBe(2);
  expect(summary.body.data.csv).toContain('"2","2"');
  expect(questions.body.data.csv).toContain('"Synthetic note","متن کوتاه","2","2"');
  for(const response of [participants,filtered,download]){
    expect(response.body.data.total).toBe(2);
    expect(response.body.data.rows.map((r:{studentNumber:string})=>r.studentNumber).sort()).toEqual([legacy.studentNumber,'60000000'].sort());
  }
  expect(csv.body.data.csv).toContain(legacy.studentNumber);
  expect(answers.body.data.csv).toContain('legacy-valid');
  for(const response of [csv,answers]){
    expect(response.body.data.csv).toContain('bound-valid');
    for(const [label] of variants.slice(1))expect(response.body.data.csv).not.toContain(label);
  }
  expect(db.demandResponses).toEqual(before);
});
