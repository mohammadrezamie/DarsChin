import {describe,it,expect} from 'vitest';
import {discoverCourses,courseAvailability,matchesDiscoveryFilter,candidateCreditSummary,effectiveCourseDiscoverySort} from '../src/domain/student-course-discovery';
import type {CourseEligibilityResult,CourseRecommendation} from '../src/types';
const catalog=[{id:'a',name:'مدارهای الکتریکی ۱',code:'DEMO-102',units:3},{id:'b',name:'فیزیک',code:'DEMO-103',units:2},{id:'c',name:'ریاضی',code:'DEMO-104',units:4}];
const row=(courseId:string,status:CourseEligibilityResult['overallStatus']='AVAILABLE')=>({courseId,offeringId:'off-'+courseId,canSelect:status==='AVAILABLE',isEligible:status==='AVAILABLE',overallStatus:status} as CourseEligibilityResult);
const rec=(courseId:string,score:number)=>({courseId,score,priority:'HIGH',reasons:['fixture']} as CourseRecommendation);
describe('course discovery preserves authoritative eligibility and candidate credits',()=>{
  it('distinguishes no offering from no confirmed selectable group',()=>{
    expect(courseAvailability([])).toBe('not-offered');
    expect(courseAvailability([row('a','BLOCKED_PREREQUISITE')])).toBe('unconfirmed');
    expect(courseAvailability([{...row('a'),isEligible:false}])).toBe('unconfirmed');
    expect(courseAvailability([row('a','BLOCKED_PREREQUISITE'),{...row('a'),offeringId:'off-a-other'}])).toBe('selectable');
  });
  it('sorts suggested courses, never lets recommendation override group status',()=>{
    const result=discoverCourses(catalog,[],[row('a'),row('b','BLOCKED_PREREQUISITE')],[rec('b',99),rec('a',12)],'');
    expect(result.map(r=>r.course.id)).toEqual(['b','a','c']);
    expect(result.filter(r=>matchesDiscoveryFilter(r,'recommended')).map(r=>r.course.id)).toEqual(['b','a']);
    expect(result.filter(r=>matchesDiscoveryFilter(r,'selectable')).map(r=>r.course.id)).toEqual(['a']);
    expect(result.filter(r=>matchesDiscoveryFilter(r,'unconfirmed')).map(r=>r.course.id)).toEqual(['b']);
    expect(result.filter(r=>matchesDiscoveryFilter(r,'not-offered')).map(r=>r.course.id)).toEqual(['c']);
  });
  it('preserves selected ids and accepts normalized Persian names and codes',()=>{
    const ids=['a'];
    expect(discoverCourses(catalog,ids,[],[],'').map(r=>r.course.id)).not.toContain('a');
    for(const query of [' مدارهاي الكتريكي ١ ','demo-۱۰۲'])expect(discoverCourses(catalog,[],[],[],query).map(r=>r.course.id)).toEqual(['a']);
    expect(ids).toEqual(['a']);
    expect(catalog.map(c=>c.id)).toEqual(['a','b','c']);
  });
  it('compares unique candidate units without treating excess as an invalid selection',()=>{
    expect(candidateCreditSummary(catalog,['a','a','b'],4)).toEqual({units:5,limit:4,delta:-1});
    expect(candidateCreditSummary(catalog,['a'],4)).toEqual({units:3,limit:4,delta:1});
    expect(candidateCreditSummary(catalog,[],4)).toEqual({units:0,limit:4,delta:4});
  });
  it('never computes a gap for unknown catalog, stale ids or unknown limit',()=>{
    expect(candidateCreditSummary(null,['a'],4).delta).toBeNull();
    expect(candidateCreditSummary(catalog,['missing'],4)).toEqual({units:null,limit:4,delta:null});
    expect(candidateCreditSummary(catalog,['a'],NaN)).toEqual({units:3,limit:null,delta:null});
    expect(candidateCreditSummary(catalog,['a'],-1).delta).toBeNull();
  });
});

it('does not confirm a duplicate group or show a partial credit sum',()=>{
 const duplicate=[row('a'),{...row('a'),isEligible:false}];
 expect(discoverCourses(catalog,[],duplicate,[],'').find(row=>row.course.id==='a')?.availability).toBe('unconfirmed');
 expect(candidateCreditSummary(catalog,['a','missing'],5)).toEqual({units:null,limit:5,delta:null});
 expect(candidateCreditSummary(null,['a'],5)).toEqual({units:null,limit:5,delta:null});
});

