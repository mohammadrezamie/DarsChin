import { describe, expect, it } from 'vitest';
import { activeDemandTrackIds } from '../src/domain/demand-catalog';
import { demandChoicesMatchCohortCharts, previewDemandAudience, resolveDemandCohortCharts } from '../src/domain/demand-cohort-charts';

const scope={universityId:'u',campusId:'c',degreeLevelId:'d',majorId:'m'};
const years=[{id:'early',active:true},{id:'later',active:true}];
const early={...scope,id:'v1',entryYearId:'early',status:'active' as const};
const later={...scope,id:'v2',entryYearId:'later',status:'active' as const};
const a={entryYearId:'early',curriculumId:'v1'};
const b={entryYearId:'later',curriculumId:'v2'};

describe('explicit cohort-to-chart resolution for demand surveys',()=>{
  it('keeps independently selected chart versions for different admission cohorts',()=>{
    const result=resolveDemandCohortCharts(scope,[a,b],[early,later],years,true);
    expect(result.ok&&[...result.chartsByCohort.entries()]).toEqual([['early',early],['later',later]]);
  });
  it('rejects duplicate cohort bindings, a reused chart, or empty selection as a whole',()=>{
    for(const input of [[a,a],[a,{...b,curriculumId:'v1'}],[]]){
      expect(resolveDemandCohortCharts(scope,input,[early,later],years,true))
        .toEqual({ok:false,reason:'ambiguous-binding'});
    }
  });
  it('rejects unavailable, ambiguous or out-of-scope chart rows even when another cohort is valid',()=>{
    for(const charts of [[early],[early,later,{...later,campusId:'other'}],[early,{...later,degreeLevelId:'other'}]]){
      expect(resolveDemandCohortCharts(scope,[a,b],charts,years,true))
        .toEqual({ok:false,reason:'chart-unavailable'});
    }
  });
  it('will not borrow a chart from the wrong cohort or treat an inactive or ambiguous year as active',()=>{
    for(const [catalog,availableYears] of [
      [[early,{...later,entryYearId:'early'}],years],
      [[early,later],[years[0],{...years[1],active:false}]],
      [[early,later],[...years,years[1]]],
    ] as const){
      expect(resolveDemandCohortCharts(scope,[a,b],catalog,availableYears,true))
        .toEqual({ok:false,reason:'cohort-unavailable'});
    }
  });
  it('allows an unpublished draft only for preparation, never publication or an archived chart',()=>{
    const draft={...later,status:'draft' as const};
    expect(resolveDemandCohortCharts(scope,[a,b],[early,draft],years,false).ok).toBe(true);
    expect(resolveDemandCohortCharts(scope,[a,b],[early,draft],years,true).ok).toBe(false);
    expect(resolveDemandCohortCharts(scope,[a,b],[early,{...later,status:'archived'}],years,false).ok).toBe(false);
  });
});

describe('demand choices are scoped to each chart binding',()=>{
  const charts=new Map([['early',early],['later',later]]);
  const choices: Parameters<typeof demandChoicesMatchCohortCharts>[1] = [
    {entryYearId:'early',courseIds:['common','early-only'],recommendedMinimumByCourse:{common:2}},
    {entryYearId:'later',courseIds:['common','later-only'],recommendedMinimumByCourse:{'later-only':5}},
  ];
  const assignments=[
    {curriculumId:early.id,courseId:'common'},
    {curriculumId:early.id,courseId:'early-only'},
    {curriculumId:later.id,courseId:'common'},
    {curriculumId:later.id,courseId:'later-only',trackId:'focus',classification:'TRACK_ELECTIVE' as const},
    {curriculumId:later.id,courseId:'track-required',trackId:'focus',classification:'TRACK_REQUIRED' as const},
  ];
  const courses=['common','early-only','later-only','track-required'].map(id=>({id,active:true}));
  const active=new Set(['focus']);
  const check=(offers=choices, rows=courses, trackIds:string[]=[]) =>
    demandChoicesMatchCohortCharts(charts,offers,assignments,rows,trackIds,active);

  it('accepts a shared course and distinct valid offerings; a general survey can include an active elective',()=>{
    expect(check()).toBe(true);
  });
  it('rejects borrowing another cohort’s course, missing or repeated offerings, and unrelated thresholds',()=>{
    expect(check([choices[0],{...choices[1],courseIds:['common','early-only'],recommendedMinimumByCourse:{}}])).toBe(false);
    expect(check([choices[0]])).toBe(false);
    expect(check([choices[0],choices[0]])).toBe(false);
    expect(check([choices[0],{...choices[1],recommendedMinimumByCourse:{'early-only':2}}])).toBe(false);
  });
  it('rejects inactive or ambiguous catalog entries and respects selected track classification',()=>{
    expect(check(choices,[...courses,{id:'common',active:true}])).toBe(false);
    expect(check(choices,courses.map(c=>c.id==='common'?{...c,active:false}:c))).toBe(false);
    const selected=[choices[0],{...choices[1],courseIds:['track-required'],recommendedMinimumByCourse:{}}];
    expect(check(selected)).toBe(false);
    expect(check(selected,courses,['focus'])).toBe(true);
    expect(check(choices,courses,['inactive-track'])).toBe(false);
  });
});

