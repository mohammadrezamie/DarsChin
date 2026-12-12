import { describe, expect, it } from 'vitest';
import { solveCohortPattern, solveExamCompleteCohortPattern, type PatternGroup } from '../src/domain/cohort-pattern';

const days=['شنبه','یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه'];
const hm=(n:number)=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
const g=(id:string,day:string,start:number,end:number,exam:PatternGroup['exam']):PatternGroup=>({
  id, sessions:[{day,start:hm(start),end:hm(end),mode:'physical'}],exam,
});

describe('exam-complete cohort proposal contract',()=>{
  it('finds the best exam-complete option without changing the general timetable objective',()=>{
    for(const day of days) for(const offset of [0,5,20,45])
    for(const unknown of ['unknown',{date:'1405/10/23',start:'09:00'}] as const)
    for(const known of ['not-required',{date:'2027-01-12',start:'08:00',end:'09:00'}] as const){
      const start=480+offset;
      const courses=[
        {id:'math',groups:[g('near',day,start,start+60,unknown),g('known',day,start+180,start+240,known)]},
        {id:'physics',groups:[g('fixed',day,start+60,start+120,'not-required')]},
      ];
      const ordinary=solveCohortPattern(courses);
      expect(ordinary).toMatchObject({status:'optimal',option:{gapMinutes:0,examInformationComplete:false}});
      expect(ordinary.option?.selections).toContainEqual({courseId:'math',groupId:'near'});
      const ready=solveExamCompleteCohortPattern(courses);
      expect(ready).toMatchObject({status:'optimal',option:{gapMinutes:60,examInformationComplete:true}});
      expect(ready.option?.selections).toContainEqual({courseId:'math',groupId:'known'});
      const locked=[{...courses[0],lockedGroupId:'near'},courses[1]];
      expect(solveExamCompleteCohortPattern(locked)).toMatchObject({status:'impossible',option:null,examinedNodes:0,issues:[expect.stringContaining('math')]});
      expect(solveCohortPattern(locked).option?.examInformationComplete).toBe(false);
    }
  });

  it('validates other allowed input before concluding that only incomplete exams are available',()=>{
    const first={id:'math',groups:[g('unknown',days[0],480,540,'unknown')]};
    const malformed={id:'physics',groups:[g('bad',days[0],540,600,{date:'1405/10/22',start:'09:00',end:'08:00'})]};
    expect(solveExamCompleteCohortPattern([first,malformed])).toMatchObject({status:'invalid',option:null,examinedNodes:0});
    expect(solveExamCompleteCohortPattern([first,first])).toMatchObject({status:'invalid',option:null,examinedNodes:0});
    const empty={id:'empty',groups:[]};
    expect(solveExamCompleteCohortPattern([empty,first])).toMatchObject({
      status:'impossible',option:null,examinedNodes:0,issues:[expect.stringContaining('empty'),expect.stringContaining('math')],
    });
  });

  it('preserves confirmed conflicts, adjacent exams, and the node budget',()=>{
    const a={id:'a',groups:[g('a-1',days[0],480,540,{date:'2026/12/14',start:'09:00',end:'10:00'})]};
    const b={id:'b',groups:[g('b-1',days[0],540,600,{date:'2026/12/14',start:'09:30',end:'11:00'})]};
    expect(solveExamCompleteCohortPattern([a,b])).toMatchObject({status:'impossible',option:null});
    const adjacent={...b,groups:[g('b-2',days[0],540,600,{date:'2026/12/14',start:'10:00',end:'11:00'})]};
    expect(solveExamCompleteCohortPattern([a,adjacent],2)).toMatchObject({status:'undetermined',option:null,examinedNodes:2});
    expect(solveExamCompleteCohortPattern([a,adjacent])).toMatchObject({status:'optimal',option:{examInformationComplete:true,gapMinutes:0}});
  });
});
