import {describe,it,expect} from 'vitest';
import {initialLandingSample,landingSample,toggleLandingCourse,landingSampleCue} from '../src/brand/landing-sample';
describe('ephemeral landing sample model',()=>{
 it('starts from the existing fixture and derives units, real days and collision state',()=>{
  const ids=initialLandingSample(),sample=landingSample(ids);
  expect(sample.units).toBe(9);expect(sample.conflicts).toEqual([]);expect(sample.courses).toHaveLength(3);
  expect(sample.days.map(day=>day.count)).toEqual([1,1,0,1,0,0]);
  expect(sample.status).toBe('clear');expect(landingSampleCue(ids).mood).toBe('thinking');
 });
 it('derives a real overlapping pair when adding circuits and removes the warning on deselection',()=>{
  const ids=initialLandingSample(),next=toggleLandingCourse(ids,'circuits'),sample=landingSample(next);
  expect(sample.units).toBe(12);expect(sample.conflicts.map(pair=>[pair.first.id,pair.second.id])).toEqual([['math2','circuits']]);
  expect([...sample.conflictIds]).toEqual(['math2','circuits']);expect(sample.days[0]).toMatchObject({count:2,conflict:true});
  expect(sample.status).toBe('conflict');expect(landingSampleCue(next).mood).toBe('review');
  expect(toggleLandingCourse(next,'circuits')).toEqual(ids);expect(landingSample(ids).status).toBe('clear');
 });
 it('has a distinct empty state, rejects unknown IDs, deduplicates fixture choices and does not mutate input',()=>{
  const ids=['math2','math2','unknown'];
  expect(landingSample(ids).selection).toEqual(['math2']);expect(toggleLandingCourse(ids,'unknown')).toEqual(['math2']);
  expect(ids).toEqual(['math2','math2','unknown']);
  expect(landingSample([])).toMatchObject({units:0,status:'empty',courses:[],conflicts:[]});
  expect(landingSampleCue([]).mood).toBe('guide');expect(toggleLandingCourse([],'lab')).toEqual(['lab']);
  expect(initialLandingSample()).toEqual(['math2','physics','logic']);
 });
});
