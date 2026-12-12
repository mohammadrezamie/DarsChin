import { CLASS_WEEKDAYS, clockMinutes, normalizedClassDay, normalizedExamDate } from './plan-conflicts';

export type PatternSession = { day: string; start: string; end: string; mode: 'physical' | 'online' };
export type PatternExam = { date: string; start: string; end?: string } | 'not-required' | 'unknown';
export interface PatternGroup {
  id: string;
  sessions: readonly PatternSession[];
  exam: PatternExam;
}
export interface PatternCourse {
  id: string;
  groups: readonly PatternGroup[];
  lockedGroupId?: string;
}
export interface PatternOption {
  selections: { courseId: string; groupId: string }[];
  physicalDays: number;
  teachingDays: number;
  gapMinutes: number;
  examInformationComplete: boolean;
}
export interface PatternResult {
  status: 'optimal' | 'approximate' | 'impossible' | 'undetermined' | 'invalid';
  option: PatternOption | null;
  examinedNodes: number;
  issues: string[];
}
const examDateOnly = /^[0-9۰-۹٠-٩]{4}[/-][0-9۰-۹٠-٩]{1,2}[/-][0-9۰-۹٠-٩]{1,2}$/;
type Session = { day: string; start: number; end: number; mode: PatternSession['mode'] };
type Exam = { date: string; start: number; end: number | null };
type Candidate = { courseId: string; groupId: string; sessions: Session[]; exam: Exam | null; examComplete: boolean;
  physicalMask: number; teachingMask: number };
const DAY_MASK = (1 << CLASS_WEEKDAYS.length) - 1;
const dayCounts = Array.from({length:DAY_MASK+1},(_,mask)=>{
  let count=0;
  for(let bits=mask;bits;bits &= bits-1)count++;
  return count;
});
const overlap = (a: Session, b: Session) => a.day === b.day && a.start < b.end && b.start < a.end;
function examOverlap(a: Exam, b: Exam): boolean {
  if (a.date !== b.date) return false;
  if (a.start === b.start) return true;
  const [earlier, later] = a.start < b.start ? [a, b] : [b, a];
  // The earlier exam's end is enough to confirm an overlap at the later start.
  return earlier.end !== null && later.start < earlier.end;
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function hasId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}
function candidate(courseId: string, groupId: string, group: Record<string, unknown>): Candidate | null {
  const rawSessions = group.sessions;
  if (!Array.isArray(rawSessions) || rawSessions.length < 1 || rawSessions.length > 14) return null;
  const sessions: Session[] = [];
  let physicalMask=0,teachingMask=0;
  for (const s of rawSessions as unknown[]) {
    if (!isRecord(s) || typeof s.day !== 'string' || typeof s.start !== 'string' || typeof s.end !== 'string') return null;
    const mode = s.mode;
    if (mode !== 'physical' && mode !== 'online') return null;
    const day = normalizedClassDay(s.day), start = clockMinutes(s.start), end = clockMinutes(s.end);
    if (!day || start === null || end === null || end <= start) return null;
    const next: Session = {day,start,end,mode};
    if (sessions.some(old => overlap(old,next))) return null;
    sessions.push(next);
    const bit=1 << CLASS_WEEKDAYS.indexOf(day);
    teachingMask|=bit;
    if(mode==='physical')physicalMask|=bit;
  }
  let exam: Exam | null = null;
  const rawExam = group.exam;
  let examComplete = rawExam === 'not-required';
  if (rawExam !== 'not-required' && rawExam !== 'unknown') {
    if (!isRecord(rawExam) || typeof rawExam.date !== 'string' || typeof rawExam.start !== 'string' ||
        (rawExam.end !== undefined && typeof rawExam.end !== 'string')) return null;
    // The structured date cannot also supply a competing clock or status.
    const rawDate = rawExam.date.trim();
    const date = examDateOnly.test(rawDate) ? normalizedExamDate(rawDate)?.gregorianDay : undefined;
    const start = clockMinutes(rawExam.start);
    const end = typeof rawExam.end === 'string' ? clockMinutes(rawExam.end) : null;
    if (!date || start === null || (rawExam.end !== undefined && (end === null || end <= start))) return null;
    exam = {date,start,end};
    examComplete = end !== null;
  }
  return {courseId,groupId,sessions,exam,examComplete,physicalMask,teachingMask};
}
function measure(selected: Candidate[], physicalDays:number, teachingDays:number): PatternOption {
  const sessions = selected.flatMap(c => c.sessions);
  let gapMinutes = 0;
  for (const day of CLASS_WEEKDAYS) {
    const sorted = sessions.filter(s=>s.day===day).sort((a,b)=>a.start-b.start);
    for(let i=1;i<sorted.length;i++) gapMinutes += Math.max(0,sorted[i].start-sorted[i-1].end);
  }
  return {selections:selected.map(c=>({courseId:c.courseId,groupId:c.groupId})),physicalDays,teachingDays,gapMinutes,
    examInformationComplete:selected.every(c=>c.examComplete)};
}
function better(a: PatternOption,b: PatternOption) {
  return a.physicalDays < b.physicalDays ||
    (a.physicalDays === b.physicalDays && (a.teachingDays < b.teachingDays ||
      (a.teachingDays === b.teachingDays && a.gapMinutes < b.gapMinutes)));
}
/** Independent proposal solver: one complete group per course, no account, chart or API access.
 * Optimality is relative to valid input and known conflicts, not official approval.
 */
export function solveCohortPattern(courses: readonly PatternCourse[], nodeLimit = 50000): PatternResult {
  return solvePattern(courses, nodeLimit, false);
}

