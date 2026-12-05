import { describe, expect, it } from 'vitest';
import { resolveDemandCohortCharts } from '../src/domain/demand-cohort-charts';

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
