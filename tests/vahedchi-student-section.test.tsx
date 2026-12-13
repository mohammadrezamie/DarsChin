import React from 'react';
import {describe,it,expect,vi} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {STUDENT_WORKSPACE_IDS} from '../src/utils/student-workspace-navigation';
import {studentSectionDetail} from '../src/brand/workspace-cockpit-model';
import {VahedchiStudentSectionBar} from '../src/brand/VahedchiStudentSectionBar';
import {playStudentSectionMotion} from '../src/brand/student-section-motion';

describe('student-only native navigation polish',()=>{
  it('covers every actual student destination without inventing authorization or progress',()=>{
    for(const id of STUDENT_WORKSPACE_IDS){
      const detail=studentSectionDetail(id);
      expect(detail.length).toBeGreaterThan(10);
      const html=renderToStaticMarkup(<VahedchiStudentSectionBar active={id} label="بخش نمونه" onReturn={()=>{}}/>);
      expect(html).toContain('data-student-section="'+id+'"');
      expect(html).toContain(detail);expect(html).toContain('بازگشت به پیشخوان');
    }
  });
  it('uses a bounded native animation only on the supplied decoration and fails open',()=>{
    const result={cancel:vi.fn()} as unknown as Animation;
    const animate=vi.fn(()=>result),element={animate} as unknown as HTMLElement;
    expect(playStudentSectionMotion(element,{matches:false},{matches:false})).toBe(result);
    expect(animate).toHaveBeenCalledWith(expect.any(Array),expect.objectContaining({duration:220,fill:'none'}));
    expect(playStudentSectionMotion(element,{matches:true},{matches:false})).toBeNull();
    expect(playStudentSectionMotion(element,{matches:false},{matches:true})).toBeNull();
    expect(animate).toHaveBeenCalledTimes(1);
    expect(playStudentSectionMotion({} as HTMLElement,{matches:false},{matches:false})).toBeNull();
    expect(playStudentSectionMotion({animate:()=>{throw Error('unsupported');}} as unknown as HTMLElement,{matches:false},{matches:false})).toBeNull();
  });
});
