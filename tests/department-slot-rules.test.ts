import {describe,it,expect} from 'vitest';
import {generateDepartmentSlots,confirmedDepartmentSlots,departmentClock,type DepartmentSlotRule} from '../src/domain/department-slot-rules';
const three:DepartmentSlotRule={credits:3,minutesPerCredit:50,start:'08:00',end:'18:30',breakRule:{kind:'interval',start:'12:10',end:'12:40'},verified:true};
describe('explicit department credit timing rules',()=>{
 it('generates the four exact three-credit slots with 150 minutes teaching and 180 occupied across break',()=>{
  const result=generateDepartmentSlots(three);expect(result.issues).toEqual([]);
  expect(result.slots.map(s=>[departmentClock(s.start),departmentClock(s.end)])).toEqual([['08:00','10:30'],['10:30','13:30'],['13:30','16:00'],['16:00','18:30']]);
  expect(result.slots[1]).toMatchObject({instructionMinutes:150,occupiedMinutes:180,teachingSegments:[{start:630,end:730},{start:760,end:810}]});
 });
 it('keeps independently unknown break and end provisional; never uses three-credit break',()=>{
  const rule:DepartmentSlotRule={...three,credits:2,end:null,draftEnd:'18:30',breakRule:{kind:'unknown'},verified:false};
  const r=generateDepartmentSlots(rule);expect(r.issues).toEqual(['unknown-end','unknown-break','unverified-rule']);
  expect(r.slots.slice(0,2).map(s=>[departmentClock(s.start),departmentClock(s.end)])).toEqual([['08:00','09:40'],['09:40','11:20']]);
  expect(r.slots.every(s=>s.provisional)).toBe(true);expect(confirmedDepartmentSlots(rule)).toEqual([]);
  expect(generateDepartmentSlots({...rule,draftEnd:null}).slots).toEqual([]);
 });
 it('does not infer duration for practical rules or allow invalid breaks',()=>{
  expect(generateDepartmentSlots({...three,minutesPerCredit:null}).slots).toEqual([]);
  expect(generateDepartmentSlots({...three,breakRule:{kind:'interval',start:'13:00',end:'12:00'}}).issues).toEqual(['invalid-rule']);
  expect(confirmedDepartmentSlots({...three,verified:false})).toEqual([]);
 });
 it('skips break exactly at a boundary and never returns partial classes',()=>{
  const r=generateDepartmentSlots({...three,credits:1,start:'08:00',end:'10:30',breakRule:{kind:'interval',start:'08:50',end:'09:10'}});
  expect(r.slots.map(s=>[departmentClock(s.start),departmentClock(s.end)])).toEqual([['08:00','08:50'],['09:10','10:00']]);
 });
});
