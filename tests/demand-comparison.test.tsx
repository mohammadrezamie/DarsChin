import React from 'react';
import {describe,expect,it} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {comparisonCandidates,validComparisonReport,compareDemandReports} from '../src/domain/demand-comparison';
import {DemandComparison} from '../src/components/DemandComparison';
import type {DemandSurvey} from '../src/types';
const survey=(id:string,extra:Partial<DemandSurvey>={}):DemandSurvey=>({
  id,title:id,description:'',universityId:'u',campusId:'c',degreeLevelId:'d',majorId:'m',
  targetTermId:'t',entryYearIds:['y'],trackIds:[],courseIds:['a','b'],recommendedMinimumByCourse:{a:3,b:0},
  status:'CLOSED',createdBy:'manager',createdAt:'2026-01-01',updatedAt:'2026-01-01',...extra,
});
const a=survey('current'),b=survey('baseline',{courseIds:['a','c'],recommendedMinimumByCourse:{a:3,c:0}});
const x={surveyId:a.id,participantCount:4,byCourse:[{courseId:'a',count:3,threshold:3},{courseId:'b',count:0,threshold:0}]};
const y={surveyId:b.id,participantCount:2,byCourse:[{courseId:'a',count:1,threshold:3},{courseId:'c',count:2,threshold:0}]};
describe('independent aggregate demand comparison',()=>{
  it('only compares published surveys in the same academic department',()=>{
    expect(comparisonCandidates(a,[a,b,survey('other-campus',{campusId:'other'}),survey('draft',{status:'DRAFT'}),survey('other-major',{majorId:'other'}),survey('other-university',{universityId:'other'}),survey('other-degree',{degreeLevelId:'other'})]).map(s=>s.id)).toEqual([b.id]);
    expect(comparisonCandidates(survey('draft',{status:'DRAFT'}),[a,b])).toEqual([]);
  });
  it('validates report identity, unique course coverage, counts and thresholds',()=>{
    expect(validComparisonReport(x,a)).toBe(true);
    for(const bad of [{...x,surveyId:b.id},{...x,participantCount:-1},{...x,byCourse:[x.byCourse[0],x.byCourse[0]]},{...x,byCourse:[{...x.byCourse[0],count:5},x.byCourse[1]]},{...x,byCourse:[{...x.byCourse[0],threshold:2},x.byCourse[1]]}]){
      expect(validComparisonReport(bad,a)).toBe(false);
    }
  });
  it('uses independent denominators and distinguishes an absent course from zero',()=>{
    const rows=compareDemandReports(x,y);
    expect(rows.find(r=>r.courseId==='a')).toMatchObject({currentCount:3,baselineCount:1,currentShare:75,baselineShare:50,differencePoints:25});
    expect(rows.find(r=>r.courseId==='b')).toMatchObject({currentCount:0,baselineCount:null,currentShare:0,baselineShare:null,differencePoints:null});
    expect(rows.find(r=>r.courseId==='c')).toMatchObject({currentCount:null,baselineCount:2,currentShare:null,baselineShare:100,differencePoints:null});
  });
  it('never invents a share for a zero-response form',()=>{
    const empty={...x,participantCount:0,byCourse:x.byCourse.map(row=>({...row,count:0}))};
    expect(compareDemandReports(empty,y).every(r=>r.currentShare===null&&r.differencePoints===null)).toBe(true);
  });
  it('renders an allowed retained baseline without any rows before it is read',()=>{
    const html=renderToStaticMarkup(<DemandComparison survey={a} surveys={[a,b,survey('foreign',{majorId:'other'})]} report={x}
      selected={b.id} onSelect={()=>{}} courseName={id=>id} surveyLabel={s=>s.title}/>);
    expect(html).toContain('<option value="baseline" selected="">');
    expect(html).not.toContain('foreign');
    expect(html).toContain('نه کل دانشجویان واجد شرایط');
    expect(html).not.toContain('<table');
  });
  it('does not render a retained ID that is no longer an allowed comparison choice',()=>{
    const html=renderToStaticMarkup(<DemandComparison survey={a} surveys={[a,b,survey('foreign',{majorId:'other'})]} report={x}
      selected="foreign" onSelect={()=>{}} courseName={id=>id} surveyLabel={s=>s.title}/>);
    expect(html).toContain('<option value="" selected="">');
    expect(html).not.toContain('foreign');
    expect(html).not.toContain('<table');
  });
});
