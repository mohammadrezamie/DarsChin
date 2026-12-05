import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {browserDemoRequest,resetBrowserDemo,DEMO_API_STORE_KEY} from '../src/demo/mock-api';
const put=(path:string,data:object)=>browserDemoRequest<any>(path,{method:'PUT',body:JSON.stringify(data)});
const get=(path:string)=>browserDemoRequest<any>(path);
const evaluate=()=>browserDemoRequest<any>('/api/eligibility/evaluate',{method:'POST',body:'{}'});
beforeEach(()=>{
  const storage=new Map<string,string>();
  vi.stubGlobal('localStorage',{getItem:(key:string)=>storage.get(key)??null,
    setItem:(key:string,value:string)=>storage.set(key,value),removeItem:(key:string)=>storage.delete(key)});
  resetBrowserDemo();
});
afterEach(()=>{resetBrowserDemo();vi.unstubAllGlobals();});
describe('Exact synthetic curriculum version context',()=>{
  it('pins the sample profile and keeps evaluation and wishlist context aligned after a deliberate scenario switch',async()=>{
    expect((await get('/api/student/profile')).data.profile.curriculumId).toBe('demo-curriculum');
    const changed=await put('/api/demo/academic-cohort',{entryYearId:'demo-entry-1402'});
    expect(changed.success).toBe(true);
    expect(changed.data.profile.curriculumId).toBe('demo-curriculum-1402');
    const p=await get('/api/student/profile'),e=await evaluate(),w=await get('/api/student/wishlist/catalog');
    expect(p.data.curriculum.id).toBe('demo-curriculum-1402');
    expect(e.data.report.curriculumId).toBe(p.data.curriculum.id);
    expect(e.data.context.curriculum.id).toBe(p.data.curriculum.id);
    expect(w.data.map((row:any)=>row.id).sort()).toEqual(['circuits','english','logic','math2']);
  });
  it('ignores client-supplied pin and protected fields and refuses ordinary pinned scope changes',async()=>{
    const initial=await get('/api/student/profile');
    const changed=await put('/api/student/profile',{curriculumId:'demo-curriculum-1402',studentNumber:'spoofed',
      isFinalSemesterOverride:true,previousTermGpa:16});
    expect(changed.success).toBe(true);
    expect(changed.data.curriculumId).toBe(initial.data.profile.curriculumId);
    expect(changed.data.studentNumber).toBe(initial.data.profile.studentNumber);
    expect(changed.data.isFinalSemesterOverride).toBeUndefined();
    expect((await put('/api/student/profile',{entryYearId:'demo-entry-1402'})).success).toBe(false);
    expect((await get('/api/student/profile')).data.curriculum.id).toBe('demo-curriculum');
  });
  it('uses the same track-aware catalogue for reading and saving wishes',async()=>{
    await put('/api/demo/academic-cohort',{entryYearId:'demo-entry',selectedTrackId:'demo-power'});
    const catalog=(await get('/api/student/wishlist/catalog')).data.map((row:any)=>row.id);
    expect(catalog).toContain('em');expect(catalog).not.toContain('signals');
    expect((await put('/api/student/wishlist',{courseIds:['signals']})).success).toBe(false);
    expect((await put('/api/student/wishlist',{courseIds:['em','math2']})).success).toBe(true);
    await put('/api/demo/academic-cohort',{entryYearId:'demo-entry-1402'});
    expect((await get('/api/student/plan')).data.wishlistCourseIds).toEqual(['math2']);
    expect((await put('/api/student/wishlist',{courseIds:['em']})).success).toBe(false);
  });
  it('counts unique earned chart courses rather than failures, repeats or unrelated catalogue rows',async()=>{
    const post=(data:object)=>browserDemoRequest<any>('/api/student/passed-courses',{method:'POST',body:JSON.stringify(data)});
    expect((await post({courseId:'math2',grade:8})).success).toBe(true);
    expect((await post({courseId:'math2',grade:15,status:'FAILED'})).success).toBe(false);
    expect((await get('/api/student/passed-courses')).data.totalUnits).toBe(0);
    expect((await evaluate()).data.academicLimits.passedUnits).toBe(0);
    expect((await post({courseId:'math2',grade:15})).success).toBe(true);
    expect((await post({courseId:'math2',grade:18})).success).toBe(false);
    expect((await post({courseId:'em',grade:16})).success).toBe(true);
    await put('/api/demo/academic-cohort',{entryYearId:'demo-entry-1402'});
    const catalogue=(await get('/api/academic/courses')).data;
    const chart=(await get('/api/curriculum/demo-curriculum-1402/full')).data;
    const units=new Map<string,number>(catalogue.map((row:any)=>[row.id,row.units]));
    const expected=chart.courses.reduce((sum:number,row:any)=>sum+(units.get(row.courseId)||0),0);
    const limits=(await evaluate()).data.academicLimits;
    expect(limits.totalCurriculumUnits).toBe(expected);
    expect(limits.passedUnits).toBe(units.get('math2'));
    expect(limits.remainingUnits).toBe(expected-units.get('math2')!);
    expect((await get('/api/student/passed-courses')).data.totalUnits).toBe(units.get('math2')!+units.get('em')!);
    expect((await put('/api/student/wishlist',{courseIds:['math2']})).success).toBe(false);
  });
  it('preserves a stored historical pin and fails closed for a missing pin or ambiguous legacy scope',async()=>{
    await put('/api/student/profile',{previousTermGpa:15});
    const stored=JSON.parse(localStorage.getItem(DEMO_API_STORE_KEY)!);
    const old=stored.collections['/api/curriculum'][0].id==='demo-curriculum'?
      stored.collections['/api/curriculum'][0]:stored.collections['/api/curriculum'].find((c:any)=>c.id==='demo-curriculum');
    old.status='archived';
    stored.collections['/api/curriculum'].push({...old,id:'demo-new-version',status:'active',version:'new'});
    localStorage.setItem(DEMO_API_STORE_KEY,JSON.stringify(stored));
    expect((await evaluate()).data.context.curriculum.id).toBe(old.id);
    stored.profile.curriculumId='missing-version';localStorage.setItem(DEMO_API_STORE_KEY,JSON.stringify(stored));
    expect((await get('/api/student/profile')).data.curriculum).toBeNull();
    expect((await evaluate()).success).toBe(false);
    expect((await get('/api/student/wishlist/catalog')).success).toBe(false);
    delete stored.profile.curriculumId;
    stored.collections['/api/curriculum'].push({...old,id:'demo-ambiguous',status:'active',version:'ambiguous'});
    localStorage.setItem(DEMO_API_STORE_KEY,JSON.stringify(stored));
    expect((await evaluate()).success).toBe(false);
  });
});
