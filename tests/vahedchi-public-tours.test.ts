import {describe,it,expect} from 'vitest';
import {publicRecordSummary,movePublicQueue,publicQueueSummary,publicGroupComparison,publicDemandSummary} from '../src/brand/public-tour-sample';
describe('public product tours use bounded fictional data',()=>{
 it('counts unique known record rows only',()=>{
  expect(publicRecordSummary(['math1','math1','physics1','unknown'])).toEqual({passed:2,total:4,units:6});
  expect(publicRecordSummary([])).toEqual({passed:0,total:4,units:0});
 });
 it('reorders known courses and respects boundaries and manual marks',()=>{
  const initial=['math2','physics','logic'];
  expect(movePublicQueue(initial,'math2',-1)).toEqual(initial);
  expect(movePublicQueue(initial,'physics',-1)).toEqual(['physics','math2','logic']);
  expect(movePublicQueue(['math2','unknown','math2'],'unknown',1)).toEqual(['math2']);
  expect(publicQueueSummary(initial,['math2','math2','unknown'])).toEqual({total:3,marked:1,units:9});
 });
 it('compares two sample groups to the existing sample class',()=>{
  expect(publicGroupComparison('A').overlap).toBe(true);
  expect(publicGroupComparison('B').overlap).toBe(false);
  expect(publicGroupComparison('unknown').group.id).toBe('A');
 });
 it('filters demand and never invents request counts',()=>{
  expect(publicDemandSummary('all').total).toBe(6);
  for(const entry of ['۱۴۰۲','۱۴۰۳'] as const){const s=publicDemandSummary(entry);expect(s.total).toBe(3);expect(s.counts.reduce((sum,row)=>sum+row[1],0)).toBe(s.total);}
 });
});
