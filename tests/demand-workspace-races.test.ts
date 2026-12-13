import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequestEpoch } from '../src/utils/request-epoch';
import { demandDetailKey, isCurrentDemandDetail } from '../src/utils/demand-detail-context';

const source = () => readFileSync(resolve(process.cwd(), 'src/components/DemandWorkspace.tsx'), 'utf8');

describe('survey request epochs', () => {
  it('honors only the latest refresh, even if old results arrive later', async () => {
    const guard = createRequestEpoch();
    let finishOld!: (value: string) => void;
    let finishNew!: (value: string) => void;
    const old = new Promise<string>(resolve => { finishOld = resolve; });
    const recent = new Promise<string>(resolve => { finishNew = resolve; });
    const committed: string[] = [];
    const oldTicket = guard.begin();
    const oldTask = old.then(value => { if (guard.isCurrent(oldTicket)) committed.push(value); });
    const newTicket = guard.begin();
    const newTask = recent.then(value => { if (guard.isCurrent(newTicket)) committed.push(value); });

    finishNew('current form');
    await newTask;
    finishOld('stale form');
    await oldTask;
    expect(committed).toEqual(['current form']);
  });

  it('rejects a response after role switch/unmount and allows a fresh request', () => {
    const guard = createRequestEpoch();
    const before = guard.begin();
    guard.invalidate();
    expect(guard.isCurrent(before)).toBe(false);
    const after = guard.begin();
    expect(guard.isCurrent(after)).toBe(true);
  });
});

describe('principal isolation and safe role reinitialization', () => {
  it('remounts the workspace on student identity, role, permission or department scope change', () => {
    const s = source();
    expect(s).toContain("import { useAuth } from '../context/AuthContext'");
    expect(s).toContain('const principalKey = JSON.stringify([');
    expect(s).toContain('user?.id ?? null');
    expect(s).toContain('user?.permissions ?? []');
    expect(s).toContain('user?.demandScopes ?? []');
    expect(s).toContain('<DemandWorkspaceSession key={principalKey} role={role} />');
  });

  it('clears old identity fields and never guesses a chart on role reset', () => {
    const s = source();
    for (const token of [
      'setProfile(null);', 'setStudentNumberDraft(null);', "setProfileStudentNumber('');", "setGraduation('UNKNOWN');",
      'setAssigned([]);', 'setRules([]);', 'setLoadedChartId(null);',
      'setNewCourseIds([]);', "setNewCurriculum('');", "setSelectedId('');",
      'void refresh(true);', 'const refresh = async (resetDefaults = false,',
      'setNewScope(emptyDemandChartScope());', 'setNewTerm(previous=>resetDefaults',
    ]) {
      expect(s).toContain(token);
    }
    expect(s).not.toContain('chart.data[0].id');
    expect(s).toContain('changeDemandChartScope(previous,field,value)');
  });
});

describe('private manager CSV export scope', () => {
  it('does not create a download until the current report is ready and its request is still current', () => {
    const s = source();
    const start = s.indexOf('const exportFile=async()=>{');
    const end = s.indexOf('const toggle=',start);
    const code = s.slice(start,end);
    expect(code).toContain('if(!survey || !detailReady || busy)return;');
    expect(code).toContain('exportRequestRef.current.begin()');
    expect(code).toContain('activeDetailKeyRef.current===exportedKey');
    expect(code).toContain('exportRequestRef.current.isCurrent(exportEpoch)');
    expect(code.indexOf('if(!stillCurrent())return;')).toBeLessThan(code.indexOf('URL.createObjectURL(blob)'));
    expect(s).toContain('exportRequestRef.current.invalidate()');
    expect(s).toContain('disabled={busy||!detailReady} onClick={()=>void exportFile()}');
  });
});

