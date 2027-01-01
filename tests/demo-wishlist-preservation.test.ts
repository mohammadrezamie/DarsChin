import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {browserDemoRequest,resetBrowserDemo,DEMO_API_STORE_KEY} from '../src/demo/mock-api';

const get=(path:string)=>browserDemoRequest<any>(path);
const write=(method:string,path:string,data:object={})=>browserDemoRequest<any>(path,{method,body:JSON.stringify(data)});
const saved=()=>JSON.parse(localStorage.getItem(DEMO_API_STORE_KEY)!).plan.wishlistCourseIds;
const catalog=async()=>(await get('/api/student/wishlist/catalog')).data.map((row:{id:string})=>row.id);

beforeEach(()=>{
 const storage=new Map<string,string>();
 vi.stubGlobal('localStorage',{getItem:(key:string)=>storage.get(key)??null,setItem:(key:string,value:string)=>storage.set(key,value),removeItem:(key:string)=>storage.delete(key)});
 resetBrowserDemo();
});
afterEach(()=>{resetBrowserDemo();vi.unstubAllGlobals();});

describe('synthetic basket versus current catalog',()=>{
 it('keeps saved choices after an academic record correction, read and profile edit',async()=>{
  expect((await write('PUT','/api/student/wishlist',{courseIds:['math2','physics']})).success).toBe(true);
  const added=await write('POST','/api/student/passed-courses',{courseId:'math2',status:'PASSED',grade:17});
  expect(added.success).toBe(true);
  expect(await catalog()).not.toContain('math2');
  expect((await get('/api/student/plan')).data.wishlistCourseIds).toEqual(['math2','physics']);
  expect((await write('PUT','/api/student/profile',{previousTermGpa:16})).success).toBe(true);
  expect(saved()).toEqual(['math2','physics']);
  expect((await write('PUT','/api/student/wishlist',{courseIds:['math2']})).success).toBe(false);
  expect(saved()).toEqual(['math2','physics']);
  expect((await write('DELETE','/api/student/passed-courses/'+added.data.id)).success).toBe(true);
  expect(await catalog()).toContain('math2');
  expect((await get('/api/student/plan')).data.wishlistCourseIds).toEqual(['math2','physics']);
 });

 it('keeps batch-earned choices until an explicit, valid wishlist replacement',async()=>{
  expect((await write('PUT','/api/student/wishlist',{courseIds:['math2','physics','english']})).success).toBe(true);
  expect((await write('POST','/api/student/passed-courses/batch',{courseIds:['math2','english']})).data.addedCount).toBe(2);
  expect(await catalog()).not.toContain('math2');
  expect(await catalog()).not.toContain('english');
  expect((await get('/api/student/plan')).data.wishlistCourseIds).toEqual(['math2','physics','english']);
  expect((await write('PUT','/api/student/wishlist',{courseIds:['physics']})).success).toBe(true);
  expect(saved()).toEqual(['physics']);
 });

 it('does not erase saved choices when a catalog cannot be resolved',async()=>{
  expect((await write('PUT','/api/student/wishlist',{courseIds:['math2','physics']})).success).toBe(true);
  const store=JSON.parse(localStorage.getItem(DEMO_API_STORE_KEY)!);
  store.profile.curriculumId='missing-sample-version';
  localStorage.setItem(DEMO_API_STORE_KEY,JSON.stringify(store));
  expect((await get('/api/student/wishlist/catalog')).success).toBe(false);
  expect((await get('/api/student/plan')).data.wishlistCourseIds).toEqual(['math2','physics']);
  expect(saved()).toEqual(['math2','physics']);
 });
});