it('previews distinct active charts and reports ambiguity without choosing a winner or including another academic scope',()=>{
  const charts=[
    {...early,name:'Early',version:'1'},
    {...early,id:'another-early',name:'Also active',version:'2'},
    {...later,name:'Later',version:'2'},
    {...later,id:'elsewhere',entryYearId:'elsewhere',campusId:'outside',name:'Outside',version:'3'},
  ];
  const result=previewDemandAudience(scope,charts,years.map((y,i)=>({...y,year:1402+i})),[
    {curriculumId:later.id,courseId:'allowed'},
    {curriculumId:later.id,courseId:'track-only',trackId:'focus',classification:'TRACK_REQUIRED'},
  ],[{id:'allowed',active:true,code:'101',name:'Allowed'},{id:'track-only',active:true,code:'102',name:'Track only'}],new Set(['focus']));
  expect(result.cohorts).toEqual([
    expect.objectContaining({entryYearId:'later',chartId:later.id,status:'ready',courseCount:1,courses:[{id:'allowed',code:'101',name:'Allowed',trackIds:[]}]}),
    expect.objectContaining({entryYearId:'early',chartId:null,status:'ambiguous',courseCount:null,courses:[]}),
  ]);
});


it('keeps catalog choices separate for two resolved cohorts and never exposes invalid course rows',()=>{
  const charts=[{...early,name:'Early',version:'1'},{...later,name:'Later',version:'2'}];
  const items=[
    {id:'common',code:'11',name:'Common',active:true},
    {id:'early-only',code:'12',name:'Earlier only',active:true},
    {id:'elective',code:'13',name:'Later elective',active:true},
    {id:'bad',code:'14',name:'Inactive',active:false},
    {id:'dup',code:'15',name:'Duplicate',active:true},
  ];
  const result=previewDemandAudience(scope,charts,years.map((y,i)=>({...y,year:1402+i})),[
    ...['common','early-only','bad','dup'].map(courseId=>({curriculumId:early.id,courseId})),
    {curriculumId:later.id,courseId:'common'},
    {curriculumId:later.id,courseId:'elective',trackId:'focus',classification:'TRACK_ELECTIVE'},
  ],[...items,{...items[4],name:'Another duplicate'}],new Set(['focus']));
  expect(result.cohorts.map(row=>[row.entryYearId,row.courseCount,row.courses.map(course=>course.id)]))
    .toEqual([['later',2,['common','elective']],['early',2,['common','early-only']]]);
});

it('excludes ambiguous tracks and their elective options regardless of catalog row order',()=>{
  const tracks=[
    {id:'focus',majorId:'m',active:true},{id:'focus',majorId:'other',active:false},
    {id:'other-valid',majorId:'m',active:true},
  ];
  for(const rows of [tracks,[...tracks].reverse()]){
    const active=activeDemandTrackIds(rows,'m');
    expect([...active]).toEqual(['other-valid']);
    const result=previewDemandAudience(scope,[{...early,name:'Early',version:'1'}],
      [{...years[0],year:1402}],[
        {curriculumId:early.id,courseId:'common'},
        {curriculumId:early.id,courseId:'elective',trackId:'focus',classification:'TRACK_ELECTIVE'},
      ],[
        {id:'common',name:'Common',code:'11',active:true},
        {id:'elective',name:'Elective',code:'12',active:true},
      ],active);
    expect(result.cohorts[0]?.courses.map(course=>course.id)).toEqual(['common']);
  }
});
