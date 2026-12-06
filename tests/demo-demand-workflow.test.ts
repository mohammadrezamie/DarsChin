import { beforeEach, describe, expect, it } from 'vitest';
import { browserDemoRequest, resetBrowserDemo } from '../src/demo/mock-api';

beforeEach(async()=>{
  resetBrowserDemo();
  const list=await browserDemoRequest<any[]>('/api/demand/surveys');
  for(const survey of list.data||[]){
    const result=await browserDemoRequest(`/api/demand/surveys/${survey.id}/status`,{method:'PUT',body:JSON.stringify({status:'OPEN'})});
    if(!result.success)throw new Error('Cannot activate synthetic survey fixture');
  }
});

describe('no-account demand testing in isolated browser demo',()=>{
  it('starts with a manager-activated OPEN survey and actual demo curriculum courses',async()=>{
    const list=await browserDemoRequest<any[]>('/api/demand/surveys');
    expect(list.success).toBe(true);
    expect(list.data?.length).toBeGreaterThan(0);
    expect(list.data?.[0].status).toBe('OPEN');
    const chart=await browserDemoRequest<any>('/api/curriculum/demo-curriculum/full');
    expect(chart.data?.courses?.length).toBeGreaterThan(1);
  });
  it('compares the two synthetic admission charts only in the manager demo',async()=>{
    const oldWindow=(globalThis as {window?:unknown}).window;
    const endpoint='/api/demand/audience-preview?universityId=demo-university&campusId=demo-campus&degreeLevelId=demo-degree&majorId=demo-major';
    try{
      Object.assign(globalThis,{window:{location:{pathname:'/demo/student',hash:''}}});
      expect((await browserDemoRequest(endpoint)).success).toBe(false);
      Object.assign(globalThis,{window:{location:{pathname:'/demo/admin',hash:''}}});
      const result=await browserDemoRequest<{cohorts:{year:number,courseCount:number,courses:{id:string,code:string,name:string}[]}[]}>(endpoint);
      expect(result.success).toBe(true);
      expect(result.data?.cohorts.map(r=>r.year)).toEqual([1403,1402]);
      expect(result.data?.cohorts.every(r=>r.courseCount>0&&r.courses.length===r.courseCount)).toBe(true);
      const [later,earlier]=result.data!.cohorts.map(r=>new Set(r.courses.map(course=>course.id)));
      expect([...later].some(id=>!earlier.has(id))).toBe(true);

    }finally{
      if(oldWindow===undefined)delete (globalThis as {window?:unknown}).window;
      else Object.assign(globalThis,{window:oldWindow});
    }
  });
  it('validates independent synthetic cohort plans only in the manager view',async()=>{
    const oldWindow=(globalThis as {window?:unknown}).window;
    const scope={universityId:'demo-university',campusId:'demo-campus',degreeLevelId:'demo-degree',majorId:'demo-major'};
    try{
      Object.assign(globalThis,{window:{location:{pathname:'/demo/admin',hash:''}}});
      const preview=await browserDemoRequest<{cohorts:{entryYearId:string,chartId:string,courses:{id:string}[]}[]}>('/api/demand/audience-preview?'+new URLSearchParams(scope));
      const cohorts=preview.data!.cohorts.map((c,i)=>({entryYearId:c.entryYearId,curriculumId:c.chartId,courseIds:[c.courses[0].id],recommendedMinimumByCourse:{[c.courses[0].id]:i+2}}));
      const plan={...scope,targetTermId:'demo-term',cohorts};
      const check=(body:object)=>browserDemoRequest('/api/demand/multi-cohort-preflight',{method:'POST',body:JSON.stringify(body)});
      const before=(await browserDemoRequest<any[]>('/api/demand/surveys')).data;
      expect((await check(plan)).success).toBe(true);
      expect((await check({...plan,cohorts:[cohorts[0],{...cohorts[1],courseIds:['outside-chart']}]})).success).toBe(false);
      expect((await browserDemoRequest<any[]>('/api/demand/surveys')).data).toEqual(before);
      Object.assign(globalThis,{window:{location:{pathname:'/demo/student',hash:''}}});
      expect((await check(plan)).success).toBe(false);
    }finally{
      if(oldWindow===undefined)delete (globalThis as {window?:unknown}).window;
      else Object.assign(globalThis,{window:oldWindow});
    }
  });
  it('lets a student change choices without creating two votes',async()=>{
    const list=(await browserDemoRequest<any[]>('/api/demand/surveys')).data!;
    const surveyId=list[0].id as string;
    const path=`/api/demand/surveys/${surveyId}/response`;
    const first=await browserDemoRequest<any>(path,{
      method:'PUT',body:JSON.stringify({
        studentNumber:'1403123456',anticipatedGraduation:'YES',courseIds:['math2','circuits'],
      }),
    });
    expect(first.success).toBe(true);
    expect(first.data?.snapshot.curriculumId).toBe(list[0].curriculumId);
    const edited=await browserDemoRequest<any>(path,{
      method:'PUT',body:JSON.stringify({
        studentNumber:'1403123456',anticipatedGraduation:'NO',courseIds:['math2'],
      }),
    });
    expect(edited.success).toBe(true);
    expect(edited.data?.id).toBe(first.data?.id);
    const report=await browserDemoRequest<any>(`/api/demand/surveys/${surveyId}/report`);
    expect(report.data?.participantCount).toBe(1);
    expect(report.data?.byCourse.find((c:any)=>c.courseId==='circuits').count).toBe(0);
    const csv=await browserDemoRequest<any>(`/api/demand/surveys/${surveyId}/export.csv?format=json`);
    expect(csv.data?.csv).toContain('1403123456');
    expect(csv.data?.csv).toContain('ریاضی عمومی ۲');
  });
  it('keeps the identifying report inside the synthetic manager view',async()=>{
    const surveyId=(await browserDemoRequest<any[]>('/api/demand/surveys')).data![0].id;
    const endpoint='/api/demand/surveys/'+surveyId;
    expect((await browserDemoRequest(endpoint+'/response',{method:'PUT',body:JSON.stringify({
      studentNumber:'1403123456',anticipatedGraduation:'UNKNOWN',courseIds:['math2'],
    })})).success).toBe(true);
    const oldWindow=(globalThis as {window?:unknown}).window;
    try{
      Object.assign(globalThis,{window:{location:{pathname:'/demo/student',hash:''}}});
      expect((await browserDemoRequest(endpoint+'/participants')).success).toBe(false);
      Object.assign(globalThis,{window:{location:{pathname:'/demo/admin',hash:''}}});
      const result=await browserDemoRequest<any>(endpoint+'/participants?trackState=undeclared');
      expect(result.data?.rows).toEqual([expect.objectContaining({
        studentNumber:'1403123456',declaredTrackId:null,courses:[expect.objectContaining({name:'ریاضی عمومی ۲'})],
      })]);
      expect(result.data?.rows[0]).not.toHaveProperty('userId');
      const filtered=await browserDemoRequest<any>(endpoint+'/participants/export',{method:'POST',body:JSON.stringify({course:'math2',query:'۱۴۰۳۱۲۳۴۵۶'})});
      expect(filtered.data?.rows).toHaveLength(1);
      expect(filtered.data?.groups[0].count).toBe(1);
    }finally{
      if(oldWindow===undefined)delete (globalThis as {window?:unknown}).window;
      else Object.assign(globalThis,{window:oldWindow});
    }
  });
  it('retains submitted demand in the student demo when the manager closes it',async()=>{
    const surveyId=(await browserDemoRequest<any[]>('/api/demand/surveys')).data![0].id;
    const endpoint=`/api/demand/surveys/${surveyId}/response`;
    await browserDemoRequest(endpoint,{method:'PUT',body:JSON.stringify({
      studentNumber:'1403123456',anticipatedGraduation:'UNKNOWN',courseIds:['math2'],
    })});
    await browserDemoRequest(`/api/demand/surveys/${surveyId}/status`,{
      method:'PUT',body:JSON.stringify({status:'CLOSED'}),
    });
    const oldWindow=(globalThis as {window?:unknown}).window;
    try {
      Object.assign(globalThis,{window:{location:{pathname:'/demo/student'}}});
      const history=await browserDemoRequest<any[]>('/api/demand/surveys');
      expect(history.data?.some(item=>item.id===surveyId&&item.status==='CLOSED')).toBe(true);
      const own=await browserDemoRequest<any>(endpoint);
      expect(own.data?.courseIds).toEqual(['math2']);
    } finally {
      if(oldWindow===undefined) delete (globalThis as {window?:unknown}).window;
      else Object.assign(globalThis,{window:oldWindow});
    }
  });

  it('rejects unknown courses and closes the survey without removing history',async()=>{
    const surveyId=(await browserDemoRequest<any[]>('/api/demand/surveys')).data![0].id;
    const path=`/api/demand/surveys/${surveyId}/response`;
    const bad=await browserDemoRequest<any>(path,{
      method:'PUT',body:JSON.stringify({studentNumber:'1403123456',
        anticipatedGraduation:'NO',courseIds:['not-in-survey']}),
    });
    expect(bad.success).toBe(false);
    const close=await browserDemoRequest<any>(`/api/demand/surveys/${surveyId}/status`,{
      method:'PUT',body:JSON.stringify({status:'CLOSED'}),
    });
    expect(close.success).toBe(true);
    const after=await browserDemoRequest<any>(path,{method:'PUT',body:JSON.stringify({
      studentNumber:'1403123456',anticipatedGraduation:'YES',courseIds:['math2'],
    })});
    expect(after.success).toBe(false);
  });
  it('creates a fully scoped survey draft and rejects mismatched demo scopes', async () => {
    const input = {
      title: 'نیازسنجی آزمایشی ترم',
      description: 'صرفاً داده ساختگی برای آزمون',
      targetTermId: 'demo-term',
      universityId: 'demo-university',
      campusId: 'demo-campus',
      degreeLevelId: 'demo-degree',
      majorId: 'demo-major',
      curriculumId: 'demo-curriculum',
      entryYearIds: ['demo-entry'],
      trackIds: [],
      courseIds: ['math2'],
      recommendedMinimumByCourse: { math2: 3 },
    };
    const created = await browserDemoRequest<any>('/api/demand/surveys', {
      method: 'POST', body: JSON.stringify(input),
    });
    expect(created.success).toBe(true);
    expect(created.data).toMatchObject({ ...input, status: 'DRAFT', createdBy: 'demo-manager' });

    const rejected = await browserDemoRequest<any>('/api/demand/surveys', {
      method: 'POST', body: JSON.stringify({ ...input, campusId: 'another-campus' }),
    });
    expect(rejected.success).toBe(false);
  });

});
