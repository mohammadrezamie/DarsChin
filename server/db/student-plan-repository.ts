import type { StudentPlan } from '../../src/types';
import { createHash, randomUUID } from 'node:crypto';

/** Internal receipt metadata: never include a request payload or token in exports. */
export type StudentPlanOperation = Readonly<{ operationId: string; requestHash: string }>;
export type StudentPlanReceipt = StudentPlanOperation & Readonly<{
  userId: string; termId: string; planVersion: string;
}>;
export const PLAN_RECEIPT_LIMIT = 64;
export const validPlanOperationId = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-f0-9]{32}$/.test(id);
export function planRequestHash(method: string, route: string, version: string, body: unknown): string {
  // Validated JSON from the existing Zod request schemas. Preserve array order.
  function canonical(value: unknown): string {
    if (value === null || typeof value !== 'object') return JSON.stringify(value);
    if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
    const obj = value as Record<string, unknown>;
    return '{' + Object.keys(obj).sort().map(key => JSON.stringify(key) + ':' + canonical(obj[key])).join(',') + '}';
  }
  return createHash('sha256').update(canonical([method, route, version, body])).digest('hex');
}

export type StudentPlanScope = Readonly<{ userId: string; termId: string }>;
export type StudentPlanWriteResult =
  | { status: 'committed'; plan: StudentPlan }
  | { status: 'not-written' }
  | { status: 'uncertain' };

/** Synchronous JSON boundary only; the caller must authorize and validate scope. */
export interface StudentPlanStorage {
  data: { studentPlans?: StudentPlan[]; studentPlanReceipts?: StudentPlanReceipt[] };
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

  /** Stable for absent and legacy rows; includes scope to prevent cross-term reuse. */
  version(scope: StudentPlanScope): string {
    const row = this.storage.data.studentPlans?.find(plan =>
      plan.userId === scope.userId && plan.termId === scope.termId);
    return createHash('sha256').update(JSON.stringify([scope.userId, scope.termId, row ?? null])).digest('hex');
  }

  receipt(scope: StudentPlanScope, operationId: string): StudentPlanReceipt | null {
    const row = this.storage.data.studentPlanReceipts?.find(item =>
      item.userId === scope.userId && item.termId === scope.termId && item.operationId === operationId);
    return row ? { ...row } : null;
  }

  write(scope: StudentPlanScope, change: (plan: StudentPlan) => void, operation?: StudentPlanOperation): StudentPlanWriteResult {
    const previousReceipts = this.storage.data.studentPlanReceipts;
    // Defensive boundary: an already observed operation cannot write again.
    if (operation && (!validPlanOperationId(operation.operationId) ||
        !/^[a-f0-9]{64}$/.test(operation.requestHash) || this.receipt(scope, operation.operationId))) {
      return { status: 'not-written' };
    }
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
      // Each actual write has a distinct server-owned nonce, even if a
      // timestamp is shared or an earlier payload is restored (ABA).
      plan.writeVersion = randomUUID();
      if (operation) {
        const rows = previousReceipts ?? [];
        const own = rows.filter(row => row.userId === scope.userId && row.termId === scope.termId);
        const other = rows.filter(row => row.userId !== scope.userId || row.termId !== scope.termId);
        const entry: StudentPlanReceipt = { ...operation, ...scope, planVersion: this.version(scope) };
        this.storage.data.studentPlanReceipts = [...other, ...own.slice(-(PLAN_RECEIPT_LIMIT - 1)), entry];
      }
      this.storage.save(() => { replaced = true; });
      return { status: 'committed', plan: structuredClone(plan) };
    } catch {
      // The rename may have succeeded before the durability confirmation
      // failed. Do not roll back visible state or falsely acknowledge it.
      if (replaced) return { status: 'uncertain' };
      if (operation) {
        if (previousReceipts === undefined) delete this.storage.data.studentPlanReceipts;
        else this.storage.data.studentPlanReceipts = previousReceipts;
      }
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
