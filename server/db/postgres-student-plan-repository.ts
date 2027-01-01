/**
 * Isolated integration candidate; not selected by HTTP routes.
 * Actor identity must come from trusted authenticated server context.
 * Academic validation must use the same transaction, not stale memory.
 */
import type { StudentPlan } from '../../src/types';
import { createHash } from 'node:crypto';
import { runPostgresTransaction, type PostgresTransaction, type PostgresTransactionPool } from './postgres-transaction.ts';

export type PlanActor = Readonly<{ userId: string; termId: string; sessionVersion: number }>;
export type PlanCommand = Readonly<{ operationId: string; expectedRevision: number; plan: StudentPlan }>;
export type PlanReceipt = Readonly<{ operationId: string; revision: number }>;
export type PlanSnapshot = Readonly<{ revision: number; plan: StudentPlan }>;
export type PlanCommitOutcome =
  | { status: 'committed'; receipt: PlanReceipt }
  | { status: 'conflict' | 'operation-mismatch' | 'denied' | 'invalid' | 'not-committed' | 'uncertain' };
export type PlanReadOutcome<T> =
  | { status: 'found'; value: T }
  | { status: 'missing' | 'denied' | 'invalid' | 'unavailable' };
export type PlanValidator = (tx: PostgresTransaction, actor: PlanActor, plan: StudentPlan) => Promise<boolean>;
export const MAX_REVISION = 2147483647;
export const validId = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 256;
export const validRevision = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_REVISION;
const record = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const ids = (v: unknown): v is string[] => Array.isArray(v) && v.every(validId);
export function validActor(actor: PlanActor): boolean {
  return validId(actor.userId) && validId(actor.termId) && validRevision(actor.sessionVersion);
}
export function validPlan(value: unknown, actor: PlanActor): value is StudentPlan {
  if (!record(value) || !validId(value.id) || value.userId !== actor.userId || value.termId !== actor.termId ||
      !ids(value.selectedOfferingIds) || typeof value.updatedAt !== 'string' || !Number.isFinite(Date.parse(value.updatedAt))) return false;
  const cp = value.coursePriorities;
  if (cp !== undefined && !ids(cp) && !(record(cp) && Object.values(cp).every(v => typeof v === 'number' && Number.isFinite(v)))) return false;
  const op = value.offeringPriorities;
  if (op !== undefined && !(record(op) && Object.values(op).every(ids))) return false;
  if (value.wishlistCourseIds !== undefined && !ids(value.wishlistCourseIds)) return false;
  const step = value.journeyStep;
  if (step !== undefined && !(typeof step === 'number' && Number.isInteger(step) && step >= 0 && step <= 6)) return false;
  return true;
}
// Stable JSON retains array order and missing vs empty fields. Reject
// unsupported values rather than silently dropping them.
export function canonical(value: unknown): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) {
    const parts: string[] = [];
    for (let i = 0; i < value.length; i++) {
      if (!Object.hasOwn(value, i)) throw Error('Sparse JSON array');
      parts.push(canonical(value[i]));
    }
    return '[' + parts.join(',') + ']';
  }
  if (record(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)) {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
  }
  throw Error('Unsupported plan value');
}
const scope = (a: PlanActor): readonly unknown[] => [a.userId, a.termId];
async function authorized(tx: PostgresTransaction, actor: PlanActor): Promise<boolean> {
  const result = await tx.query('SELECT active, term_id, session_version FROM darschin_plan_research.actor WHERE user_id=$1 FOR UPDATE', [actor.userId]);
  const row = result.rows[0];
  return result.rowCount === 1 && row?.active === true && row.term_id === actor.termId && row.session_version === actor.sessionVersion;
}
function revisionOf(row: Record<string, unknown>): number {
  if (!validRevision(row.revision) || row.revision === 0) throw Error('Invalid persisted revision');
  return row.revision;
}
export class PostgresStudentPlanRepository {
  private readonly pool: PostgresTransactionPool;
  private readonly validate: PlanValidator;
  constructor(pool: PostgresTransactionPool, validate: PlanValidator) {
    this.pool = pool;
    this.validate = validate;
  }
  async read(input: PlanActor): Promise<PlanReadOutcome<PlanSnapshot>> {
    const actor = { ...input };
    if (!validActor(actor)) return { status: 'invalid' };
    const result = await runPostgresTransaction<PlanReadOutcome<PlanSnapshot>>(this.pool, async tx => {
      if (!await authorized(tx, actor)) return { status: 'denied' };
      const row = (await tx.query('SELECT plan_id, revision, payload FROM darschin_plan_research.plan WHERE user_id=$1 AND term_id=$2', scope(actor))).rows[0];
      if (!row) return { status: 'missing' };
      if (!validPlan(row.payload, actor) || row.payload.id !== row.plan_id) throw Error('Invalid stored plan');
      return { status: 'found', value: { revision: revisionOf(row), plan: structuredClone(row.payload) } };
    });
    return result.status === 'committed' ? result.value : { status: 'unavailable' };
  }
  async receipt(input: PlanActor, operationId: string): Promise<PlanReadOutcome<PlanReceipt>> {
    const actor = { ...input };
    if (!validActor(actor) || !validId(operationId)) return { status: 'invalid' };
    const result = await runPostgresTransaction<PlanReadOutcome<PlanReceipt>>(this.pool, async tx => {
      if (!await authorized(tx, actor)) return { status: 'denied' };
      const row = (await tx.query('SELECT revision FROM darschin_plan_research.receipt WHERE user_id=$1 AND term_id=$2 AND operation_id=$3', [...scope(actor), operationId])).rows[0];
      return row ? { status: 'found', value: { operationId, revision: revisionOf(row) } } : { status: 'missing' };
    });
    // Missing is not proof that an ambiguous write failed.
    return result.status === 'committed' ? result.value : { status: 'unavailable' };
  }
  async commit(input: PlanActor, command: PlanCommand): Promise<PlanCommitOutcome> {
    const actor = { ...input };
    const operationId = command.operationId, expectedRevision = command.expectedRevision;
    if (!validActor(actor) || !validId(operationId) || !validRevision(expectedRevision) || expectedRevision === MAX_REVISION) return { status: 'invalid' };
    let encoded: string;
    let plan: StudentPlan;
    try {
      encoded = canonical(command.plan);
      const parsed: unknown = JSON.parse(encoded);
      if (!validPlan(parsed, actor)) return { status: 'invalid' };
      plan = parsed;
    } catch { return { status: 'invalid' }; }
    const fingerprint = createHash('sha256').update(canonical([expectedRevision, plan])).digest('hex');
    const result = await runPostgresTransaction<PlanCommitOutcome>(this.pool, async tx => {
      if (!await authorized(tx, actor)) return { status: 'denied' };
      const prior = (await tx.query('SELECT revision, request_hash FROM darschin_plan_research.receipt WHERE user_id=$1 AND term_id=$2 AND operation_id=$3', [...scope(actor), operationId])).rows[0];
      if (prior) return prior.request_hash === fingerprint
        ? { status: 'committed', receipt: { operationId, revision: revisionOf(prior) } }
        : { status: 'operation-mismatch' };
      const current = (await tx.query('SELECT plan_id, revision FROM darschin_plan_research.plan WHERE user_id=$1 AND term_id=$2 FOR UPDATE', scope(actor))).rows[0];
      if ((current ? revisionOf(current) : 0) !== expectedRevision) return { status: 'conflict' };
      if (current && current.plan_id !== plan.id) return { status: 'invalid' };
      if (!await this.validate(tx, actor, structuredClone(plan))) return { status: 'denied' };
      const revision = expectedRevision + 1;
      const write = current
        ? await tx.query('UPDATE darschin_plan_research.plan SET revision=$3, payload=$4::jsonb WHERE user_id=$1 AND term_id=$2 AND revision=$5', [...scope(actor), revision, encoded, expectedRevision])
        : await tx.query('INSERT INTO darschin_plan_research.plan(user_id,term_id,plan_id,revision,payload) VALUES ($1,$2,$3,$4,$5::jsonb)', [...scope(actor), plan.id, revision, encoded]);
      if (write.rowCount !== 1) throw Error('Plan write did not affect exactly one row');
      await tx.query('INSERT INTO darschin_plan_research.receipt(user_id,term_id,operation_id,revision,request_hash) VALUES ($1,$2,$3,$4,$5)', [...scope(actor), operationId, revision, fingerprint]);
      await tx.query('INSERT INTO darschin_plan_research.audit(user_id,term_id,operation_id,revision) VALUES ($1,$2,$3,$4)', [...scope(actor), operationId, revision]);
      return { status: 'committed', receipt: { operationId, revision } };
    });
    return result.status === 'committed' ? result.value : result;
  }
}
