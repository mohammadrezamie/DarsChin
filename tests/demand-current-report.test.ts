import {describe,expect,it} from 'vitest';
import type {DemandSurvey} from '../src/types';
import {summarizeDemand} from '../src/domain/course-demand';
import {validCurrentDemandReport} from '../src/domain/demand-current-report';

const survey:DemandSurvey={
  id:'selected-form',title:'Selected form',description:'',targetTermId:'term',
  universityId:'university',campusId:'campus',degreeLevelId:'degree',majorId:'major',
  entryYearIds:[],trackIds:[],status:'OPEN',createdBy:'manager',
  createdAt:'2026-10-25T00:00:00Z',updatedAt:'2026-10-25T00:00:00Z',courseIds:['course-a','course-b'],recommendedMinimumByCourse:{'course-a':1},
  questions:[{id:'comment',title:'Comment',kind:'short_text',required:false}],
};
const report=summarizeDemand(survey,[]);

describe('the current manager demand report',()=>{
  it('accepts exact zero counts and a declared unavailable dependency',()=>{
    expect(validCurrentDemandReport({...report,dependency:{status:'unavailable',reason:'chart'}},survey)).toBe(true);
  });

  it('rejects another survey even when its courses and thresholds match',()=>{
    expect(validCurrentDemandReport({...report,surveyId:'different-form'},survey)).toBe(false);
  });

  it('rejects truncated or impossible course totals',()=>{
    expect(validCurrentDemandReport({...report,byCourse:undefined},survey)).toBe(false);
    expect(validCurrentDemandReport({...report,byCourse:Array(2).fill(report.byCourse[0])},survey)).toBe(false);
    expect(validCurrentDemandReport({...report,byCourse:[
      {...report.byCourse[0],selfReportedFinalSemester:1},report.byCourse[1],
    ]},survey)).toBe(false);
  });

  it('rejects malformed or contradictory participation and question summaries',()=>{
    expect(validCurrentDemandReport({...report,participation:{}},survey)).toBe(false);
    expect(validCurrentDemandReport({...report,participation:{
      ...report.participation,withoutCourseRequests:1,
    }},survey)).toBe(false);
    expect(validCurrentDemandReport({...report,byQuestion:[{
      ...report.byQuestion[0],options:[{label:'Unexpected private text',count:0}],
    }]},survey)).toBe(false);
    expect(validCurrentDemandReport({...report,byQuestion:[null]},survey)).toBe(false);
  });

  it('rejects a malformed ready structural payload before the panel reads it',()=>{
    expect(validCurrentDemandReport({...report,dependency:{status:'ready',rows:{}}},survey)).toBe(false);
  });
});
