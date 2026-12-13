import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {CalendarDays,BookOpen} from 'lucide-react';
import {studentCockpitActions,adminCockpitActions,displayCockpitCount} from '../src/brand/workspace-cockpit-model';
import {VahedchiStudentCockpit,VahedchiAdminCockpit} from '../src/brand/VahedchiWorkspaceCockpit';
describe('VAHEDCHI preview workspace cockpit',()=>{
  it('only exposes available student demand access and existing admin items',()=>{
    expect(studentCockpitActions(false).some(x=>x.id==='demand')).toBe(false);
    expect(studentCockpitActions(true).some(x=>x.id==='demand')).toBe(true);
    const allowed=[{id:'demand' as const},{id:'curricula' as const},{id:'logs' as const}];
    expect(adminCockpitActions(allowed,true).map(x=>x.id)).toEqual(['demand']);
    expect(adminCockpitActions(allowed,false).map(x=>x.id)).toEqual(['demand','curricula']);
    expect(adminCockpitActions([],false)).toEqual([]);
  });
  it('does not present missing values as verified zero',()=>{
    for(const v of [undefined,null,NaN,-1,Infinity,1.5])expect(displayCockpitCount(v)).toBe('—');
    expect(displayCockpitCount(0)).toBe('۰');
    expect(displayCockpitCount(12)).toBe('۱۲');
  });
  it('renders actual role-specific navigation and no missing or unapproved sections',()=>{
    const student=renderToStaticMarkup(<VahedchiStudentCockpit ready={false} selected={17} conflicts={3} unitLimit={20} active="schedule" demandAccessible={false} onSelect={()=>{}}/>);
    expect(student).toContain('پیشخوان دانشجویی واحدچی');expect(student).toContain('data-student-motion="card"');expect(student).toContain('vc-cockpit-orbit');
    expect(student).not.toContain('۱۷');expect(student).not.toContain('data-cockpit-action="demand"');
    expect(student).toContain('دریافت اطلاعات برنامه هنوز کامل نشده');
    const admin=renderToStaticMarkup(<VahedchiAdminCockpit allowed={[{id:'demand',label:'نیازسنجی',icon:CalendarDays},{id:'curricula',label:'چارت‌ها',icon:BookOpen}]} active="demand" demandOnly stats={{totalStudents:42,totalCurricula:3,totalCourses:9}} onSelect={()=>{}}/>);
    expect(admin).toContain('میز کار مدیر گروه');expect(admin).toContain('data-design-audience="professional"');expect(admin).not.toContain('data-student-motion');expect(admin).not.toContain('vc-cockpit-orbit');expect(admin).toContain('data-cockpit-action="demand"');
    expect(admin).not.toContain('data-cockpit-action="curricula"');expect(admin).not.toContain('۴۲');
  });
});
