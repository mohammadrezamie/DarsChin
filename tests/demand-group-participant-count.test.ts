import { describe, expect, it } from 'vitest';
import { demandGroupParticipants, demandParticipants, participantExportRows } from '../src/domain/demand-participants';
import type { DemandResponse, DemandSurvey } from '../src/types';

const time='2026-01-01T00:00:00Z';
const survey=(id:string,cohort:string):DemandSurvey=>({
  id,title:id,description:'',targetTermId:'term',universityId:'university',
  campusId:'campus',degreeLevelId:'degree',majorId:'major',curriculumId:'chart-'+cohort,
  entryYearIds:[cohort],trackIds:[],courseIds:['course-'+cohort],
  recommendedMinimumByCourse:{},status:'CLOSED',createdBy:'manager',createdAt:time,updatedAt:time,
});
const first=survey('form-a','a'),second=survey('form-b','b');
const response=(id:string,userId:string,form:DemandSurvey):DemandResponse=>({
  id,userId,surveyId:form.id,studentNumber:'synthetic-'+userId,
  anticipatedGraduation:'UNKNOWN',courseIds:[...form.courseIds],
  snapshot:{studentName:'Synthetic '+userId,campusId:form.campusId,majorId:form.majorId,
    entryYearId:form.entryYearIds[0],curriculumId:form.curriculumId,isTrackSelected:false},
  submittedAt:time,updatedAt:time,
});
const catalog={cohorts:new Map<string,string>(),tracks:new Map<string,string>(),
  courses:new Map<string,{code:string;name:string}>()};
const rows=[response('1','shared',first),response('2','shared',second),response('3','other',second)];

describe('multi-cohort roster distinct student count',()=>{
  it('keeps historical rows but counts each account once across forms',()=>{
    const report=demandGroupParticipants([first,second],rows,catalog,{page:1});
    expect(report.total).toBe(3);
    expect(report.uniqueStudentCount).toBe(2);
    expect(report.rows).toHaveLength(3);
    expect(report.rows.map(r=>r.cohortId).sort()).toEqual(['a','b','b']);
    expect(report.rows.every(r=>!('userId' in r))).toBe(true);
  });

  it('computes unique counts after filtering and retains the export row count',()=>{
    const filtered=demandGroupParticipants([first,second],rows,catalog,{page:1,cohort:'b'},true);
    expect(filtered.total).toBe(2);
    expect(filtered.uniqueStudentCount).toBe(2);
    expect(filtered.rows).toHaveLength(2);
    const course=demandGroupParticipants([first,second],rows,catalog,{page:1,course:'course-a'});
    expect(course.uniqueStudentCount).toBe(1);
    expect(course.total).toBe(1);
    const empty=demandGroupParticipants([first,second],rows,catalog,{page:1,query:'not-present'});
    expect(empty.uniqueStudentCount).toBe(0);
    expect(empty.total).toBe(0);
  });

  it('counts all matching accounts before pagination and deduplicates within a form',()=>{
    const more=Array.from({length:26},(_,i)=>response('extra-'+i,'user-'+i,first));
    const all=[...rows,...more,response('duplicate','shared',first)];
    const page=demandGroupParticipants([first,second],all,catalog,{page:2});
    expect(page.total).toBe(29);
    expect(page.uniqueStudentCount).toBe(28);
    expect(page.rows).toHaveLength(4);
  });
});

it('uses form-bound academic scope and catalog labels, not mutable profile details',()=>{
  const labels={...catalog,majors:new Map([['major','Synthetic major']]),degrees:new Map([['degree','Synthetic degree']])};
  const report=demandGroupParticipants([first,second],rows,labels,{page:1},true);
  expect(report.rows.every(row=>row.majorLabel==='Synthetic major'&&row.degreeLabel==='Synthetic degree')).toBe(true);
  expect(participantExportRows(report.rows)[0].slice(-2)).toEqual(['Synthetic major','Synthetic degree']);
});

describe('registered response-state filters',()=>{
  const empty={...response('empty','empty-account',first),courseIds:[]};
  const excluded={...response('excluded','excluded-account',first),courseIds:['outside-chart']};
  const data=[...rows,empty,excluded];
  it('filters only submitted responses by reportable courses in a single form',()=>{
    const result=demandParticipants(first,data,catalog,{page:1,responseState:'without-courses'},true);
    expect(result.total).toBe(2);
    expect(result.rows.every(row=>row.courses.length===0)).toBe(true);
    expect(participantExportRows(result.rows)).toHaveLength(2);
    expect(demandParticipants(first,data,catalog,{page:1,responseState:'with-courses'}).total).toBe(1);
  });
  it('applies the same rules to a group, including combined filters and exports',()=>{
    const result=demandGroupParticipants([first,second],data,catalog,{page:1,responseState:'without-courses',cohort:'a'},true);
    expect(result.total).toBe(2);expect(result.uniqueStudentCount).toBe(2);
    expect(participantExportRows(result.rows)).toHaveLength(2);
    expect(demandGroupParticipants([first,second],data,catalog,{page:1,responseState:'with-courses'}).uniqueStudentCount).toBe(2);
    expect(demandGroupParticipants([first,second],data,catalog,{page:1,responseState:'without-courses',course:'course-a'}).total).toBe(0);
  });
});

