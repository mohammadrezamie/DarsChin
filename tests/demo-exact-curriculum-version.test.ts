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
