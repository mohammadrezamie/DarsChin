import {describe,it,expect} from 'vitest';
import {studentPointerPosition} from '../src/brand/student-pointer-motion';
import {readFileSync} from 'node:fs';
describe('student-only pointer animation',()=>{
  it('maps physical pointer position in RTL and LTR without reversing x',()=>{
    expect(studentPointerPosition(0,0,100,100)).toEqual({x:0,y:0,dx:-4,dy:-4});
    expect(studentPointerPosition(50,50,100,100)).toEqual({x:50,y:50,dx:0,dy:0});
    expect(studentPointerPosition(100,100,100,100)).toEqual({x:100,y:100,dx:4,dy:4});
    expect(studentPointerPosition(-10,120,100,100)).toEqual({x:0,y:100,dx:-4,dy:4});
  });
  it('returns a neutral bounded position for invalid geometry',()=>{
    for(const args of [[NaN,10,20,20],[0,0,0,20],[0,0,-1,20],[10,10,Infinity,20]])expect(studentPointerPosition(args[0],args[1],args[2],args[3])).toEqual({x:50,y:50,dx:0,dy:0});
  });
  it('keeps ephemeral pointer handling local and gates reduced motion',()=>{
    const source=readFileSync('src/brand/student-pointer-motion.ts','utf8');
    expect(source).toContain("event.pointerType!=='mouse'");expect(source).toContain('prefers-reduced-motion:no-preference');
    expect(source).not.toMatch(/addEventListener|localStorage|sessionStorage|fetch\(/);
    expect(source).toContain("removeAttribute('data-pointer-active')");
  });
});
