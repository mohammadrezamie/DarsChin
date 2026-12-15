import type {
  AcademicRule, AcademicRuleNode, CourseEligibilityResult, StudentAcademicProfile,
  StudentPassedCourse,
} from '../types';

import { readDependencySources } from './course-dependency-insights';
import { selectedGroupsByCourse } from './student-flow-stage';

/**
 * Planning aid for the *manual* Me’yar registration workflow.
 * Eligibility is still decided by the server and the university portal.
 * Enforces before-target sequencing ONLY for configured, scope-matching corequisites.
 */
export interface RegistrationStep {
  courseId: string;
  courseName: string;
  /** Code displayed by the catalog or actually seen on the imported offering. */
  copyCode: string | null;
  /** The code came from an offering import, not necessarily an official portal confirmation. */
  codeFromOffering: boolean;
  groupCode: string;
  offeringId: string;
  requestedRank: number;
  effectiveRank: number;
  advancedForCorequisite: boolean;
  dependencyNames: string[];
  dependencyCourseIds: string[];
  warnings: string[];
  ready: boolean;
  ambiguousPrimary?: true;
}
export interface RegistrationQueue {
  steps: RegistrationStep[];
  hasCycle: boolean;
  hasUnresolvedRules: boolean;
  /** Selected IDs with no unique matching report row; no guessed course identity. */
  unresolvedOfferingIds: string[];
}

/** Describes the existing quick-copy gate without changing eligibility or progress. */
export function registrationQueueCopyState(input: {
  total: number;
  marked: number;
  unverifiedCount?: number;
  ambiguousCount?: number;
  missingCourseCount?: number;
  refreshing?: boolean;
  saving: boolean;
  sorting: boolean;
  checking: boolean;
  rulesReady: boolean;
  next: Pick<RegistrationStep, 'codeFromOffering'> | undefined;
}) {
  const partial = (input.unverifiedCount ?? 0) > 0 || (input.ambiguousCount ?? 0) > 0 || (input.missingCourseCount ?? 0) > 0;
  if (input.refreshing) return 'checking';
  if (input.saving) return 'saving';
  if (!input.total && !partial) return 'empty';
  if (input.sorting) return 'sorting';
  if (input.checking) return 'checking';
  if (partial && !input.next) return 'partial';
  if (input.marked === input.total) return 'marked';
  if (!input.rulesReady) return 'manual';
  if (!input.next) return 'unavailable';
  return input.next.codeFromOffering ? 'ready' : 'verify-catalog';
}

type Choice = { prerequisites: string[]; missing: string[]; notes: string[] };

const successful = (row: StudentPassedCourse) =>
  row.status !== 'FAILED' && row.status !== 'ABSENT' &&
  (row.grade === undefined || Number(row.grade) >= 10);

/** Never arbitrarily enforce every operand of an OR expression. */
function resolveRequirement(
  node: AcademicRuleNode,
  passed: Set<string>,
  planned: Set<string>,
  names: Map<string, string>,
): Choice {
  if (node.type === 'COURSE') {
    const id = node.courseId;
    if (!id) return { prerequisites: [], missing: [], notes: ['قانون دارای شناسهٔ درس نامعتبر است.'] };
    if (passed.has(id)) return { prerequisites: [], missing: [], notes: [] };
    if (planned.has(id)) return { prerequisites: [id], missing: [], notes: [] };
    return { prerequisites: [], missing: [names.get(id) || id], notes: [] };
  }
  if (node.type !== 'GROUP' || !Array.isArray(node.operands) || node.operands.length === 0) {
    return { prerequisites: [], missing: [], notes: ['ساختار قانون باید توسط مدیر آموزش بررسی شود.'] };
  }
  const choices = node.operands.map(child => resolveRequirement(child, passed, planned, names));
  if (node.operator === 'AND') return {
    prerequisites: [...new Set(choices.flatMap(x => x.prerequisites))],
    missing: [...new Set(choices.flatMap(x => x.missing))],
    notes: choices.flatMap(x => x.notes),
  };
  if (node.operator === 'OR') {
    if (choices.some(x => x.prerequisites.length === 0 && x.missing.length === 0 && x.notes.length === 0)) {
      return { prerequisites: [], missing: [], notes: [] }; // already passed
    }
    const selectedChoices = choices.filter(x =>
      x.prerequisites.length > 0 && x.missing.length === 0 && x.notes.length === 0);
    if (selectedChoices.length === 1) return selectedChoices[0];
    if (selectedChoices.length > 1) return {
      ...selectedChoices[0],
      notes: ['قانون «یا»: یکی از همنیازهای انتخاب‌شده کافی است؛ مسیر انتخابی را بررسی کن.'],
    };
    return {
      prerequisites: [], missing: [],
      notes: ['همنیاز جایگزین (یا/OR) هنوز در برنامه تعیین نشده یا قانون مبهم است.'],
    };
  }
  return { prerequisites: [], missing: [], notes: ['عملگر رابطهٔ درسی نامعتبر است.'] };
}

