import {describe,it,expect} from 'vitest';
import {hasSavedOfferingReference,offeringIdentityChanged,validOfferingNumericInput} from '../src/domain/offering-reference';
describe('shared offering identity guard',()=>{
 it('checks selected and priority-only references across multiple plans',()=>{
  const plans=[{selectedOfferingIds:['one']},{selectedOfferingIds:[],offeringPriorities:{course:['two']}}];
  expect(hasSavedOfferingReference(plans,'one')).toBe(true);expect(hasSavedOfferingReference(plans,'two')).toBe(true);
  expect(hasSavedOfferingReference(plans,'other')).toBe(false);
 });
 it('protects every identity field and not timetable metadata',()=>{
  const row={termId:'t',campusId:'c',courseId:'a',groupCode:'01'};
  for(const key of Object.keys(row) as (keyof typeof row)[])expect(offeringIdentityChanged(row,{...row,[key]:'new'})).toBe(true);
  expect(offeringIdentityChanged(row,{...row})).toBe(false);
 });
 it('rejects coercive scalar types before numeric conversion',()=>{
  for(const value of [true,false,null,undefined,'',[],{},'1e3','1.2'])expect(validOfferingNumericInput(value)).toBe(false);
  for(const value of [1,0,'12',' 12 '])expect(validOfferingNumericInput(value)).toBe(true);
 });
});
