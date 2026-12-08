import { describe, expect, it } from 'vitest';
import { preserveCoursePrioritiesAfterQueueReorder as preserve, promotePrimaryWithFallbacks as promote } from '../src/domain/student-flow-stage';
describe('Registration queue priority preservation',()=>{
  it('only reorders slots that belong to courses with a group',()=>{
    expect(preserve(['math','physics','project'],['math','project','physics'],['physics','math']))
      .toEqual(['physics','project','math']);
  });
  it('keeps an unseen priority in its slot and deduplicates selected courses',()=>{
    expect(preserve(['math','project'],['previous','math'],['math','math','unknown']))
      .toEqual(['previous','math','project']);
  });
  it('inserts a course with no saved rank into the visible queue without shifting other slots',()=>{
    expect(preserve(['math','lab','project'],['math','project'],['lab','math']))
      .toEqual(['lab','project','math']);
  });
  it('preserves the previous primary as the first fallback without duplicates',()=>{
    expect(promote('g3','g1',['g1','g2','g3'])).toEqual(['g3','g1','g2']);
    expect(promote('g1','g1',['g1','g2','g2'])).toEqual(['g1','g2']);
  });
});