export function buildRegistrationQueue(input: {
  evaluations: CourseEligibilityResult[];
  selectedOfferingIds: string[];
  preferredCourseIds: string[];
  rules: AcademicRule[];
  passedCourses: StudentPassedCourse[];
  profile: Pick<StudentAcademicProfile, 'majorId' | 'entryYearId' | 'selectedTrackId'>;
}): RegistrationQueue {
  const { evaluations, selectedOfferingIds, preferredCourseIds, rules, passedCourses, profile } = input;
  const frequency=new Map<string,number>();
  for(const row of evaluations)frequency.set(row.offeringId,(frequency.get(row.offeringId)??0)+1);
  const unresolvedOfferingIds=[...new Set(selectedOfferingIds)].filter(id=>frequency.get(id)!==1);
  const selected=selectedGroupsByCourse(selectedOfferingIds,evaluations.filter(row=>frequency.get(row.offeringId)===1));
  const ranks = new Map(preferredCourseIds.map((id, i) => [id, i]));
  const requested = [...selected.keys()].sort((a,b) =>
    (ranks.get(a) ?? Number.MAX_SAFE_INTEGER) - (ranks.get(b) ?? Number.MAX_SAFE_INTEGER));
  const selectedSet = new Set(requested);
  const passed = new Set(passedCourses.filter(successful).map(x => x.courseId));
  const names = new Map(evaluations.map(row => [row.courseId, row.courseName]));
  const warnings = new Map(requested.map(id => [id, [] as string[]]));
  const dependencies = new Map(requested.map(id => [id, new Set<string>()]));
  const applicable = rules.filter(rule =>
    (!rule.majorId || rule.majorId === profile.majorId) &&
    (!rule.entryYearId || rule.entryYearId === profile.entryYearId) &&
    (!rule.trackId || rule.trackId === profile.selectedTrackId));
  const unresolved = { value: unresolvedOfferingIds.length>0 };
  for (const rule of applicable) {
    if (!selectedSet.has(rule.targetCourseId)) continue;
    const target = rule.targetCourseId;
    // A persisted tree can predate today's write validation. Do not interpret
    // only the readable half of a malformed AND/OR rule as registration advice.
    if ((rule.relationshipType === 'COREQUISITE' || rule.relationshipType === 'PREREQUISITE') &&
        !readDependencySources(rule.expression)) {
      unresolved.value = true;
      warnings.get(target)?.push('ساختار قانون باید توسط مدیر آموزش بررسی شود.');
      continue;
    }
    if (rule.relationshipType === 'COREQUISITE') {
      const resolved = resolveRequirement(rule.expression, passed, selectedSet, names);
      resolved.prerequisites.forEach(id => { if (id !== target) dependencies.get(target)?.add(id); });
      const problem = [
        ...resolved.missing.map(name => `همنیاز «${name}» پاس نشده و در برنامه انتخاب نشده است.`),
        ...resolved.notes,
      ];
      if (problem.length) unresolved.value = true;
      warnings.get(target)?.push(...problem);
      if (resolved.prerequisites.includes(target)) {
        unresolved.value = true;
        warnings.get(target)?.push('قانون همنیاز به خود درس ارجاع می‌دهد؛ اصلاح قانون لازم است.');
      }
    } else if (rule.relationshipType === 'PREREQUISITE') {
      // Passing a prerequisite is an *academic* condition, not a sequencing shortcut.
      const resolved = resolveRequirement(rule.expression, passed, new Set(), names);
      if (resolved.missing.length || resolved.notes.length) {
        unresolved.value = true;
        warnings.get(target)?.push('پیش‌نیاز این درس نیاز به بررسی دارد؛ اخذ آن در همین ترم به‌تنهایی جای قبولی قبلی را نمی‌گیرد.');
        warnings.get(target)?.push(...resolved.notes);
      }
    }
  }
  // Stable Kahn topological ordering: user's preference wins wherever no edge exists.
  const ordered: string[] = [];
  const remaining = new Set(requested);
  while (remaining.size) {
    const next = requested.find(id => remaining.has(id) &&
      [...(dependencies.get(id) || [])].every(parent => !remaining.has(parent)));
    if (!next) break;
    ordered.push(next);
    remaining.delete(next);
  }
  const hasCycle = remaining.size > 0;
  if (hasCycle) {
    unresolved.value = true;
    for (const id of remaining) warnings.get(id)?.push('چرخه در وابستگی همنیازها وجود دارد؛ ترتیب ایمن قابل محاسبه نیست.');
    ordered.push(...requested.filter(id => remaining.has(id))); // no silent loss
  }
  const ambiguousCourses=new Set([...selected.entries()].filter(([,groups])=>groups.length>1).map(([id])=>id));
  const steps = ordered.map((id, index): RegistrationStep => {
    const groups=selected.get(id)!;
    const o=groups[0],ambiguous=groups.length>1;
    const explicit = typeof o.rawCourseCode === 'string' ? o.rawCourseCode.trim() : '';
    const catalog = typeof o.courseCode === 'string' ? o.courseCode.trim() : '';
    const validCode=(value:string)=>Boolean(value)&&!/^[-–—؟?]+$/.test(value)&&value!=='نامشخص';
    const code = validCode(explicit)?explicit:validCode(catalog)?catalog:'';
    const fromOffering=validCode(explicit);
    const group=typeof o.groupCode==='string'?o.groupCode.trim():'';
    const validGroup=validCode(group);
    const problems = [...(warnings.get(id) || [])];
    const unresolvedPrimaryDependency=[...(dependencies.get(id)||[])].some(dep=>ambiguousCourses.has(dep));
    if(unresolvedPrimaryDependency){unresolved.value=true;problems.push('گروه اول یکی از همنیازهای این درس مشخص نشده است.');}
    // A code is not permission to select an ineligible offering. Honor the
    // evaluated eligibility report rather than inventing academic exceptions.
    const blocked = !o.canSelect || !o.isEligible || o.overallStatus !== 'AVAILABLE';
    if (ambiguous) {
      unresolved.value = true;
      problems.push('برای این درس بیش از یک گروه در برنامه ذخیره شده است؛ ابتدا گروه اول را دوباره مشخص کن.');
    }
    if (!ambiguous && blocked) {
      unresolved.value = true;
      problems.push(`این گروه در گزارش فعلی قابل اخذ نیست: ${o.primaryReason || 'نیازمند بررسی شرایط آموزشی است.'}`);
    }
    if (!ambiguous && !fromOffering) problems.push('کد از کاتالوگ/تطبیق درس آمده و برای ثبت در سامانهٔ معیار تأیید نشده؛ قبل از جست‌وجو کد ارائه را کنترل کن.');
    if (!ambiguous && !code) {
      unresolved.value = true;
      problems.push('کد این درس نامشخص است؛ ابتدا کد رسمی ارائه را تأیید کن.');
    }
    if(!ambiguous&&!validGroup){
      unresolved.value=true;
      problems.push('شمارهٔ گروه ارائه نامشخص است؛ ابتدا شمارهٔ واقعی گروه را بررسی کن.');
    }
    // A synthetic demo code is visible as a sample only; it cannot be a
    // quick-registration action in the real Me’yar portal.
    if (!ambiguous && /^DEMO[-_]/i.test(code)) {
      unresolved.value = true;
      problems.push('این کد نمایشی DEMO است و برای ثبت واقعی در سامانهٔ معیار معتبر نیست.');
    }
    const requestedRank = requested.indexOf(id) + 1;
    return {
      courseId: id, courseName: o.courseName,
      copyCode: ambiguous ? null : code || null, codeFromOffering: !ambiguous && fromOffering,
      groupCode: ambiguous || !validGroup ? '' : group, offeringId: ambiguous ? '' : o.offeringId, requestedRank,
      ...(ambiguous ? { ambiguousPrimary: true as const } : {}),
      effectiveRank: index + 1, advancedForCorequisite: index + 1 !== requestedRank,
      dependencyNames: [...(dependencies.get(id) || [])].map(dep => names.get(dep) || dep),
      dependencyCourseIds: [...(dependencies.get(id) || [])],
      warnings: [...new Set(problems)],
      // Only the unresolved cycle and courses that depend on it stay locked.
      ready: !ambiguous && !unresolvedPrimaryDependency && !remaining.has(id) && !blocked && !problems.some(text =>
        !text.startsWith('کد از کاتالوگ/تطبیق')),
    };
  });
  return { steps, hasCycle, hasUnresolvedRules: unresolved.value, unresolvedOfferingIds };
}
