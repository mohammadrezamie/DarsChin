import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {BookOpen} from 'lucide-react';
import {adminOverviewActions,adminOverviewValue} from '../src/brand/admin-overview-model';
import {VahedchiAdminOverview} from '../src/components/VahedchiAdminOverview';

describe('Semester Studio management operations',()=>{
 it('retains existing allowed destinations only and does not infer a privileged action',()=>{
  const allowed=[{id:'demand',label:'گزارش مدیر گروه',icon:BookOpen},{id:'support',label:'پشتیبانی',icon:BookOpen}] as const;
  expect(adminOverviewActions(allowed).map(item=>item.id)).toEqual(['demand']);
  const html=renderToStaticMarkup(<VahedchiAdminOverview allowed={allowed} stats={null} loading={false} failed={true} demo onSelect={()=>{}}/>);
  expect(html).toContain('data-admin-overview-task="demand"');expect(html).not.toContain('data-admin-overview-task="diagnostics"');expect(html).not.toContain('data-admin-overview-task="offerings"');
 });
 it('distinguishes zero, missing, invalid, loading and failed data',()=>{
  expect(adminOverviewValue({totalStudents:0},'totalStudents',false,false)).toBe('۰');
  for(const n of [-1,2.3,NaN,Infinity])expect(adminOverviewValue({totalStudents:n},'totalStudents',false,false)).toBe('—');
  expect(adminOverviewValue({totalStudents:9},'totalStudents',true,false)).toBe('—');
  expect(adminOverviewValue({totalStudents:9},'totalStudents',false,true)).toBe('—');
  expect(adminOverviewValue({},'totalStudents',false,false)).toBe('—');
 });
 it('groups reported counts without fabricating a comparative chart or service health',()=>{
  const html=renderToStaticMarkup(<VahedchiAdminOverview allowed={[]} stats={{totalStudents:2,totalUsers:3}} loading={false} failed={false} demo={false} onSelect={()=>{}}/>);
  expect(html.match(/data-admin-metric-group=/g)).toHaveLength(3);
  expect(html.match(/data-admin-metric=/g)).toHaveLength(10);
  expect(html).toContain('وضعیت اتصال تأییدنشده');expect(html).toContain('خط تیره یعنی مقدار معتبر دریافت نشده');
  expect(html).not.toContain('data-admin-overview-task=');expect(html).not.toContain('pasho');
 });
});
