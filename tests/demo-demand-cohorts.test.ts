import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { browserDemoRequest, resetBrowserDemo } from '../src/demo/mock-api';

beforeEach(async () => {
  resetBrowserDemo();
  vi.stubGlobal('window', { location: { pathname: '/demo/admin' } });
  const all = await browserDemoRequest<any[]>('/api/demand/surveys');
  for(const survey of all.data || []) {
    const r=await browserDemoRequest(`/api/demand/surveys/${survey.id}/status`,{method:'PUT',body:JSON.stringify({status:'OPEN'})});
    if(!r.success)throw new Error('Failed to open demo survey');
  }
  vi.stubGlobal('window', { location: { pathname: '/demo/student' } });
});
afterEach(() => vi.unstubAllGlobals());

describe('different entrance cohorts never receive each other\'s academic demand form', () => {
  it('applies student scope to the static Pages hash route including query tabs',async()=>{
    vi.stubGlobal('window',{location:{pathname:'/DarsChin/',hash:'#/demo/student?tab=demand'}});
    expect((await browserDemoRequest<any[]>('/api/demand/surveys')).data?.map(row=>row.id)).toEqual(['demo-demand-fall']);
    await browserDemoRequest('/api/demo/academic-cohort',{method:'PUT',body:JSON.stringify({entryYearId:'demo-entry-1402'})});
    expect((await browserDemoRequest<any[]>('/api/demand/surveys')).data?.map(row=>row.id)).toEqual(['demo-demand-1402']);
    vi.stubGlobal('window',{location:{pathname:'/DarsChin/',hash:'#/demo/admin?tab=demand'}});
    expect((await browserDemoRequest<any[]>('/api/demand/surveys')).data).toHaveLength(4);
  });
  it('shows 1403 survey and hides 1402, then swaps safely after switching demo profile', async () => {
    const first = await browserDemoRequest<any[]>('/api/demand/surveys');
    expect(first.data?.map(item => item.id)).toEqual(['demo-demand-fall']);
    const changed = await browserDemoRequest<any>('/api/demo/academic-cohort', {
      method: 'PUT', body: JSON.stringify({ entryYearId: 'demo-entry-1402' }),
    });
    expect(changed.success).toBe(true);
    expect(changed.data?.profile?.entryYearId).toBe('demo-entry-1402');
    const second = await browserDemoRequest<any[]>('/api/demand/surveys');
    expect(second.data?.map(item => item.id)).toEqual(['demo-demand-1402']);
    expect(second.data?.[0]?.courseIds).toHaveLength(4);
    expect(first.data?.[0]?.courseIds).toHaveLength(6);
  });

  it('shows only common plus selected-track survey for 1403, not the opposite track', async () => {
    const power = await browserDemoRequest<any>('/api/demo/academic-cohort', {
      method: 'PUT', body: JSON.stringify({ entryYearId: 'demo-entry', selectedTrackId: 'demo-power' }),
    });
    expect(power.success).toBe(true);
    const powerList = await browserDemoRequest<any[]>('/api/demand/surveys');
    expect(powerList.data?.map(item=>item.id).sort()).toEqual(['demo-demand-1403-power','demo-demand-fall']);
    const denied = await browserDemoRequest<any>('/api/demand/surveys/demo-demand-1403-control/response', {
      method: 'PUT', body: JSON.stringify({
        studentNumber:'1403123456',anticipatedGraduation:'NO',courseIds:['signals'],
      }),
    });
    expect(denied.success).toBe(false);
    const control = await browserDemoRequest('/api/demo/academic-cohort', {
      method: 'PUT', body: JSON.stringify({ entryYearId: 'demo-entry', selectedTrackId: 'demo-control' }),
    });
    expect(control.success).toBe(true);
    const controlList = await browserDemoRequest<any[]>('/api/demand/surveys');
    expect(controlList.data?.map(item=>item.id).sort()).toEqual(['demo-demand-1403-control','demo-demand-fall']);
    const cannotMix = await browserDemoRequest('/api/demo/academic-cohort',{
      method:'PUT',body:JSON.stringify({entryYearId:'demo-entry-1402',selectedTrackId:'demo-power'}),
    });
    expect(cannotMix.success).toBe(false);
  });

  it('labels owned open historical forms read-only after switching cohort',async()=>{
    const endpoint='/api/demand/surveys/demo-demand-fall/response';
    const payload={studentNumber:'1403123456',anticipatedGraduation:'NO',courseIds:['math2']};
    expect((await browserDemoRequest(endpoint,{method:'PUT',body:JSON.stringify(payload)})).success).toBe(true);
    await browserDemoRequest('/api/demo/academic-cohort',{method:'PUT',body:JSON.stringify({entryYearId:'demo-entry-1402'})});
    const list=await browserDemoRequest<any[]>('/api/demand/surveys');
    expect(list.data.find(row=>row.id==='demo-demand-fall')).toMatchObject({status:'OPEN',canRespond:false});
    expect(list.data.find(row=>row.id==='demo-demand-1402').canRespond).toBe(true);
    expect((await browserDemoRequest(endpoint,{method:'PUT',body:JSON.stringify(payload)})).success).toBe(false);
  });
  it('rejects cross-cohort requests and keeps responses separate from the other cohort', async () => {
    await browserDemoRequest('/api/demo/academic-cohort', {
      method: 'PUT', body: JSON.stringify({ entryYearId: 'demo-entry-1402' }),
    });
    const bad = await browserDemoRequest<any>('/api/demand/surveys/demo-demand-fall/response', {
      method:'PUT', body:JSON.stringify({
        studentNumber:'1402123456', anticipatedGraduation:'NO', courseIds:['em'],
      }),
    });
    expect(bad.success).toBe(false);
    const otherChart = await browserDemoRequest<any>('/api/curriculum/demo-curriculum-1402/full');
    expect(otherChart.success).toBe(true);
    expect(otherChart.data?.courses).toHaveLength(4);
    const good = await browserDemoRequest<any>('/api/demand/surveys/demo-demand-1402/response', {
      method:'PUT', body:JSON.stringify({
        studentNumber:'1402123456', anticipatedGraduation:'NO', courseIds:['math2'],
      }),
    });
    expect(good.success).toBe(true);
    const stats1402 = await browserDemoRequest<any>('/api/demand/surveys/demo-demand-1402/report');
    const stats1403 = await browserDemoRequest<any>('/api/demand/surveys/demo-demand-fall/report');
    expect(stats1402.data?.participantCount).toBe(1);
    expect(stats1403.data?.participantCount).toBe(0);
  });
});