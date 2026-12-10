import { describe, expect, it, vi } from 'vitest';
import { JsonStudentPlanRepository, type StudentPlanStorage } from '../server/db/student-plan-repository';

const a = { userId: 'synthetic-a', termId: 'term-a' };
const b = { userId: 'synthetic-b', termId: 'term-a' };
const next = { userId: 'synthetic-a', termId: 'term-b' };

function fixture() {
  const save = vi.fn<(onReplaced?: () => void) => void>(onReplaced => onReplaced?.());
  const storage: StudentPlanStorage = { data: {}, save };
  return { storage, save, repository: new JsonStudentPlanRepository(storage) };
}

describe('JSON student plan persistence boundary', () => {
  it('issues stable scoped legacy tokens and rotates even when a write restores the previous payload', () => {
    const { storage, save, repository } = fixture();
    const absent = repository.version(a);
    expect(absent).toMatch(/^[a-f0-9]{64}$/);
    expect(repository.version(a)).toBe(absent);
    expect(repository.version(b)).not.toBe(absent);
    expect(repository.version(next)).not.toBe(absent);
    expect(save).not.toHaveBeenCalled();
    repository.write(a, draft => { draft.journeyStep = 1; });
    const first = repository.version(a);
    repository.write(a, draft => { draft.journeyStep = 1; });
    const second = repository.version(a);
    expect(first).not.toBe(absent);
    expect(second).not.toBe(first);
    save.mockImplementationOnce(() => { throw Error('synthetic disk failure'); });
    expect(repository.write(a, draft => { draft.journeyStep = 2; })).toEqual({ status: 'not-written' });
    expect(repository.version(a)).toBe(second);
    save.mockImplementationOnce(onReplaced => { onReplaced?.(); throw Error('synthetic late failure'); });
    expect(repository.write(a, draft => { draft.journeyStep = 2; })).toEqual({ status: 'uncertain' });
    expect(repository.version(a)).not.toBe(second);
    expect(storage.data.studentPlans![0].journeyStep).toBe(2);
  });

  it('reads an absent scope without changing the storage or writing a phantom plan', () => {
    const { storage, save, repository } = fixture();
    expect(repository.read(a)).toMatchObject({ ...a, selectedOfferingIds: [] });
    expect(storage.data).toEqual({});
    expect(save).not.toHaveBeenCalled();
  });

  it('keeps account and term scopes independent and returns detached snapshots', () => {
    const { storage, repository } = fixture();
    const result = repository.write(a, draft => {
      draft.selectedOfferingIds = ['group-a'];
      draft.coursePriorities = { 'course-a': 1 };
      draft.offeringPriorities = { 'course-a': ['group-a', 'group-b'] };
    });
    expect(result.status).toBe('committed');
    if (result.status !== 'committed') throw Error('Expected commit');
    result.plan.selectedOfferingIds.push('unexpected');
    repository.read(a).offeringPriorities!['course-a'].reverse();
    expect(repository.read(a).selectedOfferingIds).toEqual(['group-a']);
    expect(repository.read(a).offeringPriorities).toEqual({ 'course-a': ['group-a', 'group-b'] });
    expect(repository.read(b).selectedOfferingIds).toEqual([]);
    expect(repository.read(next).selectedOfferingIds).toEqual([]);
    expect(storage.data.studentPlans).toHaveLength(1);
  });

  it('restores absent collection after a failure before replacement', () => {
    const { storage, save, repository } = fixture();
    save.mockImplementationOnce(() => { throw Error('synthetic pre-replacement failure'); });
    expect(repository.write(a, draft => { draft.journeyStep = 3; })).toEqual({ status: 'not-written' });
    expect(storage.data).toEqual({});
  });

  it('restores existing object and optional fields after mutation or pre-replacement failure', () => {
    const { storage, save, repository } = fixture();
    repository.write(a, draft => { draft.wishlistCourseIds = ['course-a']; });
    const row = storage.data.studentPlans![0];
    const before = structuredClone(row);
    expect(repository.write(a, draft => {
      draft.journeyStep = 5;
      draft.wishlistCourseIds!.push('unexpected');
      throw Error('synthetic mutation failure');
    })).toEqual({ status: 'not-written' });
    expect(row).toEqual(before);
    save.mockImplementationOnce(() => { throw Error('synthetic disk failure'); });
    expect(repository.write(a, draft => { draft.coursePriorities = ['course-a']; })).toEqual({ status: 'not-written' });
    expect(storage.data.studentPlans![0]).toBe(row);
    expect(row).toEqual(before);
  });

  it('keeps visible state but returns an uncertain result after replacement', () => {
    const { storage, save, repository } = fixture();
    save.mockImplementationOnce(onReplaced => {
      onReplaced?.();
      throw Error('synthetic late flush failure');
    });
    expect(repository.write(a, draft => { draft.journeyStep = 2; })).toEqual({ status: 'uncertain' });
    expect(repository.read(a).journeyStep).toBe(2);
    expect(repository.read(b).journeyStep).toBeUndefined();
    expect(storage.data.studentPlans).toHaveLength(1);
    expect(repository.write(a, draft => { draft.wishlistCourseIds = ['course-a']; }).status).toBe('committed');
    expect(repository.read(a).journeyStep).toBe(2);
  });

  it('refuses mutation of persisted identity and scope without a disk write', () => {
    const { storage, save, repository } = fixture();
    repository.write(a, () => {});
    const original = repository.read(a);
    save.mockClear();
    for (const change of [
      (draft: typeof original) => { draft.userId = b.userId; },
      (draft: typeof original) => { draft.termId = next.termId; },
      (draft: typeof original) => { draft.id = 'unexpected'; },
    ]) {
      expect(repository.write(a, change)).toEqual({ status: 'not-written' });
      expect(repository.read(a)).toEqual(original);
    }
    expect(save).not.toHaveBeenCalled();
    expect(storage.data.studentPlans).toHaveLength(1);
  });

  it('reads the current backing snapshot instead of retaining a stale array', () => {
    const { storage, repository } = fixture();
    repository.write(a, draft => { draft.journeyStep = 1; });
    storage.data = { studentPlans: [{ ...repository.read(a), journeyStep: 4 }] };
    expect(repository.read(a).journeyStep).toBe(4);
  });
});
