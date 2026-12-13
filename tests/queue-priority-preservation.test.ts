import { describe, expect, it } from 'vitest';
import { preserveCoursePrioritiesAfterQueueReorder as preserve, promotePrimaryWithFallbacks as promote, reorderVisibleFallbacks as reorder } from '../src/domain/student-flow-stage';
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


describe('partial teacher report priority preservation',()=>{
 const row=(offeringId:string,courseId='math')=>({offeringId,courseId} as import('../src/types').CourseEligibilityResult);
 const rows=[row('primary'),row('a'),row('b'),row('foreign','physics')];
 const previous=['primary','a','unreported','b','last-unreported'];
 it('swaps only visible slots, preserves missing entries and the actual primary',()=>{
  expect(reorder('math',['primary'],rows,previous,['primary','b','a'])).toEqual(['primary','b','unreported','a','last-unreported']);
  expect(previous).toEqual(['primary','a','unreported','b','last-unreported']);
 });
 it('rejects additions, omissions, duplicate and foreign IDs rather than silently deleting priorities',()=>{
  for(const order of [['a'],['a','a'],['b','foreign'],['b','a','unreported'],['b','a','foreign']])
   expect(reorder('math',['primary'],rows,previous,order)).toBeNull();
 });
 it('refuses ambiguous primary and duplicate report identities',()=>{
  expect(reorder('math',['primary','a'],rows,previous,['b','a'])).toBeNull();
  expect(reorder('math',['primary'],[...rows,row('a')],previous,['b','a'])).toBeNull();
 });
 it('keeps hidden entries without inventing a primary and normalizes legacy duplicate priorities',()=>{
  expect(reorder('math',[],rows,['a','unreported','b','a'],['b','a'])).toEqual(['b','unreported','a']);
  expect(reorder('math',['primary'],rows,['unreported','a','a','b'],['b','a'])).toEqual(['primary','unreported','b','a']);
 });
});
