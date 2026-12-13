import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,it,expect} from 'vitest';
import {canShowDepartmentPlanningPreview} from '../src/utils/department-preview-access';
import {DepartmentPlanningPreview} from '../src/components/DepartmentPlanningPreview';
const demo={productPreview:true,pathname:'/demo/admin',userId:'demo-student',hasFullPanel:true};
describe('isolated department planner presentation boundary',()=>{
 it('permits only the synthetic full-admin product preview, never live or demand-only access',()=>{
  expect(canShowDepartmentPlanningPreview(demo)).toBe(true);
  for(const patch of [{productPreview:false},{pathname:'/dashboard'},{pathname:'/demo/student'},{pathname:'/demo/admin/other'},{userId:'real-user'},{userId:undefined},{hasFullPanel:false}])expect(canShowDepartmentPlanningPreview({...demo,...patch})).toBe(false);
 });
 it('keeps the editor unmounted initially and discloses local-only behavior',()=>{
  const html=renderToStaticMarkup(<DepartmentPlanningPreview/>);
  expect(html).toContain('data-department-preview');expect(html).toContain('برنامه‌ریزی ارائهٔ ترم آینده (نمونه)');
  expect(html).toContain('فقط تا خروج از این بخش در حافظه می‌مانند');
  expect(html).not.toContain('data-department-planner');
 });
});
