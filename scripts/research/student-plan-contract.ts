/** Research-only reference, not wired to API or production persistence. */
export type Scope = Readonly<{ userId: string; termId: string }>;
export type Plan = Readonly<{ selectedOfferingIds: readonly string[]; wishlistCourseIds: readonly string[]; journeyStep: number }>;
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
function sameCommand(a: Command, b: Command): boolean {
  const sameIds = (x: readonly string[], y: readonly string[]) => x.length === y.length && x.every((v, i) => v === y[i]);
  return a.expectedRevision === b.expectedRevision && a.plan.journeyStep === b.plan.journeyStep &&
    sameIds(a.plan.selectedOfferingIds, b.plan.selectedOfferingIds) && sameIds(a.plan.wishlistCourseIds, b.plan.wishlistCourseIds);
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
