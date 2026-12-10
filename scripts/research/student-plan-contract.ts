/** Research-only reference, not wired to API or production persistence. */
export type Scope = Readonly<{ userId: string; termId: string }>;
// Full mutable payload from StudentPlan, not its server-owned identity/timestamp.
// A command is a complete validated replacement, not a patch. API adapters
// must merge partial route updates against the observed revision before commit.
type CoursePriorities = readonly string[] | Readonly<Record<string, number>>;
type OfferingPriorities = Readonly<Record<string, readonly string[]>>;
export type Plan = Readonly<{
  selectedOfferingIds: readonly string[];
  coursePriorities?: CoursePriorities;
  offeringPriorities?: OfferingPriorities;
  wishlistCourseIds?: readonly string[];
  journeyStep?: number;
}>;
export type Receipt = Readonly<{ operationId: string; revision: number }>;
export type Command = Readonly<{ operationId: string; expectedRevision: number; plan: Plan }>;
export type Outcome =
  | { status: 'committed'; receipt: Receipt }
  | { status: 'conflict' }
  | { status: 'operation-mismatch' }
  | { status: 'unknown' };
export type Snapshot = Readonly<{ revision: number; plan: Plan }>;
// A real adapter must bind scope from authenticated server context, recheck
// authorization and validated academic rules, and commit plan+receipt atomically.
// A missing receipt is not evidence that an uncertain write failed.
export interface ScopedPlanStore {
  read(): Promise<Snapshot | null>;
  receipt(operationId: string): Promise<Receipt | null>;
  commit(command: Command): Promise<Outcome>;
}
export interface PlanStore {
  forAuthorizedScope(scope: Scope): ScopedPlanStore;
}
type Entry = { snapshot: Snapshot; operations: Map<string, { command: Command; receipt: Receipt }> };
const clone = <T>(value: T): T => structuredClone(value);
function sameIds(a: readonly string[] | undefined, b: readonly string[] | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  return a.length === b.length && a.every((value, i) => value === b[i]);
}
function sameRecord<T>(
  a: Readonly<Record<string, T>> | undefined,
  b: Readonly<Record<string, T>> | undefined,
  equal: (x: T, y: T) => boolean,
): boolean {
  if (a === undefined || b === undefined) return a === b;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length &&
    keys.every(key => Object.hasOwn(b, key) && equal(a[key], b[key]));
}
function isOrdered(value: CoursePriorities): value is readonly string[] {
  return Array.isArray(value);
}
function samePriorities(a: CoursePriorities | undefined, b: CoursePriorities | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  if (isOrdered(a)) return isOrdered(b) && sameIds(a, b);
  return !isOrdered(b) && sameRecord(a, b, (x, y) => Object.is(x, y));
}
function sameCommand(a: Command, b: Command): boolean {
  return a.expectedRevision === b.expectedRevision &&
    a.plan.journeyStep === b.plan.journeyStep &&
    sameIds(a.plan.selectedOfferingIds, b.plan.selectedOfferingIds) &&
    sameIds(a.plan.wishlistCourseIds, b.plan.wishlistCourseIds) &&
    samePriorities(a.plan.coursePriorities, b.plan.coursePriorities) &&
    sameRecord(a.plan.offeringPriorities, b.plan.offeringPriorities, sameIds);
}
/** Test oracle only: no disk, no durable receipts, no authorization implementation. */
export class MemoryPlanStore implements PlanStore {
  private readonly entries = new Map<string, Entry>();
  forAuthorizedScope(scope: Scope): ScopedPlanStore {
    if (!scope.userId.trim() || !scope.termId.trim()) throw new TypeError('Invalid scope');
    const key = JSON.stringify([scope.userId, scope.termId]);
    return {
      read: async () => clone(this.entries.get(key)?.snapshot ?? null),
      receipt: async id => clone(this.entries.get(key)?.operations.get(id)?.receipt ?? null),
      commit: async input => {
        const command = clone(input);
        if (!command.operationId.trim() || !Number.isSafeInteger(command.expectedRevision) || command.expectedRevision < 0) {
          throw new TypeError('Invalid operation metadata');
        }
        const current = this.entries.get(key);
        const existing = current?.operations.get(command.operationId);
        if (existing) return sameCommand(existing.command, command)
          ? { status: 'committed', receipt: clone(existing.receipt) }
          : { status: 'operation-mismatch' };
        if ((current?.snapshot.revision ?? 0) !== command.expectedRevision) return { status: 'conflict' };
        const revision = command.expectedRevision + 1;
        if (!Number.isSafeInteger(revision)) throw new RangeError('Revision exhausted');
        const receipt = { operationId: command.operationId, revision };
        const operations = new Map(current?.operations);
        operations.set(command.operationId, { command, receipt });
        this.entries.set(key, { snapshot: { revision, plan: command.plan }, operations });
        return { status: 'committed', receipt: clone(receipt) };
      },
    };
  }
}