describe('refresh fail-closed behavior', () => {
  it('invalidates previous survey detail and outstanding save before any network await', () => {
    const s = source();
    const refreshStart = s.indexOf('const refresh = async (resetDefaults = false');
    const refreshEnd = s.indexOf('useEffect(()=>{', refreshStart);
    const body = s.slice(refreshStart, refreshEnd);
    const invalidate = body.indexOf('setDetailRevision(value => value + 1)');
    const preventSave = body.indexOf('saveRequestRef.current.invalidate()');
    const network = body.indexOf('await Promise.all');
    expect(invalidate).toBeGreaterThan(0);
    expect(preventSave).toBeGreaterThan(0);
    expect(network).toBeGreaterThan(invalidate);
    expect(network).toBeGreaterThan(preventSave);
    expect(body.match(/setDetailRevision\(value => value \+ 1\)/g)).toHaveLength(1);
    const listLoading=body.indexOf("setListState('loading')");
    const invalidList=body.indexOf('if(!loaded||!list?.success||!Array.isArray(list.data))');
    const listError=body.indexOf("setListState('error')");
    const listReady=body.indexOf("setListState('ready')");
    expect(listLoading).toBeGreaterThan(0);
    expect(listLoading).toBeLessThan(network);
    expect(invalidList).toBeGreaterThan(network);
    expect(listError).toBeGreaterThan(invalidList);
    expect(listReady).toBeGreaterThan(listError);
    expect(s).toContain("listState==='ready'?surveys.find");
    expect(s).toContain("listState==='ready'&&!surveys.length");
  });
});

describe('render-time survey detail isolation', () => {
  it('rejects the previously ready survey at the first render of a new selection, role or refresh', () => {
    const oldKey = demandDetailKey('student','survey-A',0);
    expect(isCurrentDemandDetail(oldKey,oldKey,'ready')).toBe(true);
    expect(isCurrentDemandDetail(demandDetailKey('student','survey-B',0),oldKey,'ready')).toBe(false);
    expect(isCurrentDemandDetail(demandDetailKey('admin','survey-A',0),oldKey,'ready')).toBe(false);
    expect(isCurrentDemandDetail(demandDetailKey('student','survey-A',1),oldKey,'ready')).toBe(false);
    expect(isCurrentDemandDetail(oldKey,oldKey,'error')).toBe(false);
    expect(isCurrentDemandDetail(null,oldKey,'ready')).toBe(false);
  });

  it('does not expose prior manager statistics, student choices or identifier while survey detail is unverified', () => {
    const s=source();
    for(const token of [
      'const detailReady = isCurrentDemandDetail(currentDetailKey, settledDetailKey, detailState)',
      'const visibleSelectedCourses = detailReady ? selectedCourses : []',
      'const visibleResponse = detailReady ? myResponse : null',
      'const visibleReport = detailReady ? report : null',
      'checked={visibleSelectedCourses.includes(courseId)}',
      'value={detailReady ? studentNumber :',
      "value={detailReady ? graduation : 'UNKNOWN'}",
      '{visibleReport?.participantCount',
      '{visibleReport?.byCourse.map',
      "if(!survey || !detailReady || !currentDetailKey || busy) return;",
    ]) expect(s).toContain(token);
    expect(s).toContain('setSettledDetailKey(requestedKey)');
    expect(s).toContain('setSettledDetailKey(null)');
  });
});

