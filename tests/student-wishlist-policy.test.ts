import {describe,expect,it} from 'vitest';
import {buildWishlistCatalog,sortedWishlistCatalog,type WishlistCatalogSource} from '../server/utils/student-wishlist';
import type {StudentAcademicProfile,Curriculum} from '../src/types';

const profile={userId:'a',majorId:'major',isTrackSelected:false} as StudentAcademicProfile;
const chart={id:'chart'} as Curriculum;
function fixture(){
  return {
    tracks:[{id:'active',majorId:'major',active:true},{id:'inactive',majorId:'major',active:false},{id:'foreign',majorId:'elsewhere',active:true}],
    courses:['general','chosen','inactive','foreign','passed','failed','absent','peer-passed','old-link','inactive-course'].map(id=>({id,name:id,code:id,units:3,category:'general',active:id!=='inactive-course'})),
    curriculumCourses:[
      ...['general','passed','failed','absent','peer-passed','inactive-course'].map(courseId=>({courseId,curriculumId:'chart',active:true,suggestedSemester:2})),
      ...['active','inactive','foreign'].map(trackId=>({trackId,courseId:trackId==='active'?'chosen':trackId,curriculumId:'chart',active:true,suggestedSemester:1})),
      {courseId:'old-link',curriculumId:'chart',active:false,suggestedSemester:1},
    ],
    studentPassedCourses:[{userId:'a',courseId:'passed',grade:10},{userId:'a',courseId:'failed',status:'FAILED',grade:20},{userId:'a',courseId:'absent',status:'ABSENT'},{userId:'b',courseId:'peer-passed',grade:20}],
  } as unknown as WishlistCatalogSource;
}
describe('shared student wishlist policy',()=>{
  it('filters only this account, active track and chart without treating failed or absent attempts as passed',()=>{
    expect([...buildWishlistCatalog(profile,chart,fixture()).keys()].sort()).toEqual(['absent','chosen','failed','general','peer-passed']);
  });
  it('does not silently replace an invalid officially selected track',()=>{
    const result=buildWishlistCatalog({...profile,isTrackSelected:true,selectedTrackId:'foreign'},chart,fixture());
    expect(result.has('chosen')).toBe(false);expect(result.has('general')).toBe(true);
  });
  it('preserves original map replacement and first active course semantics and sorts by semester',()=>{
    const data=fixture();
    const duplicate={...data.courses[0],name:'wrong duplicate'};
    const links=[...data.curriculumCourses,{...data.curriculumCourses[0],suggestedSemester:3}];
    const result=sortedWishlistCatalog(buildWishlistCatalog(profile,chart,{...data,courses:[...data.courses,duplicate],curriculumCourses:links}));
    expect(result[0].id).toBe('chosen');
    expect(result.at(-1)?.name).toBe('general');
    expect(result.at(-1)?.suggestedSemester).toBe(3);
  });
});