/** Restrict proposals to catalog entries with complete exam data or a declared
 * no-exam requirement. Does not verify catalog provenance, quotas, or authority. */
export function solveExamCompleteCohortPattern(courses: readonly PatternCourse[], nodeLimit = 50000): PatternResult {
  return solvePattern(courses, nodeLimit, true);
}

function solvePattern(courses: readonly PatternCourse[], nodeLimit: number, examCompleteOnly: boolean): PatternResult {
  const result: PatternResult = {status:'invalid',option:null,examinedNodes:0,issues:[]};
  if (!Number.isSafeInteger(nodeLimit) || nodeLimit < 1 || nodeLimit > 100000 ||
    !Array.isArray(courses) || courses.length < 1 || courses.length > 40) {
    result.issues.push('تعداد دروس، شناسه‌ها یا سقف جست‌وجو نامعتبر است.');
    return result;
  }
  const rows: Candidate[][] = [];
  const courseIds = new Set<string>();
  const emptyCourses: string[] = [];
  const incompleteExamCourses: string[] = [];
  for (const c of courses as readonly unknown[]) {
    if (!isRecord(c) || !hasId(c.id) || courseIds.has(c.id)) {
      result.issues.push('شناسهٔ درس نامعتبر یا تکراری است.');
      return result;
    }
    const courseId = c.id;
    courseIds.add(courseId);
    const rawGroups = c.groups, lock = c.lockedGroupId;
    if (!Array.isArray(rawGroups) || rawGroups.length > 60 || (lock !== undefined && !hasId(lock))) {
      result.issues.push('گزینه یا قفل نامعتبر برای درس '+courseId);
      return result;
    }
    const groups = new Map<string, Record<string, unknown>>();
    for (const g of rawGroups as unknown[]) {
      if (!isRecord(g) || !hasId(g.id) || groups.has(g.id)) {
        result.issues.push('گزینه یا قفل نامعتبر برای درس '+courseId);
        return result;
      }
      groups.set(g.id,g);
    }
    if (typeof lock === 'string' && !groups.has(lock)) {
      result.issues.push('گزینه یا قفل نامعتبر برای درس '+courseId);
      return result;
    }
    const choices: Candidate[] = [];
    let excludedForExam = false;
    for (const [groupId, g] of groups) {
      if (lock !== undefined && groupId !== lock) continue;
      const parsed = candidate(courseId,groupId,g);
      if (!parsed) {
        result.issues.push('اطلاعات جلسه یا امتحان نامعتبر: '+courseId+' / '+groupId);
        return result;
      }
      if (examCompleteOnly && !parsed.examComplete) excludedForExam = true;
      else choices.push(parsed);
    }
    if (!choices.length) (excludedForExam ? incompleteExamCourses : emptyCourses).push(courseId);
    rows.push(choices.sort((a,b)=>a.groupId.localeCompare(b.groupId)));
  }
  // An empty course proves infeasibility only after all allowed input is valid.
  if (emptyCourses.length || incompleteExamCourses.length) {
    result.issues.push(...emptyCourses.map(id=>'درس بدون گزینه: '+id));
    result.issues.push(...incompleteExamCourses.map(id=>'درس بدون گزینه با اطلاعات کامل امتحان: '+id));
    result.status = 'impossible';
    return result;
  }
  rows.sort((a,b)=>a.length-b.length);
  // The intersection of a course's possible masks is unavoidable. Include
  // those days from every remaining course in the optimistic lower bound.
  const mandatory=Array.from({length:rows.length+1},()=>({physical:0,teaching:0}));
  for(let i=rows.length-1;i>=0;i--){
    const physical=rows[i].reduce((mask,c)=>mask & c.physicalMask,DAY_MASK);
    const teaching=rows[i].reduce((mask,c)=>mask & c.teachingMask,DAY_MASK);
    mandatory[i]={physical:mandatory[i+1].physical|physical,teaching:mandatory[i+1].teaching|teaching};
  }
  let truncated = false;
  const selected: Candidate[] = [];
  function visit(index:number, physical:number, teaching:number) {
    if (truncated) return;
    if (result.option) {
      const p=dayCounts[physical|mandatory[index].physical];
      const t=dayCounts[teaching|mandatory[index].teaching];
      const best=result.option;
      // Adding sessions cannot remove days, but it can fill existing gaps.
      // Zero is the only gap lower bound used here. Equal ranks keep the
      // earlier complete option, so branches unable to improve need no node.
      if(p>best.physicalDays||(p===best.physicalDays&&
        (t>best.teachingDays||(t===best.teachingDays&&best.gapMinutes===0))))return;
    }
    if (result.examinedNodes >= nodeLimit) {truncated=true;return;}
    result.examinedNodes++;
    if (index === rows.length) {
      const option = measure(selected,dayCounts[physical],dayCounts[teaching]);
      if (!result.option || better(option,result.option)) result.option=option;
      return;
    }
    for (const next of rows[index]) {
      // A conflicting candidate has no subtree and can't consume the budget.
      if (selected.some(old=>old.sessions.some(a=>next.sessions.some(b=>overlap(a,b))) ||
        (old.exam !== null && next.exam !== null && examOverlap(old.exam,next.exam)))) continue;
      selected.push(next);
      visit(index+1,physical|next.physicalMask,teaching|next.teachingMask);
      selected.pop();
      if(truncated)return;
    }
  }
  visit(0,0,0);
  result.status = truncated ? (result.option?'approximate':'undetermined') : (result.option?'optimal':'impossible');
  if (result.option && !result.option.examInformationComplete) result.issues.push('اطلاعات امتحان کامل نیست؛ نبود تداخل امتحان تأیید نشده است.');
  return result;
}
