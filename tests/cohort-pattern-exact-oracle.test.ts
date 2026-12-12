import { describe, expect, it } from 'vitest';
import { solveCohortPattern, type PatternCourse, type PatternGroup, type PatternSession } from '../src/domain/cohort-pattern';

const days=['شنبه','یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه'];
const time=(minute:number)=>String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
const slot=(day:number,start:number,end:number,mode:PatternSession['mode']='physical'):PatternSession=>({day:days[day],start:time(start),end:time(end),mode});
const group=(id:string,...sessions:PatternSession[]):PatternGroup=>({id,sessions,exam:'not-required'});
const minutes=(value:string)=>{const [hour,minute]=value.split(':').map(Number);return hour*60+minute;};
type Rank=[number,number,number];
const compare=(a:Rank,b:Rank)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2];

// Enumerate every complete group cartesian product. Deliberately do not use
// the production normalizers, conflict predicate, ranks, or search strategy.
function oracle(courses:PatternCourse[]):Rank|null{
 let best:Rank|null=null;
 function visit(index:number,groups:PatternGroup[]){
  if(index<courses.length){
   const course=courses[index];
   for(const g of course.groups)if(!course.lockedGroupId||g.id===course.lockedGroupId)visit(index+1,[...groups,g]);
   return;
  }
  const spans=groups.flatMap(g=>g.sessions);
  const seen=new Set<string>();
  for(const g of groups){
   if(typeof g.exam==='string')continue;
   const key=g.exam.date+' '+g.exam.start;
   if(seen.has(key))return;
   seen.add(key);
  }
  let gap=0;
  for(const day of days){
   const windows=spans.filter(s=>s.day===day).map(s=>[minutes(s.start),minutes(s.end)]).sort((a,b)=>a[0]-b[0]);
   for(let i=1;i<windows.length;i++){
    if(windows[i][0]<windows[i-1][1])return;
    gap+=windows[i][0]-windows[i-1][1];
   }
  }
  const rank:Rank=[new Set(spans.filter(s=>s.mode==='physical').map(s=>s.day)).size,new Set(spans.map(s=>s.day)).size,gap];
  if(!best||compare(rank,best)<0)best=rank;
 }
 visit(0,[]);return best;
}
const rankOf=(o:NonNullable<ReturnType<typeof solveCohortPattern>['option']>):Rank=>[o.physicalDays,o.teachingDays,o.gapMinutes];

describe('department cohort exact search',()=>{
 it('proves a zero-gap one-day result without spending the budget proving every tied option',()=>{
  const courses:PatternCourse[]=Array.from({length:12},(_,i)=>({id:'c'+i,groups:[
   group('a',slot(0,480+i*20,500+i*20)),
   group('b',slot(0,480+i*20,500+i*20)),
   group('c',slot(1,480+i*20,500+i*20,'online')),
  ]}));
  courses[0].lockedGroupId='a';
  const result=solveCohortPattern(courses,60);
  expect(result.status).toBe('optimal');
  expect(result.option&&rankOf(result.option)).toEqual([1,1,0]);
  expect(result.option?.selections.map(x=>x.groupId)).toEqual(Array(12).fill('a'));
  expect(result.examinedNodes).toBeLessThan(30);
 });

 it('can prove impossibility at the budget boundary when every next group conflicts',()=>{
  const courses=[{id:'a',groups:[group('g',slot(0,480,540))]},{id:'b',groups:[group('g',slot(0,510,570))]}];
  expect(solveCohortPattern(courses,1).status).toBe('undetermined');
  expect(solveCohortPattern(courses,2)).toMatchObject({status:'impossible',option:null,examinedNodes:2});
 });

 it('matches an independent exhaustive oracle over mixed course, lock and calendar fixtures',()=>{
  let seed=0x5ca1ab1e;
  const rand=(n:number)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>8)%n;};
  let feasible=0,impossible=0;
  for(let trial=0;trial<192;trial++){
   const courses=Array.from({length:3+rand(3)},(_,i):PatternCourse=>{
    const groups=Array.from({length:2+rand(2)},(_,j)=>{
     const day=rand(4),minute=480+rand(5)*30;
     const g=group('g'+j,slot(day,minute,minute+30,rand(3)===0?'online':'physical'));
     if(rand(4)===0)g.sessions=[...g.sessions,slot(day,720,750,'online')];
     if(rand(4)===0)g.exam={date:'2027-01-02',start:time(540+rand(4)*60)};
     return g;
    });
    return{id:'c'+i,groups,...(rand(5)===0?{lockedGroupId:groups[rand(groups.length)].id}:{})};
   });
   const expected=oracle(courses),observed=solveCohortPattern(courses,5000);
   if(expected){
    feasible++;
    expect(observed.status).toBe('optimal');
    expect(observed.option&&rankOf(observed.option)).toEqual(expected);
    const chosen=observed.option!.selections;
    expect(chosen).toHaveLength(courses.length);
    const fixed=courses.map(c=>({...c,lockedGroupId:chosen.find(x=>x.courseId===c.id)?.groupId}));
    expect(oracle(fixed)).toEqual(expected);
    const bounded=solveCohortPattern(courses,4);
    if(bounded.status==='optimal')expect(bounded.option&&rankOf(bounded.option)).toEqual(expected);
    else expect(['approximate','undetermined']).toContain(bounded.status);
   }else{
    impossible++;
    expect(observed).toMatchObject({status:'impossible',option:null});
   }
  }
  expect(feasible).toBeGreaterThan(30);
  expect(impossible).toBeGreaterThan(0);
 });
});