describe('demand UI account/survey guards', () => {
  it('clears saved student answers and manager reports immediately on each selected survey', () => {
    const s=source();
    expect(s).toContain("setDetailState('loading');");
    expect(s).toContain("setMyResponse(null);");
    expect(s).toContain("setReport(null);");
    expect(s).toContain("setSelectedCourses([]);");
    expect(s).toContain("return ()=>{active=false};");
    expect(s).toContain("},[survey?.id,role,detailRevision,user?.id]);");
    expect(s).not.toContain("},[survey?.id,role,profile?.studentNumber]);");
  });

  it('separates the editable number, saved response number and confirmed profile number', () => {
    const s=source();
    expect(s).toContain('studentNumberDraft ?? visibleResponse?.studentNumber ?? profileStudentNumber');
    expect(s).toContain('setStudentNumberDraft(e.target.value)');
    expect(s).toContain("setDetailIssue('');\n    setUnconfirmedResponseKey(null);\n    setStudentNumberDraft(null);");
    expect(s).toContain('numberVersion === studentNumberWriteVersion.current');
    expect(s).toContain('studentNumberWriteVersion.current += 1;');
    expect(s).toContain('setProfileStudentNumber(r.data.studentNumber);');
  });

  it('does not allow edits before confirmed response loading or after survey closes', () => {
    const s=source();
    expect(s).toContain("if(!survey || !detailReady || !currentDetailKey || busy) return;");
    expect(s).toContain("disabled={busy||!detailReady||!responseEditable}");
    expect(s).toContain("disabled={busy || !detailReady || !responseEditable}");
    expect(s).toContain("if(verifyOnly ? unconfirmedResponseKey !== currentDetailKey : !studentDemandEditable(survey)) return;");
    expect(s).toContain("survey?.canRespond===true&&demandWindowPhase(survey,now)==='active'");
    expect(s).toContain("survey?.canRespond===true");
    expect(s).toContain("disabled={busy||!!draftEditCheck||listState!=='ready'||!curriculum||!chartReady||!newTermValid||newTitle.trim().length<5||");
    expect(s).toContain("newCourseIds.some(id=>!availableDemandCourseIds.includes(id))");
    expect(s).toContain("disabled={busy||!!draftEditCheck||listState!=='ready'} onClick={e=>requestSurveyNavigation({kind:'select',surveyId:s.id},e.currentTarget)}");
    expect(s).toContain("currentDetailError&&detailIssue");
    expect(s).toContain("setDetailIssue('');");
    expect(s).toContain('if(busy||draftEditCheck||pendingNavigation||');
    expect(s).toContain('pending.key===currentDetailKey&&!busy');
    expect(s).toContain("currentDetailError");
    expect(s).toContain("setDetailRevision(value=>value+1)");
  });

  it('never shows dependencies from an old academic chart as verified for the new one', () => {
    const s=source();
    expect(s).toContain('loadedChartId === chartContextId &&');
    expect(s).toContain('loadedChartRevision === detailRevision');
    expect(s).toContain('setLoadedChartId(null);');
    expect(s).toContain('setAssigned([]);');
    expect(s).toContain('setRules([]);');
    expect(s).toContain('setLoadedChartId(curriculumId);');
    expect(s).toContain('setLoadedChartRevision(detailRevision);');
    expect(s).toContain('},[role,survey?.curriculumId,newCurriculum,detailRevision,createChartAttempt]);');
    expect(s).toContain('createChartIssue.chartId===chartContextId');
    expect(s).toContain('createChartIssue.revision===detailRevision');
    expect(s).toContain('روابط درسی هنوز بارگذاری نشده‌اند');
  });

  it('invalidates any in-flight refresh on unmount or role change', () => {
    const s=source();
    expect(s).toContain('const requestVersion = refreshVersionRef.current.begin()');
    expect(s).toContain('refreshVersionRef.current.isCurrent(requestVersion)');
    expect(s).toContain('refreshVersionRef.current.invalidate()');
    expect(s).not.toContain('const stillSelected =');
  });
});

it('preserves the audience editor only on refreshes following confirmed group actions', () => {
  const s = source();
  expect(s).toContain('if (!options.keepAudienceOpen) setAudienceRevision(value => value + 1);');
  expect(s).toContain('key={JSON.stringify([user.id,user.demandScopes,audienceRevision,newScope.universityId,');
  expect(s).toContain('onCreated={()=>{if(!draftEditCheck)void refresh(false,{keepAudienceOpen:true});}}');
  expect(s).toContain('setDetailRevision(value => value + 1);');
});