describe('opt-in private question details',()=>{
  const form:DemandSurvey={...first,questions:[{id:'choice',kind:'single_choice',title:'Schedule',required:false,options:['Day','Night']},{id:'note',kind:'short_text',title:'Note',required:false,visibleWhen:{questionId:'choice',equals:'Night'}}]};
  const record={...response('detail','student',form),answers:{choice:'Night',note:'Synthetic private text'}};
  it('omits answers by default and from all-row exports even when requested',()=>{
    expect(demandParticipants(form,[record],catalog,{page:1}).rows[0]).not.toHaveProperty('questionAnswers');
    expect(demandParticipants(form,[record],catalog,{page:1,includeAnswers:true},true).rows[0]).not.toHaveProperty('questionAnswers');
  });
  it('uses only validated answers in the matching historical form',()=>{
    const result=demandGroupParticipants([form,second],[record],catalog,{page:1,includeAnswers:true});
    expect(result.rows[0].questionAnswers).toEqual([{title:'Schedule',values:['Night']},{title:'Note',values:['Synthetic private text']}]);
    expect(result.rows[0]).not.toHaveProperty('userId');
  });
  it('does not disclose invalid hidden or foreign historical answers',()=>{
    for(const answers of [{choice:'Day',note:'Hidden secret'},{choice:'Night',foreign:'Foreign secret'}]){
      const result=demandParticipants(form,[{...record,answers}],catalog,{page:1,includeAnswers:true});
      expect(result.rows[0].questionAnswersUnavailable).toBe(true);
      expect(JSON.stringify(result)).not.toContain('secret');
    }
  });
});

describe('private roster sort order',()=>{
 const form={...first,courseIds:['course-a','extra']};
 const a={...response('1','a',form),courseIds:['course-a','course-a','outside'],updatedAt:'2026-01-03T00:00:00Z'};
 const b={...response('2','b',form),courseIds:['course-a','extra'],updatedAt:'2026-01-02T00:00:00Z'};
 const c={...response('3','c',second),updatedAt:'2026-01-04T00:00:00Z'};
 it('sorts by unique permitted course count before pagination in single and grouped reports',()=>{
  expect(demandParticipants(form,[a,b],catalog,{page:1,sort:'courses-desc'}).rows.map(r=>r.studentNumber)).toEqual(['synthetic-b','synthetic-a']);
  expect(demandGroupParticipants([form,second],[a,b,c],catalog,{page:1,sort:'courses-desc'},true).rows.map(r=>r.studentNumber)).toEqual(['synthetic-b','synthetic-a','synthetic-c']);
 });
 it('sorts by actual timestamp, retaining stable name and identity tie-breakers',()=>{
  const sameInstant={...c,updatedAt:'2026-01-03T01:00:00+01:00'};
  expect(demandGroupParticipants([form,second],[sameInstant,b,a],catalog,{page:1,sort:'recent'}).rows.map(r=>r.studentNumber)).toEqual(['synthetic-a','synthetic-c','synthetic-b']);
 });
 it('maintains order across pages and full export with identical names',()=>{
  const all=Array.from({length:27},(_,i)=>({...response('sort-'+i,'sort-'+i,form),snapshot:{...a.snapshot,studentName:'Identical'},studentNumber:String(i).padStart(3,'0'),courseIds:i===26?['course-a','extra']:[]}));
  const filter={page:1,sort:'courses-desc' as const};
  const firstPage=demandParticipants(form,all,catalog,filter).rows;
  const secondPage=demandParticipants(form,all,catalog,{...filter,page:2}).rows;
  expect(firstPage[0].studentNumber).toBe('026');
  expect([...firstPage,...secondPage]).toEqual(demandParticipants(form,all,catalog,filter,true).rows);
 });
});

it('puts invalid historical dates last and preserves grouped order across pages and export',()=>{
 const form={...first,courseIds:['course-a','extra']};
 const all=Array.from({length:27},(_,i)=>({...response('sort-group-'+i,'group-'+i,i%2?second:form),snapshot:{...response('x','x',i%2?second:form).snapshot,studentName:'Identical'},studentNumber:String(i).padStart(3,'0'),updatedAt:i===0?'invalid':i===26?'2026-01-03T00:00:00Z':time}));
 const filter={page:1,sort:'recent' as const};
 const full=demandGroupParticipants([form,second],all,catalog,filter,true);
 const page1=demandGroupParticipants([form,second],all,catalog,filter),page2=demandGroupParticipants([form,second],all,catalog,{...filter,page:2});
 expect(full.rows[0].studentNumber).toBe('026');expect(full.rows.at(-1)?.studentNumber).toBe('000');
 expect([...page1.rows,...page2.rows]).toEqual(full.rows);
 expect(participantExportRows(full.rows).map(row=>row[1])).toEqual(full.rows.flatMap(row=>Array(Math.max(1,row.courses.length)).fill(row.studentNumber)));
});