it('scopes catalog identity to the student, academic context, track and profile revision',async()=>{
 const {studentCatalogContextKey}=await import('../src/domain/student-course-discovery');
 const profile={userId:'synthetic-a',universityId:'u',campusId:'c',degreeLevelId:'d',majorId:'m',entryYearId:'y',currentTermId:'t',isTrackSelected:false,selectedTrackId:null,desiredTrackIds:[],updatedAt:'v1'};
 const key=studentCatalogContextKey(profile,'chart');
 expect(studentCatalogContextKey({...profile},'chart')).toBe(key);
 for(const patch of [{userId:'synthetic-b'},{universityId:'u2'},{campusId:'c2'},{degreeLevelId:'d2'},{majorId:'m2'},{entryYearId:'y2'},{currentTermId:'t2'},{isTrackSelected:true},{selectedTrackId:'track'},{updatedAt:'v2'}])expect(studentCatalogContextKey({...profile,...patch},'chart')).not.toBe(key);
 expect(studentCatalogContextKey(profile,'chart2')).not.toBe(key);
 expect(studentCatalogContextKey(null,'chart')).not.toBe(key);
});

it('previews explicit additive batches without losing existing order or inferring eligibility',async()=>{
 const {previewWishlistAddition}=await import('../src/domain/student-course-discovery');
 const existing=['a'],proposed=['b','b','a','c'];
 expect(previewWishlistAddition(catalog,existing,proposed,4)).toEqual({ids:['a','b','c'],additions:['b','c'],credits:{units:9,limit:4,delta:-5}});
 expect(existing).toEqual(['a']);expect(proposed).toEqual(['b','b','a','c']);
 expect(previewWishlistAddition(catalog,['missing'],['a'],4)).toBeNull();
 expect(previewWishlistAddition(catalog,['a'],['missing'],4)).toBeNull();
 expect(previewWishlistAddition(catalog,['a','a'],['b'],4)).toBeNull();
});
it('summarizes saved courses without counting duplicated groups as selectable',async()=>{
 const {summarizeSavedWishlist}=await import('../src/domain/student-course-discovery');
 const result=summarizeSavedWishlist(catalog,['a','b','c','missing'],[row('a'),row('a'),row('b')],[]);
 expect(result).toMatchObject({selectable:1,unconfirmed:1,notOffered:1,missing:['missing']});
});

describe('course discovery presentation order is independent of the saved plan',()=>{
 it('switches among recommendation, chart semester and name without mutating source arrays',()=>{
  const courses=[{...catalog[0],suggestedSemester:4},{...catalog[1],suggestedSemester:1},{...catalog[2],suggestedSemester:null}];
  const evaluations=[row('a'),row('b','BLOCKED_PREREQUISITE')],recommendations=[rec('a',90),rec('c',100)];
  const snapshot=JSON.stringify([courses,evaluations,recommendations]);
  expect(discoverCourses(courses,[],evaluations,recommendations,'','priority').map(r=>r.course.id)).toEqual(['c','a','b']);
  expect(discoverCourses(courses,[],evaluations,recommendations,'','semester').map(r=>r.course.id)).toEqual(['b','a','c']);
  expect(discoverCourses(courses,[],evaluations,recommendations,'','name').map(r=>r.course.name)).toEqual(courses.map(c=>c.name).sort((a,b)=>a.localeCompare(b,'fa')));
  expect(discoverCourses(courses,['a'],evaluations,recommendations,'demo-۱۰۳','semester').map(r=>r.course.id)).toEqual(['b']);
  expect(JSON.stringify([courses,evaluations,recommendations])).toBe(snapshot);
 });
 it('cannot sort by stale recommendations during analysis refresh',()=>{
  expect(effectiveCourseDiscoverySort('priority',true)).toBe('semester');
  expect(effectiveCourseDiscoverySort('priority',false)).toBe('priority');
  expect(effectiveCourseDiscoverySort('name',true)).toBe('name');
  expect(effectiveCourseDiscoverySort('semester',true)).toBe('semester');
 });
});
