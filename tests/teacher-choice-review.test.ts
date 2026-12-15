import {describe,it,expect} from 'vitest';
import {teacherChoiceReview,createTeacherChoiceReviewer,filterTeacherChoices} from '../src/domain/teacher-choice-review';
import type {CourseEligibilityResult} from '../src/types';
const row=(id:string,courseId:string,patch:Partial<CourseEligibilityResult>={})=>({offeringId:id,courseId,courseName:courseId,dayOfWeek:'شنبه',startTime:'۰۸:۰۰',endTime:'۱۰:۰۰',examDate:'1405/10/22 09:00',...patch} as CourseEligibilityResult);
describe('read-only primary replacement review',()=>{
  it('excludes the previous primary of the same course and includes retained outside choices',()=>{
    const old=row('old','math'),next=row('next','math'),other=row('other','physics');
    const ids=['old','other'];const rows=[old,next,other];
    expect(teacherChoiceReview(next,ids,rows)).toEqual({incomplete:false,warnings:[{offeringId:'other',courseName:'physics',kind:'CLASS'},{offeringId:'other',courseName:'physics',kind:'EXAM'}]});
    expect(ids).toEqual(['old','other']);
  });
  it('does not claim overlap for adjacent classes or exams with verified end',()=>{
    const next=row('next','math',{examDate:'1405/10/22 09:00 - 10:00'});
    const other=row('other','physics',{startTime:'۱۰:۰۰',endTime:'۱۲:۰۰',examDate:'1405/10/22 10:00'});
    expect(teacherChoiceReview(next,['other'],[next,other])).toEqual({warnings:[],incomplete:false});
  });
  it('distinguishes same-day unknown exam time from confirmed overlap',()=>{
    const next=row('next','math',{examDate:'1405/10/22'});
    const other=row('other','physics',{dayOfWeek:'یکشنبه'});
    expect(teacherChoiceReview(next,['other'],[next,other])).toEqual({incomplete:true,warnings:[{offeringId:'other',courseName:'physics',kind:'EXAM_REVIEW'}]});
  });
  it('reports absent or ambiguous saved rows and never invents their dates',()=>{
    const next=row('next','math'),other=row('other','physics');
    expect(teacherChoiceReview(next,['missing','other'],[next,other,other])).toEqual({incomplete:true,warnings:[]});
    expect(teacherChoiceReview({...next,startTime:''},[],[next]).incomplete).toBe(true);
  });
});

 describe('teacher comparison display filters',()=>{
  it('reuses a verified snapshot and retains saved groups despite query or filter',()=>{
   const a=row('a','math',{instructor:'علي كريمي',groupCode:'۰۱',canSelect:true,isEligible:true,overallStatus:'AVAILABLE'});
   const b=row('b','math',{instructor:'استاد ب',groupCode:'02',canSelect:false,isEligible:false,overallStatus:'BLOCKED_PREREQUISITE'});
   const review=createTeacherChoiceReviewer(['a'],[a,b]);const choices=[a,b].map(item=>({item,review:review(item)}));
   expect(filterTeacherChoices(choices,[],'علی کریمی','all').map(x=>x.item.offeringId)).toEqual(['a']);
   expect(filterTeacherChoices(choices,['a'],'02','review').map(x=>x.item.offeringId)).toEqual(['a','b']);
   expect(filterTeacherChoices(choices,['b'],'unknown','eligible').map(x=>x.item.offeringId)).toEqual(['b']);
   expect(choices.map(x=>x.item.offeringId)).toEqual(['a','b']);
  });
 });

it('marks duplicate saved course assignments and mismatched candidate identity incomplete without selecting a primary',()=>{
 const next=row('next','math'),a=row('a','physics'),b=row('b','physics');
 const snapshot=[next,a,b];
 const result=teacherChoiceReview(next,['a','b'],snapshot);
 expect(result.incomplete).toBe(true);
 expect(result.warnings.map(w=>w.offeringId)).toEqual(['a','a','b','b']);
 expect(teacherChoiceReview({...next,courseId:'other'},[],snapshot).incomplete).toBe(true);
});
it('marks an unverified same-day interval incomplete even when both starts are announced',()=>{
 const next=row('next','math',{examDate:'1405/10/22 09:00'});
 const other=row('other','physics',{dayOfWeek:'یکشنبه',examDate:'1405/10/22 10:00'});
 expect(teacherChoiceReview(next,['other'],[next,other])).toEqual({incomplete:true,warnings:[{offeringId:'other',courseName:'physics',kind:'EXAM_REVIEW'}]});
});
