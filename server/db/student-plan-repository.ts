import type { StudentPlan } from '../../src/types';

export type StudentPlanScope = Readonly<{ userId: string; termId: string }>;
export type StudentPlanWriteResult =
  | { status: 'committed'; plan: StudentPlan }
  | { status: 'not-written' }
  | { status: 'uncertain' };

/** Synchronous JSON boundary only; the caller must authorize and validate scope. */
export interface StudentPlanStorage {
  data: { studentPlans?: StudentPlan[] };
  save(onReplaced?: () => void): void;
}

export function blankStudentPlan(userId: string, termId: string): StudentPlan {
  return {
    id: `plan-${userId}-${termId}`, userId, termId,
    selectedOfferingIds: [], coursePriorities: {}, offeringPriorities: {},
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Keeps HTTP validation separate from persistence. This is not a SQL adapter
 * or a multi-process transaction implementation.
 */
export class JsonStudentPlanRepository {
  constructor(private readonly storage: StudentPlanStorage) {}

  read(scope: StudentPlanScope): StudentPlan {
    const row = this.storage.data.studentPlans?.find(plan =>
      plan.userId === scope.userId && plan.termId === scope.termId);
    return row ? structuredClone(row) : blankStudentPlan(scope.userId, scope.termId);
  }

  write(scope: StudentPlanScope, change: (plan: StudentPlan) => void): StudentPlanWriteResult {
    const previousRows = this.storage.data.studentPlans;
    const old = previousRows?.find(row => row.userId === scope.userId && row.termId === scope.termId);
    const before = old ? structuredClone(old) : null;
    const plan = old ?? blankStudentPlan(scope.userId, scope.termId);
    let replaced = false;
    try {
      change(plan);
      // A persistence caller cannot move a plan to a different account/term
      // or change its identity through an ordinary mutation.
      if (plan.userId !== scope.userId || plan.termId !== scope.termId ||
          plan.id !== (before?.id ?? `plan-${scope.userId}-${scope.termId}`)) {
        throw new Error('Student plan identity changed');
      }
      if (!old) {
        this.storage.data.studentPlans = [...(previousRows ?? []), plan];
      }
      this.storage.save(() => { replaced = true; });
      return { status: 'committed', plan: structuredClone(plan) };
    } catch {
      // The rename may have succeeded before the durability confirmation
      // failed. Do not roll back visible state or falsely acknowledge it.
      if (replaced) return { status: 'uncertain' };
      if (!old) {
        if (previousRows === undefined) delete this.storage.data.studentPlans;
        else this.storage.data.studentPlans = previousRows;
      } else {
        for (const key of Object.keys(plan) as Array<keyof StudentPlan>) {
          if (!(key in before!)) delete (plan as unknown as Record<string, unknown>)[key];
        }
        Object.assign(plan, before!);
      }
      return { status: 'not-written' };
    }
  }
}
