import { beforeEach, describe, expect, it } from 'vitest';
import { browserDemoRequest, resetBrowserDemo } from '../src/demo/mock-api';

beforeEach(()=>resetBrowserDemo());

describe('demo curriculum track isolation',()=>{
  it('refuses ambiguous delete, permits exact track delete and keeps common assignment',async()=>{
    const meta=(await browserDemoRequest<any>('/api/academic/all-meta')).data!;
    const pilot=(await browserDemoRequest<any[]>('/api/curriculum')).data!
      .find(row=>row.id==='demo-curriculum');
    expect(pilot).toBeDefined();
    const created=await browserDemoRequest<any>('/api/curriculum',{
      method:'POST',body:JSON.stringify({
        name:'چارت پیش‌نویس آزمایشی برای تست گرایش',version:'track-test-1',
        status:'draft',universityId:pilot.universityId,campusId:pilot.campusId,
        degreeLevelId:pilot.degreeLevelId,majorId:pilot.majorId,entryYearId:pilot.entryYearId,
      }),
    });
    expect(created.success).toBe(true);
    const endpoint=`/api/curriculum/${created.data.id}/courses`;
    const shared=await browserDemoRequest<any>(endpoint,{method:'POST',body:JSON.stringify({
      courseId:'math2',classification:'MAJOR_REQUIRED',suggestedSemester:2,
    })});
    const track=await browserDemoRequest<any>(endpoint,{method:'POST',body:JSON.stringify({
      courseId:'math2',trackId:'demo-power',classification:'TRACK_REQUIRED',suggestedSemester:3,
    })});
    expect(shared.success).toBe(true);
    expect(track.success).toBe(true);
    const ambiguous=await browserDemoRequest<any>(`${endpoint}/math2`,{method:'DELETE'});
    expect(ambiguous.success).toBe(false);
    const exact=await browserDemoRequest<any>(`${endpoint}/math2?trackId=demo-power`,{method:'DELETE'});
    expect(exact.success).toBe(true);
    const remaining=await browserDemoRequest<any[]>(endpoint);
    expect(remaining.data).toHaveLength(1);
    expect(remaining.data?.[0].trackId).toBeNull();
    expect(remaining.data?.[0].courseId).toBe('math2');
  });
});

it('preserves a prerequisite when removing the common course would leave only a track copy',async()=>{
  const pilot=(await browserDemoRequest<any[]>('/api/curriculum')).data!.find(row=>row.id==='demo-curriculum');
  const created=await browserDemoRequest<any>('/api/curriculum',{method:'POST',body:JSON.stringify({
    ...pilot,id:undefined,name:'چارت آزمایشی حفاظت پیش‌نیاز',version:'assignment-rule-guard-test',status:'draft',
  })});
  expect(created.success).toBe(true);
  const endpoint='/api/curriculum/'+created.data.id+'/courses';
  for(const payload of [
    {courseId:'math2',classification:'MAJOR_REQUIRED',suggestedSemester:2},
    {courseId:'math2',trackId:'demo-power',classification:'TRACK_REQUIRED',suggestedSemester:2},
    {courseId:'diff',classification:'MAJOR_REQUIRED',suggestedSemester:3},
  ])expect((await browserDemoRequest(endpoint,{method:'POST',body:JSON.stringify(payload)})).success).toBe(true);
  const rule=await browserDemoRequest('/api/curriculum/rules',{method:'POST',body:JSON.stringify({
    curriculumId:created.data.id,targetCourseId:'diff',relationshipType:'PREREQUISITE',expression:{type:'COURSE',courseId:'math2'},
  })});
  expect(rule.success).toBe(true);
  expect((await browserDemoRequest(endpoint+'/math2?trackId=',{method:'DELETE'})).success).toBe(false);
  expect((await browserDemoRequest<any[]>(endpoint)).data).toHaveLength(3);
  expect((await browserDemoRequest(endpoint+'/math2?trackId=demo-power',{method:'DELETE'})).success).toBe(true);
  expect((await browserDemoRequest<any[]>(endpoint)).data).toHaveLength(2);
});

it('rejects shared rules referencing track-only courses and persists an exact track rule',async()=>{
  const pilot=(await browserDemoRequest<any[]>('/api/curriculum')).data!.find(row=>row.id==='demo-curriculum');
  const created=await browserDemoRequest<any>('/api/curriculum',{method:'POST',body:JSON.stringify({
    ...pilot,id:undefined,name:'Synthetic scoped rule chart',version:'rule-scope-test',status:'draft',
  })});
  expect(created.success).toBe(true);
  const endpoint='/api/curriculum/'+created.data.id+'/courses';
  for(const payload of [
    {courseId:'math2',trackId:'demo-power',classification:'TRACK_REQUIRED',suggestedSemester:2},
    {courseId:'diff',classification:'MAJOR_REQUIRED',suggestedSemester:3},
  ])expect((await browserDemoRequest(endpoint,{method:'POST',body:JSON.stringify(payload)})).success).toBe(true);
  const post=(trackId:string|null)=>browserDemoRequest<any>('/api/curriculum/rules',{method:'POST',body:JSON.stringify({
    curriculumId:created.data.id,trackId,targetCourseId:'diff',relationshipType:'COREQUISITE',
    expression:{type:'COURSE',courseId:'math2'},
  })});
  expect((await post(null)).success).toBe(false);
  expect((await post('not-a-track')).success).toBe(false);
  const exact=await post('demo-power');
  expect(exact.success).toBe(true);
  expect(exact.data.trackId).toBe('demo-power');
  expect((await browserDemoRequest(endpoint+'/math2?trackId=demo-power',{method:'DELETE'})).success).toBe(false);
});

it('keeps independent demo prerequisite graphs separate and checks inherited common rules',async()=>{
  const pilot=(await browserDemoRequest<any[]>('/api/curriculum')).data!.find(row=>row.id==='demo-curriculum');
  const tracks=(await browserDemoRequest<any[]>('/api/academic/tracks')).data!
    .filter(row=>row.majorId===pilot.majorId&&row.active!==false);
  expect(tracks.length).toBeGreaterThanOrEqual(2);
  const created=await browserDemoRequest<any>('/api/curriculum',{method:'POST',body:JSON.stringify({
    ...pilot,id:undefined,name:'Synthetic independent track graph',version:'independent-track-graph',status:'draft',
  })});
  expect(created.success).toBe(true);
  for(const courseId of ['math2','diff'])expect((await browserDemoRequest('/api/curriculum/'+created.data.id+'/courses',{
    method:'POST',body:JSON.stringify({courseId,classification:'MAJOR_REQUIRED',suggestedSemester:2}),
  })).success).toBe(true);
  const post=(source:string,target:string,trackId:string|null)=>browserDemoRequest('/api/curriculum/rules',{
    method:'POST',body:JSON.stringify({curriculumId:created.data.id,targetCourseId:target,trackId,
      relationshipType:'PREREQUISITE',expression:{type:'COURSE',courseId:source}}),
  });
  expect((await post('math2','diff',tracks[0].id)).success).toBe(true);
  expect((await post('diff','math2',tracks[1].id)).success).toBe(true);
  expect((await post('math2','diff',null)).success).toBe(false);
});
