import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { demandWindowPhase, validDemandWindow } from '../src/domain/course-demand';
import { studentDemandEditable } from '../src/components/DemandWorkspace';
import { studentDemandSurvey } from '../src/domain/student-demand-survey';
import { browserDemoRequest, DEMO_API_STORE_KEY, resetBrowserDemo } from '../src/demo/mock-api';
import { demandAcceptsResponse } from '../server/utils/demand-response-policy';
import type { DemandResponse, DemandSurvey } from '../src/types';

describe('demand response window presentation', () => {
  const startsAt = '2026-12-05T15:00:00+03:30';
  const endsAt = '2026-12-05T11:31:00Z';
  const start = Date.parse(startsAt);
  const end = Date.parse(endsAt);
  const open = { status:'OPEN', startsAt, endsAt } as const;

  it('uses instant order and keeps both boundary instants active', () => {
    expect(demandWindowPhase(open, start - 1)).toBe('upcoming');
    expect(demandWindowPhase(open, start)).toBe('active');
    expect(demandWindowPhase(open, end)).toBe('active');
    expect(demandWindowPhase(open, end + 1)).toBe('expired');
  });

  it('preserves lifecycle priority and supports optional bounds', () => {
    expect(demandWindowPhase({ ...open, status:'DRAFT' }, end + 1)).toBe('draft');
    expect(demandWindowPhase({ ...open, status:'CLOSED' }, start - 1)).toBe('closed');
    expect(demandWindowPhase({ ...open, status:'ARCHIVED' }, start)).toBe('archived');
    expect(demandWindowPhase({ status:'OPEN' }, start)).toBe('active');
    expect(demandWindowPhase({ status:'OPEN', startsAt }, start - 1)).toBe('upcoming');
    expect(demandWindowPhase({ status:'OPEN', endsAt }, end + 1)).toBe('expired');
  });

  it('does not advertise a malformed or inverted window as active', () => {
    expect(demandWindowPhase({ ...open, startsAt:'not-a-date' }, start)).toBe('unavailable');
    expect(demandWindowPhase({ ...open, endsAt:startsAt }, start)).toBe('unavailable');
  });
  it.each([
    '2027-02-29T12:00:00Z',
    '2026-04-31T12:00:00+03:30',
    '2026-12-01',
    '2026-12-01T10:00',
    '2026-12-01T24:00:00Z',
  ])('does not normalize an invalid or timezone-free bound %s', (value) => {
    expect(demandWindowPhase({ status:'OPEN', startsAt:value }, Date.UTC(2028,0,1))).toBe('unavailable');
    expect(demandWindowPhase({ status:'OPEN', endsAt:value }, Date.UTC(2026,0,1))).toBe('unavailable');
  });

  it('matches strict ISO calendar and clock rules without requiring app dependencies at runtime', () => {
    const schema = z.iso.datetime({ offset: true });
    const dates = ['0000-02-29', '1900-02-29', '2000-02-29', '2027-02-29', '2028-02-29',
      '2026-01-00', '2026-01-31', '2026-04-30', '2026-04-31', '2026-13-01'];
    const times = ['00:00', '23:59:59', '12:34:56.123456', '24:00', '01:60', '01:02:60', '1:02'];
    const zones = ['Z', '+03:30', '-05:45', '+23:59', '+24:00', '+00:60', '+0330', 'z', ''];
    for (const date of dates) for (const time of times) for (const zone of zones) {
      const value = date + 'T' + time + zone;
      expect(validDemandWindow(value, undefined), value).toBe(
        schema.safeParse(value).success && Number.isFinite(Date.parse(value)));
    }
    expect(validDemandWindow('2026-04-30T12:34Z\n', undefined)).toBe(false);
  });

  it('preserves valid offset and leap-day instants at millisecond precision', () => {
    const bound={status:'OPEN',startsAt:'2028-02-29T12:00:10.123456+03:30'} as const;
    expect(demandWindowPhase(bound,Date.UTC(2028,1,29,8,30,10,122))).toBe('upcoming');
    expect(demandWindowPhase(bound,Date.UTC(2028,1,29,8,30,10,123))).toBe('active');
  });

});

describe('response availability parity', () => {
  const edge = '2027-01-02T03:04:05.000Z';
  const instant = Date.parse(edge);
  const rows = [
    { status:'OPEN', startsAt:edge },
    { status:'OPEN', endsAt:edge },
    { status:'OPEN', startsAt:'', endsAt:undefined },
    { status:'OPEN', startsAt:undefined, endsAt:'' },
    { status:'OPEN', startsAt:edge, endsAt:edge },
    { status:'OPEN', startsAt:'not-a-date' },
    { status:'CLOSED', startsAt:undefined, endsAt:undefined },
  ] satisfies Array<Pick<DemandSurvey, 'status' | 'startsAt' | 'endsAt'>>;

  it.each(rows)('agrees across display, student controls and server for %j', (row) => {
    const survey = row as DemandSurvey;
    for (const ms of [instant - 1, instant, instant + 1]) {
      const expected = demandWindowPhase(survey, ms) === 'active';
      expect(studentDemandEditable(studentDemandSurvey(survey, true), ms)).toBe(expected);
      expect(demandAcceptsResponse(survey, ms)).toBe(expected);
      expect(studentDemandEditable(studentDemandSurvey(survey, false), ms)).toBe(false);
    }
  });

  it('keeps a historical sample answer readable without accepting edits to a malformed window', async () => {
    const storage = new Map<string,string>();
    vi.stubGlobal('localStorage',{getItem:(key:string)=>storage.get(key)??null,
      setItem:(key:string,value:string)=>storage.set(key,value),removeItem:(key:string)=>storage.delete(key)});
    try {
      resetBrowserDemo();
      await browserDemoRequest('/api/student/profile',{method:'PUT',body:JSON.stringify({previousTermGpa:15})});
      const fixture=JSON.parse(localStorage.getItem(DEMO_API_STORE_KEY)!);
      const survey:DemandSurvey=fixture.demandSurveys.find((row:DemandSurvey)=>row.id==='demo-demand-fall');
      const path='/api/demand/surveys/'+survey.id+'/response';
      survey.status='OPEN';
      survey.startsAt='not-a-date';
      const original={id:'synthetic-previous-response',surveyId:survey.id,userId:'demo-student',courseIds:[],
        studentNumber:'123456',anticipatedGraduation:'NO',answers:{},submittedAt:edge,updatedAt:edge,
        snapshot:{studentName:'Synthetic local student',campusId:fixture.profile.campusId,majorId:fixture.profile.majorId,
          entryYearId:fixture.profile.entryYearId,curriculumId:survey.curriculumId,isTrackSelected:false}};
      fixture.demandResponses=[original];
      localStorage.setItem(DEMO_API_STORE_KEY,JSON.stringify(fixture));
      const response=await browserDemoRequest<DemandResponse>(path,{method:'PUT',body:JSON.stringify({
        studentNumber:'654321',courseIds:[],anticipatedGraduation:'UNKNOWN',answers:{}
      })});
      expect(response.success).toBe(false);
      expect((await browserDemoRequest<DemandResponse>(path)).data).toEqual(original);
      expect(JSON.parse(localStorage.getItem(DEMO_API_STORE_KEY)!).demandResponses).toEqual([original]);
    } finally {
      resetBrowserDemo();
      vi.unstubAllGlobals();
    }
  });
});
