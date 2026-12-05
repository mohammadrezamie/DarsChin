import type {ComparisonReport} from './demand-comparison';

/** Inputs are explicit manager assumptions, not university-wide defaults. */
export function scenarioInteger(raw:string,min:number,max:number):number|null{
  const normalized=raw.trim().replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x06f0))
    .replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-0x0660));
  if(!/^\d+$/.test(normalized))return null;
  const n=Number(normalized);
  return Number.isSafeInteger(n)&&n>=min&&n<=max?n:null;
}
export function demandCapacityScenario(report:ComparisonReport,capacity:number,uptake:number){
  if(!Number.isSafeInteger(capacity)||capacity<1||capacity>1000||
    !Number.isSafeInteger(uptake)||uptake<0||uptake>100)return null;
  const ids=new Set<string>();
  if(!Number.isSafeInteger(report.participantCount)||report.participantCount<0)return null;
  const rows=[];
  for(const row of report.byCourse){
    if(ids.has(row.courseId)||!Number.isSafeInteger(row.count)||row.count<0||
      row.count>report.participantCount||!Number.isSafeInteger(row.threshold)||row.threshold<0)return null;
    ids.add(row.courseId);
    // Round up to reserve a whole seat; zero uptake always means zero seats.
    const expected=Math.floor(row.count/100)*uptake+Math.ceil((row.count%100)*uptake/100);
    const groups=Math.ceil(expected/capacity);
    const seats=groups*capacity;
    if(!Number.isSafeInteger(seats))return null;
    rows.push({courseId:row.courseId,count:row.count,expected,groups,seats,spare:seats-expected,
      threshold:row.threshold,thresholdMet:row.threshold===0?null:row.count>=row.threshold});
  }
  rows.sort((a,b)=>b.expected-a.expected||b.count-a.count||a.courseId.localeCompare(b.courseId));
  const totals=rows.reduce((t,row)=>({expected:t.expected+row.expected,groups:t.groups+row.groups,
    seats:t.seats+row.seats,spare:t.spare+row.spare}),{expected:0,groups:0,seats:0,spare:0});
  if(!Object.values(totals).every(Number.isSafeInteger))return null;
  return {rows,totals};
}
