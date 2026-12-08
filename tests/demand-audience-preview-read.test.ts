import {describe,expect,it} from 'vitest';
import {readDemandAudiencePreview} from '../src/domain/demand-cohort-charts';

const course={id:'circuits',name:'مدار',code:'00123',trackIds:['power']};
const ready={entryYearId:'cohort-1403',year:1403,chartId:'chart-1403',chartName:'چارت برق',chartVersion:'1.0',
  status:'ready',courseCount:1,courses:[course]};
const unavailable={entryYearId:'cohort-1402',year:null,chartId:null,chartName:null,chartVersion:null,
  status:'unavailable',courseCount:null,courses:[]};

describe('manager cohort preview response boundary',()=>{
  it('distinguishes a truly empty preview and genuinely unresolved charts from an invalid reply',()=>{
    for(const data of [{cohorts:[]},{cohorts:[ready,unavailable]},
      {cohorts:[{...ready,status:'no-courses',courseCount:0,courses:[]}]}]){
      expect(readDemandAudiencePreview(data)).toEqual(data);
    }
    for(const data of [null,{}, {cohorts:null},{cohorts:{}},{cohorts:[null]},{cohorts:[{...ready,year:'1403'}]}]){
      expect(readDemandAudiencePreview(data)).toBeNull();
    }
  });
  it('does not render inconsistent or ambiguous full results as an authoritative catalog',()=>{
    for(const data of [
      {cohorts:[ready,{...ready,chartId:'different-chart'}]},
      {cohorts:[ready,{...ready,entryYearId:'another-cohort'}]},
      {cohorts:[{...ready,courseCount:0}]},
      {cohorts:[{...ready,courseCount:2,courses:[course,course]}]},
      {cohorts:[{...ready,courses:[{...course,trackIds:['power','power']}]}]},
      {cohorts:[{...ready,courses:[{...course,trackIds:null}]}]},
      {cohorts:[{...ready,courses:[{...course,name:null}]}]},
      {cohorts:[{...unavailable,courses:[course]}]},
      {cohorts:[{...unavailable,chartId:ready.chartId}]},
      {cohorts:[{...ready,status:'unexpected'}]},
    ]){
      expect(readDemandAudiencePreview(data)).toBeNull();
    }
  });
});
