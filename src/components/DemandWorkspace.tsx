import { STUDENT_DEMAND_LIST, type StudentDemandSurvey } from '../domain/student-demand-survey';
import {activeDemandTrackIds,uniqueDemandTerms,type DemandAssignment} from '../domain/demand-catalog';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, ClipboardList, Download, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react';
import { apiRequest } from '../utils/api';
import { catalogSearchKey } from '../utils/catalog-search';
import { useAuth } from '../context/AuthContext';
import { createRequestEpoch } from '../utils/request-epoch';
import { demandSurveyIdFromSearch, demandSurveyPath } from '../utils/demand-survey-link';
import { matchesNewStandaloneDraft, observeDemandDraftEdit, type DraftFields, type StandaloneDemandDraft } from '../domain/demand-draft-receipt';
import { demandCreateWindow, demandDraftWindowPatch, demandLocalMinute } from '../utils/demand-draft-window';
import { demandDetailKey, isCurrentDemandDetail } from '../utils/demand-detail-context';
import { demandResponseReceiptMatches, hasUnsavedDemandResponse, isDemandResponseForContext } from '../utils/demand-response-context';
import { parseDemandQuestions, validateDemandAnswers, visibleDemandQuestions } from '../domain/demand-form';
import { DemandFormBuilder } from './DemandFormBuilder';
import { DemandCourseReport, defaultDemandCourseReportFilters, type DemandCourseReportFilters } from './DemandCourseReport';
import { DemandWorkbookExport } from './DemandWorkbookExport';
import { DemandComparison } from './DemandComparison';
import { comparisonCandidates } from '../domain/demand-comparison';
import { validCurrentDemandReport,type CurrentDemandReport } from '../domain/demand-current-report';
import { DemandTermAggregate } from './DemandTermAggregate';
import { aggregateCandidates } from '../domain/demand-aggregate';
import { DemandCapacityPlanner, emptyCapacityScenario, type CapacityScenarioInputs } from './DemandCapacityPlanner';
import { DemandDependencyPanel } from './DemandDependencyPanel';
import { DemandAudiencePreview } from './DemandAudiencePreview';
import { DemandParticipantReport } from './DemandParticipantReport';
import { DemandParticipationReport } from './DemandParticipationReport';
import { DemandQuestionFields } from './DemandQuestionFields';
import { DemandResponseWindow } from './DemandResponseWindow';
import { demandWindowPhase, downstreamCourseIds } from '../domain/course-demand';
import {
  changeDemandChartScope,demandChartScopeOptions,demandChartsForScope,
  demandCourseThresholds,demandEligibleCourseIds,emptyDemandChartScope,
  manageableDemandCharts,type DemandChartScope,
} from '../domain/demand-chart-workflow';
import type {
  AcademicRule, Course, Curriculum, DemandResponse, DemandSurvey, StudentAcademicProfile,
  DemandFormQuestion,DemandFormAnswers,
} from '../types';

type Option = { id: string; name: string; active?: boolean; universityId?: string; campusId?: string; majorId?: string; degreeLevelId?: string; entryYearId?: string };
type ManagedSurvey=DemandSurvey & {canRespond?:boolean};
type ListedSurvey=ManagedSurvey | StudentDemandSurvey;
const isManagedSurvey=(survey:ListedSurvey):survey is ManagedSurvey=>'recommendedMinimumByCourse' in survey;
type SurveyNavigation = { kind:'refresh' } | { kind:'select'; surveyId:string };
type StatusTarget = { id:string; title:string; next:'OPEN'|'CLOSED'|'ARCHIVED' };
type StatusCheck = { target:StatusTarget; result:'verified'|'different'|'unavailable' };
type DraftEditCheck = {previous:DemandSurvey; expected:DraftFields; checked?:boolean};

const demandPhaseLabels: Record<ReturnType<typeof demandWindowPhase>, string> = {
  draft:'پیش‌نویس',
  closed:'بسته',
  archived:'آرشیو',
  upcoming:'هنوز شروع نشده',
  active:'در بازه پاسخ‌دهی',
  expired:'مهلت پاسخ‌دهی تمام شده',
  unavailable:'بازه پاسخ‌دهی نامعتبر',
};

export function studentDemandEditable(survey:ListedSurvey|undefined,now=Date.now()):boolean{
  return survey?.canRespond===true&&demandWindowPhase(survey,now)==='active';
}

type CourseAssigned = DemandAssignment & {course?:Course};

// A new account, role, permission set or department scope must remount this
// workspace before the first paint. Effects alone cannot hide private records
// in the render immediately following an identity/role switch.
export const DemandWorkspace: React.FC<{ role: 'student' | 'admin' }> = ({ role }) => {
  const { user } = useAuth();
  const principalKey = JSON.stringify([
    role, user?.id ?? null, user?.roles ?? [],
    user?.permissions ?? [], user?.demandScopes ?? [],
  ]);
  return <DemandWorkspaceSession key={principalKey} role={role} />;
};

const DemandWorkspaceSession: React.FC<{ role: 'student' | 'admin' }> = ({ role }) => {
  const { user } = useAuth();
  const [surveys, setSurveys] = useState<ListedSurvey[]>([]);
  const [windowClock,setWindowClock]=useState(Date.now);
  useEffect(()=>{
    const timer=setInterval(()=>setWindowClock(Date.now()),1000);
    return ()=>clearInterval(timer);
  },[]);
  const [selectedId, setSelectedId] = useState('');
  const [profile, setProfile] = useState<StudentAcademicProfile | null>(null);
  const [myResponse, setMyResponse] = useState<DemandResponse | null>(null);
  const [studentNumberDraft, setStudentNumberDraft] = useState<string | null>(null);
  const [profileStudentNumber, setProfileStudentNumber] = useState('');
  const studentNumberWriteVersion = useRef(0);
  const [graduation, setGraduation] = useState<'YES'|'NO'|'UNKNOWN'>('UNKNOWN');
  const [selectedCourses, setSelectedCourses] = useState<string[]>([]);
  const [answers,setAnswers]=useState<DemandFormAnswers>({});
  const [courses, setCourses] = useState<Course[]>([]);
  const [curricula, setCurricula] = useState<Curriculum[]>([]);
  const [terms, setTerms] = useState<Option[]>([]);
  const [universities,setUniversities]=useState<Option[]>([]);
  const [campuses,setCampuses]=useState<Option[]>([]);
  const [degreeLevels,setDegreeLevels]=useState<Option[]>([]);
  const [majors,setMajors]=useState<Option[]>([]);
  const [entryYears, setEntryYears] = useState<{id:string;year:number}[]>([]);
  const [tracks, setTracks] = useState<Option[]>([]);
  const [assigned, setAssigned] = useState<CourseAssigned[]>([]);
  const [rules, setRules] = useState<AcademicRule[]>([]);
  const [report, setReport] = useState<CurrentDemandReport | null>(null);
  const [participantShortcut,setParticipantShortcut]=useState<{key:string|null;id:string;revision:number}|undefined>();
  const [listState,setListState]=useState<'loading'|'ready'|'error'>('loading');
  const [listIssue,setListIssue]=useState('');
  const [detailIssue,setDetailIssue]=useState('');
  const [unconfirmedResponseKey,setUnconfirmedResponseKey]=useState<string|null>(null);
  const [detailState, setDetailState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [detailRevision, setDetailRevision] = useState(0);
  const [audienceRevision, setAudienceRevision] = useState(0);
  const [pendingNavigation, setPendingNavigation] = useState<{action:SurveyNavigation; key:string|null}|null>(null);
  const reviewDraftDialog=useRef<HTMLDialogElement>(null);
  const keepDraftButton=useRef<HTMLButtonElement>(null);
  const navigationTrigger=useRef<HTMLButtonElement|null>(null);
  const [settledDetailKey, setSettledDetailKey] = useState<string | null>(null);
  const [loadedChartId, setLoadedChartId] = useState<string | null>(null);
  const [loadedChartRevision, setLoadedChartRevision] = useState<number | null>(null);
  const [createChartIssue,setCreateChartIssue]=useState<{chartId:string;revision:number;message:string}|null>(null);
  const [createChartAttempt,setCreateChartAttempt]=useState(0);
  const refreshVersionRef = useRef(createRequestEpoch());
  const statusRequestRef = useRef(createRequestEpoch());
  const draftRequestRef = useRef(createRequestEpoch());
  const [statusCheck,setStatusCheck] = useState<StatusCheck|null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [invitation,setInvitation]=useState<{key:string;url:string;copy:'pending'|'copied'|'manual'}|null>(null);
  const invitationField=useRef<HTMLInputElement>(null);
  const invitationTrigger=useRef<HTMLButtonElement|null>(null);
  const invitationRequest=useRef(createRequestEpoch());

  const [pendingTemplate,setPendingTemplate]=useState<string|null>(null);
  const templateDialog=useRef<HTMLDialogElement>(null);
  const keepTemplateDraft=useRef<HTMLButtonElement>(null);
  const templateTrigger=useRef<HTMLButtonElement|null>(null);
  const createTitleInput=useRef<HTMLInputElement>(null);

  const [confirmedCreateId,setConfirmedCreateId]=useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newQuestions,setNewQuestions]=useState<DemandFormQuestion[]>([]);
  const [newStartsAt,setNewStartsAt]=useState('');
  const [newEndsAt,setNewEndsAt]=useState('');
  const [editingSurveyId,setEditingSurveyId]=useState('');
  const [draftEditCheck,setDraftEditCheck]=useState<DraftEditCheck|null>(null);
  const [editTitle,setEditTitle]=useState('');
  const [editDescription,setEditDescription]=useState('');
  const [editQuestions,setEditQuestions]=useState<DemandFormQuestion[]>([]);
  const [editStartsAt,setEditStartsAt]=useState('');
  const [editEndsAt,setEditEndsAt]=useState('');
  const initialEditWindow=useRef({startsAt:'',endsAt:''});
  const [editTerm,setEditTerm]=useState('');
  const [editCourseIds,setEditCourseIds]=useState<string[]>([]);
  const [editMinimums,setEditMinimums]=useState<Record<string,number>>({});
  const [editSearch,setEditSearch]=useState('');
  const [editAssigned,setEditAssigned]=useState<CourseAssigned[]>([]);
  const [editLoadedKey,setEditLoadedKey]=useState('');
  const [editLoadError,setEditLoadError]=useState('');
  const [editCatalogAttempt,setEditCatalogAttempt]=useState(0);
  const [newTerm, setNewTerm] = useState('');
  const [newCurriculum, setNewCurriculum] = useState('');
  const [newScope,setNewScope]=useState<DemandChartScope>(emptyDemandChartScope);
  const [thresholdByCourse,setThresholdByCourse]=useState<Record<string,number>>({});
  const [courseSearch,setCourseSearch]=useState('');
  const [newTrack, setNewTrack] = useState('');
  const [newCourseIds, setNewCourseIds] = useState<string[]>([]);
  const [threshold, setThreshold] = useState(15);

  const survey = listState==='ready'?surveys.find(x=>x.id===selectedId):undefined;
  const selectedDraftIsEditing=survey?.status==='DRAFT'&&editingSurveyId===survey.id;
  const newTermOptions=terms.filter(term=>term.active!==false);
  const editTermOptions=terms.filter(term=>term.active!==false||term.id===survey?.targetTermId);
  const newTermValid=newTermOptions.some(term=>term.id===newTerm);
  const editTermValid=editTermOptions.some(term=>term.id===editTerm);
  const responseEditable=role==='student'&&studentDemandEditable(survey,windowClock);
  const courseMap = useMemo(()=>new Map(courses.map(c=>[c.id,c])),[courses]);
  const matchesCourseSearch=(id:string,query:string,includeId=false)=>{
    if(!query)return true;
    const course=courseMap.get(id);
    return [course?.name,course?.code,includeId?id:undefined].some(value=>
      value!==undefined&&catalogSearchKey(value).includes(query));
  };
  const editContextKey=editingSurveyId&&survey?.id===editingSurveyId
    ?editingSurveyId+'|'+survey.curriculumId:'';
  const editReady=!!editContextKey&&editLoadedKey===editContextKey;
  const editAvailableIds=editReady&&survey&&isManagedSurvey(survey)
    ?demandEligibleCourseIds(editAssigned,survey.trackIds[0]||'',courses,activeDemandTrackIds(tracks,survey.majorId)):[];
  const editMissingIds=editCourseIds.filter(id=>!editAvailableIds.includes(id));
  const draftCourseQuery=catalogSearchKey(editSearch);
  const matchingDraftCourseIds=editAvailableIds.filter(id=>matchesCourseSearch(id,draftCourseQuery));
  const managerCharts=manageableDemandCharts(curricula,user);
  const scopeOptions=demandChartScopeOptions(managerCharts,newScope);
  const scopedCharts=demandChartsForScope(managerCharts,newScope);
  const curriculum = scopedCharts.find(c=>c.id===newCurriculum);
  const changeScope=(field:keyof DemandChartScope,value:string)=>{
    setNewScope(previous=>changeDemandChartScope(previous,field,value));
    setNewCurriculum('');setNewTrack('');setNewCourseIds([]);
    setThresholdByCourse({});setCourseSearch('');setSuccess('');setError('');
  };
  const chartContextId = role === 'student' ? survey?.curriculumId : newCurriculum;
  // Rechecking the same chart after a refresh is not equivalent to reusing the
  // previous academic relationships: the revision must also match.
  const chartReady = Boolean(chartContextId && loadedChartId === chartContextId &&
    loadedChartRevision === detailRevision);
  const createChartError = role!=='student'&&createChartIssue&&createChartIssue.chartId===chartContextId&&
    createChartIssue.revision===detailRevision?createChartIssue.message:'';
  const availableDemandTrackIds=activeDemandTrackIds(tracks,curriculum?.majorId??'');
  const newScopeTrackIds=activeDemandTrackIds(tracks,newScope.majorId);
  const availableDemandCourseIds=chartReady && curriculum
    ? demandEligibleCourseIds(assigned,newTrack,courses,availableDemandTrackIds):[];
  const newCourseQuery=catalogSearchKey(courseSearch);
  const matchingDemandCourseIds=availableDemandCourseIds.filter(id=>matchesCourseSearch(id,newCourseQuery,true));
  const currentDetailKey = demandDetailKey(role, survey?.id, detailRevision);
  const invitationKey=role==='admin'&&listState==='ready'&&survey?.status==='OPEN'
    ?JSON.stringify([user?.id,user?.demandScopes,currentDetailKey]):'';
  const templateKey=role==='admin'&&survey&&isManagedSurvey(survey)
    ?JSON.stringify([user?.id,user?.demandScopes,currentDetailKey]):'';
  const defaultCreateTerm=(newTermOptions.find(term=>term.active===true)??newTermOptions[0])?.id??'';
  const templateWouldReplace=Boolean(newTitle||newDescription||newQuestions.length||
    newStartsAt||newEndsAt||newCurriculum||newTrack||newCourseIds.length||
    Object.keys(thresholdByCourse).length||Object.values(newScope).some(Boolean)||
    (newTerm!==defaultCreateTerm&&newTermOptions.length));
  useEffect(()=>{
    const dialog=templateDialog.current;
    if(!pendingTemplate||!dialog)return;
    if(pendingTemplate!==templateKey){setPendingTemplate(null);return;}
    dialog.showModal();
    keepTemplateDraft.current?.focus();
    return ()=>{if(dialog.open)dialog.close();};
  },[pendingTemplate,templateKey]);
  const activeInvitationKey=useRef(invitationKey);
  activeInvitationKey.current=invitationKey;
  const visibleInvitation=invitation?.key===invitationKey?invitation:null;
  useEffect(()=>{
    setInvitation(null);
    return ()=>invitationRequest.current.invalidate();
  },[invitationKey]);
  useEffect(()=>{
    if(visibleInvitation?.copy==='manual'&&document.activeElement===invitationTrigger.current){
      invitationField.current?.focus();
    }
  },[visibleInvitation]);

  // A save response may arrive after the selected form has changed. The ref
  // updates during render, before effects get a chance to clean up old data.
  const activeDetailKeyRef = useRef(currentDetailKey);
  activeDetailKeyRef.current = currentDetailKey;
  const saveRequestRef = useRef(createRequestEpoch());
  const exportRequestRef = useRef(createRequestEpoch());
  // Protect the render before useEffect clears data from the previously selected survey.
  const detailReady = isCurrentDemandDetail(currentDetailKey, settledDetailKey, detailState);
  const currentDetailError = Boolean(currentDetailKey && settledDetailKey === currentDetailKey && detailState === 'error');
  const visibleSelectedCourses = detailReady ? selectedCourses : [];
  const visibleAnswers = detailReady ? answers : {};
  const requiredAnswers=survey&&detailReady?visibleDemandQuestions(survey.questions||[],visibleAnswers)
    .filter(q=>q.required):[];
  const answeredRequired=requiredAnswers.filter(q=>{
    const a=visibleAnswers[q.id];
    return Array.isArray(a)?a.length>0:typeof a==='string'&&a.trim().length>0;
  }).length;
  const visibleResponse = detailReady ? myResponse : null;
  const visibleReport = detailReady ? report : null;
  // Refresh temporarily removes the managed survey and its report from the
  // render. Keep only the scenario inputs, scoped to this identity and selection.
  const capacityScope=JSON.stringify([role,user?.id,user?.demandScopes,selectedId]);
  const [capacityDraft,setCapacityDraft]=useState<{scope:string;inputs:CapacityScenarioInputs}|null>(null);
  useEffect(()=>setCapacityDraft(previous=>previous?.scope===capacityScope?previous:null),[capacityScope]);
  const capacityInputs=capacityDraft?.scope===capacityScope?capacityDraft.inputs:emptyCapacityScenario;
  function updateCapacityInputs(update:(previous:CapacityScenarioInputs)=>CapacityScenarioInputs){
    setCapacityDraft(previous=>({scope:capacityScope,inputs:update(previous?.scope===capacityScope?previous.inputs:emptyCapacityScenario)}));
  }
  // Keep the reading controls, not report data, when this same form is retried.
  const [courseReportDraft,setCourseReportDraft]=useState<{scope:string;filters:DemandCourseReportFilters}|null>(null);
  useEffect(()=>setCourseReportDraft(previous=>previous?.scope===capacityScope?previous:null),[capacityScope]);
  const courseReportFilters=courseReportDraft?.scope===capacityScope?courseReportDraft.filters:defaultDemandCourseReportFilters;
  function updateCourseReportFilters(changes:Partial<DemandCourseReportFilters>){
    setCourseReportDraft(previous=>({
      scope:capacityScope,
      filters:{...(previous?.scope===capacityScope?previous.filters:defaultDemandCourseReportFilters),...changes},
    }));
  }
  // The comparison report is revision-local. Only the baseline's identity
  // survives a retry, and only while a confirmed managed list allows it.
  const [comparisonDraft,setComparisonDraft]=useState<{scope:string;id:string}|null>(null);
  const selectedComparisonId=comparisonDraft?.scope===capacityScope?comparisonDraft.id:'';
  useEffect(()=>{
    setComparisonDraft(previous=>{
      if(!previous||previous.scope!==capacityScope)return null;
      if(listState!=='ready')return previous;
      if(!survey||role!=='admin'||!isManagedSurvey(survey))return null;
      return comparisonCandidates(survey,surveys.filter(isManagedSurvey)).some(candidate=>candidate.id===previous.id)?previous:null;
    });
  },[capacityScope,listState,role,survey,surveys]);
  function selectComparison(id:string){
    setComparisonDraft(id?{scope:capacityScope,id}:null);
  }
  // The aggregate output belongs to the current detail revision. Only keep
  // the manually selected IDs across a transient refresh of the same form.
  const [aggregateDraft,setAggregateDraft]=useState<{scope:string;ids:string[]}|null>(null);
  const aggregateIds=aggregateDraft?.scope===capacityScope?aggregateDraft.ids:[];
  useEffect(()=>{
    setAggregateDraft(previous=>{
      if(!previous||previous.scope!==capacityScope)return null;
      if(listState!=='ready')return previous;
      if(!survey||role!=='admin'||!isManagedSurvey(survey))return null;
      const eligible=new Set(aggregateCandidates(survey,surveys.filter(isManagedSurvey)).map(candidate=>candidate.id));
      const ids=previous.ids.filter(id=>eligible.has(id));
      return ids.length===previous.ids.length?previous:ids.length?{scope:capacityScope,ids}:null;
    });
  },[capacityScope,listState,role,survey,surveys]);
  function updateAggregateIds(update:(previous:string[])=>string[]){
    setAggregateDraft(previous=>{
      const ids=update(previous?.scope===capacityScope?previous.ids:[]);
      return ids.length?{scope:capacityScope,ids}:null;
    });
  }
  // A saved number belongs to its response; a new form uses the latest profile.
  const studentNumber = studentNumberDraft ?? visibleResponse?.studentNumber ?? profileStudentNumber;
  const unsavedResponse = role==='student' && detailReady && hasUnsavedDemandResponse({
    studentNumber,anticipatedGraduation:graduation,courseIds:selectedCourses,answers,
  },myResponse,profileStudentNumber);

  useEffect(()=>{
    const dialog=reviewDraftDialog.current;
    if(!pendingNavigation||!dialog)return;
    if(pendingNavigation.key!==currentDetailKey){
      setPendingNavigation(null);
      return;
    }
    dialog.showModal();
    keepDraftButton.current?.focus();
    return ()=>{if(dialog.open)dialog.close();};
  },[pendingNavigation,currentDetailKey]);

  function finishReview(confirmed:boolean){
    const pending=pendingNavigation;
    if(reviewDraftDialog.current?.open)reviewDraftDialog.current.close();
    setPendingNavigation(null);
    if(confirmed&&pending&&pending.key===currentDetailKey&&!busy)continueSurveyNavigation(pending.action);
    else navigationTrigger.current?.focus();
  }

  function continueSurveyNavigation(action:SurveyNavigation){
    setConfirmedCreateId('');
    if(action.kind==='refresh'){
      if(statusCheck?.result==='unavailable'){
        setBusy(true);
        void verifyStatus(statusCheck.target,statusRequestRef.current.begin());
      }else{
        setStatusCheck(null);
        void refresh();
      }
    }else{
      setStatusCheck(null);
      setSelectedId(action.surveyId);
    }
  }

  function requestSurveyNavigation(action:SurveyNavigation,button:HTMLButtonElement){
    if(busy||draftEditCheck||pendingNavigation||listState==='loading'||(action.kind==='select'&&(listState!=='ready'||action.surveyId===selectedId)))return;
    if(unsavedResponse){
      navigationTrigger.current=button;
      setPendingNavigation({action,key:currentDetailKey});
    }else continueSurveyNavigation(action);
  }


  const refresh = async (resetDefaults = false, options: { keepAudienceOpen?: boolean } = {}) => {
    const requestVersion = refreshVersionRef.current.begin();
    setListState('loading');
    setListIssue('');
    // Immediately invalidate visible answers/reports, even if list loading
    // subsequently fails. Never keep a stale form editable during an outage.
    setDetailRevision(value => value + 1);
    // Refresh lists after a confirmed group mutation without closing its editor.
    // Ordinary refreshes still re-query audience charts and reset their preview.
    if (!options.keepAudienceOpen) setAudienceRevision(value => value + 1);
    setSurveys(previous=>previous.map(s=>({...s,canRespond:false})));
    saveRequestRef.current.invalidate();
    exportRequestRef.current.invalidate();
    setError('');
    const loaded = await Promise.all([
      apiRequest<ListedSurvey[]>(role==='student'?STUDENT_DEMAND_LIST:'/api/demand/surveys'),
      apiRequest<Course[]>('/api/academic/courses'),
      apiRequest<{ academicTerms:Option[]; entryYears:{id:string;year:number;active?:boolean}[]; tracks:Option[];
        universities:Option[];campuses:Option[];degreeLevels:Option[];majors:Option[] }>('/api/academic/all-meta'),
      apiRequest<Curriculum[]>('/api/curriculum'),
    ] as const).catch(()=>null);
    // An older refresh must never replace a newer request, role, or survey.
    if (!refreshVersionRef.current.isCurrent(requestVersion)) return;
    const list=loaded?.[0];
    if(!loaded||!list?.success||!Array.isArray(list.data)){
      setListIssue(list?.error||'فهرست نیازسنجی بارگذاری نشد؛ برای تلاش دوباره به‌روزرسانی کن.');
      setListState('error');
      return;
    }
    const [,courseResult,meta,chart]=loaded;
    setListState('ready');
    // A dual-role account can own student history outside its management scope.
    // Keep that history on the student workspace, not as unusable admin rows.
    const visibleSurveys=role==='admin'?list.data.filter(isManagedSurvey):list.data;
    setSurveys(visibleSurveys);
    // Shared form links select only a survey that THIS authenticated student can see.
    const linkedId=role==='student'&&typeof window!=='undefined'
      ?demandSurveyIdFromSearch(window.location.search):null;
    setSelectedId(prev=>visibleSurveys.some(item=>item.id===prev)?prev:
      linkedId&&visibleSurveys.some(item=>item.id===linkedId)?linkedId:visibleSurveys[0]?.id||'');
    // The revision was already invalidated when refresh began, so the current
    // survey detail must be reloaded even if its ID has not changed.
    if (courseResult.success && Array.isArray(courseResult.data)) setCourses(courseResult.data);
    if (meta.success && meta.data) {
      if (Array.isArray(meta.data.academicTerms)) {
        const unique=uniqueDemandTerms<Option>(meta.data.academicTerms);
        setTerms(unique);
        const available=unique.filter(term=>term.active!==false);
        setNewTerm(previous=>resetDefaults
          ? (available.find(term=>term.active===true)??available[0])?.id??''
          : available.some(term=>term.id===previous)?previous:'');
      }
      if (Array.isArray(meta.data.entryYears)) setEntryYears(meta.data.entryYears);
      if (Array.isArray(meta.data.tracks)) setTracks(meta.data.tracks);
      if (Array.isArray(meta.data.universities)) setUniversities(meta.data.universities);
      if (Array.isArray(meta.data.campuses)) setCampuses(meta.data.campuses);
      if (Array.isArray(meta.data.degreeLevels)) setDegreeLevels(meta.data.degreeLevels);
      if (Array.isArray(meta.data.majors)) setMajors(meta.data.majors);
    }
    if (chart.success && Array.isArray(chart.data)) setCurricula(chart.data);
    if (role === 'student') {
      const numberVersion = studentNumberWriteVersion.current;
      const response = await apiRequest<{profile:StudentAcademicProfile|null}>('/api/student/profile');
      if (!refreshVersionRef.current.isCurrent(requestVersion)) return;
      if (response.success) setProfile(response.data?.profile ?? null);
      // A late profile read cannot undo a more recent confirmed submission.
      if (numberVersion === studentNumberWriteVersion.current) {
        setProfileStudentNumber(response.success ? response.data?.profile?.studentNumber ?? '' : '');
      }
    }
    // A survey must never default to the first chart from an unrelated cohort.
    // The manager explicitly selects all five academic dimensions and a chart version.
    return visibleSurveys;
  };

  useEffect(()=>{
    // The demo can replace the workspace role without a full reload. Treat that
    // boundary like a new session: never render identity fields, draft choices,
    // chart relationships or a prior manager's report under the new role.
    setSurveys([]);
    setSelectedId('');
    setProfile(null);
    setMyResponse(null);
    setReport(null);
    setDetailState('idle');
    setSettledDetailKey(null);
    setSelectedCourses([]);
    setAnswers({});
    setEditingSurveyId('');
    setDraftEditCheck(null);
    setNewQuestions([]);
    setNewStartsAt('');
    setNewEndsAt('');
    setStudentNumberDraft(null);
    setProfileStudentNumber('');
    setGraduation('UNKNOWN');
    setAssigned([]);
    setRules([]);
    setLoadedChartId(null);
    setLoadedChartRevision(null);
    setNewCourseIds([]);
    setNewCurriculum('');
    setNewScope(emptyDemandChartScope());
    setThresholdByCourse({});
    setCourseSearch('');
    setNewTrack('');
    setError('');
    setSuccess('');
    setStatusCheck(null);
    setBusy(false);
    void refresh(true);
    return () => {
      refreshVersionRef.current.invalidate();
      statusRequestRef.current.invalidate();
      draftRequestRef.current.invalidate();
      saveRequestRef.current.invalidate();
      exportRequestRef.current.invalidate();
    };
  },[role]);

  useEffect(()=>{
    setDetailIssue('');
    setUnconfirmedResponseKey(null);
    setStudentNumberDraft(null);
    if (!survey) {
      setMyResponse(null); setReport(null); setDetailState('idle');
      setSettledDetailKey(null);
      setSelectedCourses([]);
      setAnswers({});
      return;
    }
    const requestedKey = demandDetailKey(role, survey.id, detailRevision);
    let active=true;
    const markDetailError=(message:string)=>{
      if(!active)return;
      setDetailIssue(message);
      setSettledDetailKey(requestedKey);
      setDetailState('error');
    };
    setSettledDetailKey(null);
    setDetailState('loading');
    setMyResponse(null);
    setReport(null);
    setSelectedCourses([]);
    setAnswers({});
    setSuccess('');
    if (role==='student') {
      void apiRequest<DemandResponse | null>(`/api/demand/surveys/${survey.id}/response`).then(result=>{
        if(!active) return;
        if (!result.success || !isDemandResponseForContext(result.data, user?.id, survey.id, survey.courseIds,survey.questions||[])) {
          markDetailError(result.success ? 'پاسخ دریافتی با دانشجو یا این فرم مطابقت ندارد؛ برای حفظ حریم خصوصی امکان ویرایش موقتاً متوقف شد.' : (result.error || 'پاسخ قبلی این نیازسنجی دریافت نشد؛ ذخیره تا بازیابی اطلاعات غیرفعال است.'));
          return;
        }
        setMyResponse(result.data || null);
        setSelectedCourses(result.data?.courseIds || []);
        setAnswers(result.data?.answers || {});
        setGraduation(result.data?.anticipatedGraduation || 'UNKNOWN');
        setSettledDetailKey(requestedKey);
        setDetailState('ready');
      }).catch(()=>markDetailError('پاسخ قبلی این نیازسنجی دریافت نشد؛ ذخیره تا بازیابی اطلاعات غیرفعال است.'));
    } else {
      void apiRequest<unknown>(`/api/demand/surveys/${survey.id}/report`).then(result=>{
        if(!active) return;
        if (!result.success) {
          markDetailError(result.error || 'گزارش نیازسنجی دریافت نشد؛ دوباره تلاش کنید.');
          return;
        }
        if(!isManagedSurvey(survey)||!validCurrentDemandReport(result.data,survey)){
          markDetailError('گزارش دریافتی با این نیازسنجی مطابقت ندارد یا کامل نیست.');
          return;
        }
        setReport(result.data);
        setSettledDetailKey(requestedKey);
        setDetailState('ready');
      }).catch(()=>markDetailError('گزارش نیازسنجی دریافت نشد؛ دوباره تلاش کنید.'));
    }
    return ()=>{active=false};
  },[survey?.id,role,detailRevision,user?.id]);

  useEffect(()=>{
    const curriculumId = role==='student' ? survey?.curriculumId : newCurriculum;
    let active=true;
    setAssigned([]);
    setRules([]);
    setLoadedChartId(null);
    setLoadedChartRevision(null);
    setCreateChartIssue(null);
    if (!curriculumId) return ()=>{active=false};
    const failChartRead=(message:string)=>{
      if(!active)return;
      if(role==='student')setError(message);
      else setCreateChartIssue({chartId:curriculumId,revision:detailRevision,message});
    };
    void apiRequest<{curriculum?:{id:string}; courses:CourseAssigned[]; prerequisites:AcademicRule[]; corequisites:AcademicRule[]}>(`/api/curriculum/${encodeURIComponent(curriculumId)}/full`).then(result=>{
      if(!active) return;
      if (!result.success || !result.data || !Array.isArray(result.data.courses) ||
          !Array.isArray(result.data.prerequisites) || !Array.isArray(result.data.corequisites)) {
        failChartRead(result.error || 'چارت و روابط درسی دریافت نشدند؛ ابتدا اطلاعات را دوباره بررسی کن.');
        return;
      }
      if(role==='admin'&&result.data.curriculum?.id!==curriculumId){
        failChartRead('پاسخ دریافتی مربوط به چارت انتخاب‌شده نیست؛ دوباره تلاش کن.');
        return;
      }
      setAssigned(result.data.courses);
      setRules([...result.data.prerequisites,...result.data.corequisites]);
      setLoadedChartId(curriculumId);
      setLoadedChartRevision(detailRevision);
    }).catch(()=>failChartRead('ارتباط هنگام دریافت دروس همین چارت قطع شد.'));
    return ()=>{active=false};
  },[role,survey?.curriculumId,newCurriculum,detailRevision,createChartAttempt]);

  const submit = async (verifyOnly = false) => {
    if(!survey || !detailReady || !currentDetailKey || busy) return;
    if(verifyOnly ? unconfirmedResponseKey !== currentDetailKey : !studentDemandEditable(survey)) return;
    const submittedKey = currentDetailKey;
    const submissionEpoch = saveRequestRef.current.begin();
    const stillCurrent = () => activeDetailKeyRef.current === submittedKey &&
      saveRequestRef.current.isCurrent(submissionEpoch);
    const validated=validateDemandAnswers(survey.questions||[],answers);
    if(!validated.ok){setError(validated.error||'سؤال‌ها را بررسی کن.');return;}
    const submitted = {courseIds:selectedCourses,studentNumber,
      anticipatedGraduation:graduation,answers:validated.answers};
    const endpoint = `/api/demand/surveys/${encodeURIComponent(survey.id)}/response`;
    const markUnconfirmed = (message: string) => {
      if(!stillCurrent()) return;
      setUnconfirmedResponseKey(submittedKey);
      setError(message);
    };
    setError('');setSuccess('');setBusy(true);
    try {
      // A lost write acknowledgment is ambiguous. Checking it never resends
      // the write and never adopts another version over the student's fields.
      const r=verifyOnly
        ? await apiRequest<DemandResponse|null>(endpoint)
        : await apiRequest<DemandResponse>(endpoint,{method:'PUT',body:JSON.stringify(submitted)});
      if (!stillCurrent()) return;
      if(r.success!==true){
        markUnconfirmed(verifyOnly
          ? 'پاسخ ذخیره‌شده قابل بررسی نیست؛ تغییراتت هنوز در فرم هستند.'
          : r.error || 'ذخیرهٔ پاسخ تأیید نشد.');
        return;
      }
      if (!isDemandResponseForContext(r.data, user?.id, survey.id, survey.courseIds,survey.questions||[])) {
        markUnconfirmed('اطلاعات دریافتی با دانشجو یا این فرم مطابقت ندارد؛ تغییراتت هنوز در فرم هستند.');
        return;
      }
      if (!r.data || !demandResponseReceiptMatches(submitted,r.data)) {
        markUnconfirmed(verifyOnly
          ? 'پاسخ ذخیره‌شده با تغییرات فعلی یکسان نیست؛ چیزی دوباره ارسال نشد.'
          : 'تأیید پاسخ ذخیره‌شده معتبر نبود؛ وضعیت ثبت را بررسی کن.');
        return;
      }
      setMyResponse(r.data);
      setSelectedCourses(r.data.courseIds);
      setAnswers(r.data.answers || {});
      // A read may confirm an older response, not the current academic profile.
      if(!verifyOnly){
        studentNumberWriteVersion.current += 1;
        setProfileStudentNumber(r.data.studentNumber);
      }
      setStudentNumberDraft(null);
      setGraduation(r.data.anticipatedGraduation);
      setUnconfirmedResponseKey(null);
      setSuccess('پاسخ نیازسنجی ذخیره شد. این کار انتخاب واحد یا تضمین تشکیل گروه نیست.');
    } catch {
      markUnconfirmed('ثبت پاسخ قابل تأیید نیست؛ تغییراتت هنوز در فرم هستند.');
    } finally {if (stillCurrent()) setBusy(false);}
  };

  const createSurvey=async()=>{
    if(busy||draftEditCheck||listState!=='ready')return;
    if(!curriculum||!chartReady||!newTermValid) {
      setError('اول حوزهٔ رشته/مقطع/ورودی، چارت و نیمسال هدف را کامل انتخاب کن.');return;
    }
    if(!newCourseIds.length||newCourseIds.some(id=>!availableDemandCourseIds.includes(id))) {
      setError('دروس نیازسنجی باید متعلق به همین چارت و گرایش باشند.');return;
    }
    const parsedQuestions=parseDemandQuestions(newQuestions);
    if(!parsedQuestions.ok){setError(parsedQuestions.error||'سؤال‌های فرم نامعتبرند.');return;}
    const responseWindow=demandCreateWindow({startsAt:newStartsAt,endsAt:newEndsAt});
    if(!responseWindow){
      setError('زمان شروع یا پایان معتبر نیست. اگر ساعت تکرار شده یا وجود ندارد، دقیقهٔ دیگری انتخاب کن. پایان باید پس از شروع باشد.');return;
    }
    let minimums:Record<string,number>;
    try {minimums=demandCourseThresholds(newCourseIds,thresholdByCourse,threshold);}
    catch (e) {setError(e instanceof Error?e.message:'حدنصاب‌ها معتبر نیستند.');return;}
    const requested:StandaloneDemandDraft={
      title:newTitle.trim(),description:newDescription.trim(),targetTermId:newTerm,
      universityId:curriculum.universityId,campusId:curriculum.campusId,
      degreeLevelId:curriculum.degreeLevelId,majorId:curriculum.majorId,
      curriculumId:curriculum.id,entryYearIds:[curriculum.entryYearId],
      trackIds:newTrack?[newTrack]:[],courseIds:[...newCourseIds],
      recommendedMinimumByCourse:minimums,questions:parsedQuestions.questions,
      ...responseWindow,
    };
    const knownIds=new Set(surveys.map(item=>item.id));
    const unconfirmed=()=>{
      setListIssue('ساخت فرم تأیید نشد. انتخاب‌ها باقی مانده‌اند؛ پیش از تلاش دوباره، فهرست را به‌روزرسانی کن.');
      setListState('error');
    };
    setBusy(true);setError('');setSuccess('');setConfirmedCreateId('');
    try {
      const r=await apiRequest<DemandSurvey>('/api/demand/surveys',{
        method:'POST',body:JSON.stringify(requested),
      });
      const receipt=r.data;
      if(r.success!==true||!receipt||!matchesNewStandaloneDraft(receipt,requested,knownIds)){
        if(typeof r.error==='string'&&r.error)setError(r.error);
        unconfirmed();
        return;
      }
      const refreshed=await refresh();
      const matches=refreshed?.filter(item=>item?.id===receipt.id);
      if(matches?.length!==1||!isManagedSurvey(matches[0])||!matchesNewStandaloneDraft(matches[0],requested,knownIds)){
        unconfirmed();
        return;
      }
      setSelectedId(receipt.id);
      setConfirmedCreateId(receipt.id);
      setNewCourseIds([]);setThresholdByCourse({});setNewQuestions([]);
      setNewStartsAt('');setNewEndsAt('');
    } catch {unconfirmed();}
    finally {setBusy(false);}
  };

  // Draft editor loads its OWN chart, independently of the create-survey wizard.
  // A response for a previous survey can never populate a newly selected form.
  useEffect(()=>{
    let active=true;
    setEditLoadedKey('');setEditAssigned([]);setEditLoadError('');
    if(!editContextKey||!survey?.curriculumId)return;
    const key=editContextKey;
    void apiRequest<{courses:CourseAssigned[]}>(
      '/api/curriculum/'+encodeURIComponent(survey.curriculumId)+'/full'
    ).then(result=>{
      if(!active)return;
      if(!result.success||!Array.isArray(result.data?.courses)){
        setEditLoadError(result.error||'بارگذاری درس‌های چارت ویرایش ناموفق بود.');
        return;
      }
      setEditAssigned(result.data.courses);
      setEditLoadedKey(key);
    }).catch(()=>{if(active)setEditLoadError('ارتباط با سرور هنگام دریافت دروس چارت قطع شد.');});
    return ()=>{active=false;};
  },[editContextKey,survey?.curriculumId,editCatalogAttempt]);

  const beginDraftEdit=(target:DemandSurvey)=>{
    if(busy||draftEditCheck||target.status!=='DRAFT'||editingSurveyId===target.id)return;
    setEditingSurveyId(target.id);
    setEditTitle(target.title);
    setEditDescription(target.description);
    setEditQuestions(structuredClone(target.questions||[]));
    const initial={startsAt:demandLocalMinute(target.startsAt),endsAt:demandLocalMinute(target.endsAt)};
    initialEditWindow.current=initial;
    setEditStartsAt(initial.startsAt);
    setEditEndsAt(initial.endsAt);
    setEditTerm(target.targetTermId);
    setEditCourseIds([...target.courseIds]);
    setEditMinimums({...target.recommendedMinimumByCourse});
    setEditSearch('');
    setEditLoadedKey('');
    setEditLoadError('');
    setError('');setSuccess('');
  };
  const saveDraft=async()=>{
    if(!survey||!isManagedSurvey(survey)||survey.status!=='DRAFT'||editingSurveyId!==survey.id||busy||draftEditCheck||!editReady)return;
    if(!editTermValid){setError('یک نیمسال هدف معتبر انتخاب کن.');return;}
    if(!editCourseIds.length||editCourseIds.length>100||editMissingIds.length){
      setError('ابتدا فهرست درس‌های همین چارت را تکمیل کن و درس‌های نامعتبر را حذف کن.');return;
    }
    let minimums:Record<string,number>;
    try{minimums=demandCourseThresholds(editCourseIds,editMinimums,0);}
    catch(e){setError(e instanceof Error?e.message:'حدنصاب دروس معتبر نیست.');return;}
    const checked=parseDemandQuestions(editQuestions);
    if(!checked.ok){setError(checked.error||'سؤال‌ها معتبر نیستند.');return;}
    const windowPatch=demandDraftWindowPatch(survey,initialEditWindow.current,{startsAt:editStartsAt,endsAt:editEndsAt});
    if(!windowPatch){setError('زمان‌بندی فرم معتبر نیست. اگر ساعت تکرار شده یا وجود ندارد، دقیقهٔ دیگری انتخاب کن.');return;}
    const draftId=survey.id;
    const patch={
      title:editTitle.trim(),description:editDescription.trim(),targetTermId:editTerm,
      courseIds:[...editCourseIds],recommendedMinimumByCourse:minimums,
      questions:checked.questions,...windowPatch,
    };
    const expectedBound=(key:'startsAt'|'endsAt')=>
      Object.hasOwn(windowPatch,key)?windowPatch[key]??undefined:survey[key];
    const check:DraftEditCheck={previous:survey,expected:{...patch,curriculumId:survey.curriculumId,
      startsAt:expectedBound('startsAt'),endsAt:expectedBound('endsAt')}};
    const request=draftRequestRef.current.begin();
    const stillCurrent=()=>draftRequestRef.current.isCurrent(request);
    const unconfirmed=(error?:string)=>{
      setDraftEditCheck(check);
      setError(error||'ذخیرهٔ همین پیش‌نویس تأیید نشد. تغییرات در ویرایشگر باقی مانده‌اند.');
    };
    setBusy(true);setError('');setSuccess('');
    try{
      const result=await apiRequest<DemandSurvey>(
        '/api/demand/surveys/'+encodeURIComponent(draftId)+'/draft',
        {method:'PUT',body:JSON.stringify(patch)},
      );
      if(!stillCurrent())return;
      const observed=observeDemandDraftEdit(result.success===true?[result.data]:null,survey,check.expected);
      if(observed.kind==='saved')acceptDraftValues(check,observed.row,false);
      else unconfirmed(result.success===false?result.error:undefined);
    }catch{
      if(stillCurrent())unconfirmed();
    }finally{
      if(stillCurrent())setBusy(false);
    }
  };

  function acceptDraftValues(check:DraftEditCheck,row:DemandSurvey,readBack:boolean){
    const patch=check.expected;
    // Keep unrelated metadata from the in-memory form, not the reply.
    setSurveys(previous=>previous.map(item=>item.id===row.id&&isManagedSurvey(item)&&item.status==='DRAFT'
      ?{...item,title:patch.title,description:patch.description,targetTermId:patch.targetTermId,
        courseIds:patch.courseIds,recommendedMinimumByCourse:patch.recommendedMinimumByCourse,
        questions:patch.questions,startsAt:row.startsAt,endsAt:row.endsAt,updatedAt:row.updatedAt}
      :item));
    setDraftEditCheck(null);
    setEditingSurveyId('');
    setSuccess(readBack?'نسخهٔ ذخیره‌شده با تغییرات شما مطابقت دارد. فرم باز نشده است.'
      :'تغییرات فرم ذخیره شد. پیش از انتشار، سؤال‌ها را بررسی کن.');
  }

  async function checkSavedDraft(){
    const check=draftEditCheck;
    if(!check||busy||survey?.id!==check.previous.id||editingSurveyId!==check.previous.id)return;
    const request=draftRequestRef.current.begin();
    const stillCurrent=()=>draftRequestRef.current.isCurrent(request);
    setBusy(true);setError('');setSuccess('');
    try{
      const response=await apiRequest<DemandSurvey[]>('/api/demand/surveys');
      if(!stillCurrent())return;
      const observed=observeDemandDraftEdit(response.success===true?response.data:null,check.previous,check.expected);
      if(observed.kind==='saved')acceptDraftValues(check,observed.row,true);
      else if(observed.kind==='unchanged'){
        setDraftEditCheck(null);
        setError('نسخهٔ ذخیره‌شده هنوز همان نسخهٔ قبلی است؛ تغییرات در ویرایشگر باقی مانده‌اند.');
      }else setDraftEditCheck({...check,checked:true});
    }catch{
      if(stillCurrent())setDraftEditCheck({...check,checked:true});
    }finally{
      if(stillCurrent())setBusy(false);
    }
  }

  function cancelDraftEdit(){
    if(busy)return;
    setEditingSurveyId('');
    if(draftEditCheck){
      setDraftEditCheck(null);
      void refresh();
    }
  }
  const shareSurvey=async(target:DemandSurvey,trigger:HTMLButtonElement)=>{
    if(!invitationKey||target.status!=='OPEN'||typeof window==='undefined')return;
    const path=demandSurveyPath(target.id);
    if(!path){setError('لینک این فرم در دسترس نیست.');return;}
    const url=new URL(path,window.location.origin).toString();
    const key=invitationKey,ticket=invitationRequest.current.begin();
    const stillCurrent=()=>activeInvitationKey.current===key&&invitationRequest.current.isCurrent(ticket);
    invitationTrigger.current=trigger;
    // Show an actionable local fallback even while the clipboard is pending.
    setInvitation({key,url,copy:'pending'});
    try{
      await navigator.clipboard.writeText(url);
      if(stillCurrent())setInvitation({key,url,copy:'copied'});
    }catch{
      if(stillCurrent())setInvitation({key,url,copy:'manual'});
    }
  };

  const copySurveyTemplate=(target:DemandSurvey)=>{
    const chart=managerCharts.find(c=>c.id===target.curriculumId);
    if(!chart){setError('چارت معتبر و یکتای این فرم در دسترس نیست. پیش‌نویس شما تغییر نکرد.');return;}
    setNewScope({universityId:chart.universityId,campusId:chart.campusId,
      degreeLevelId:chart.degreeLevelId,majorId:chart.majorId,entryYearId:chart.entryYearId});
    setNewCurriculum(chart.id);
    setNewTrack(target.trackIds[0]||'');
    setNewTerm(newTermOptions.some(term=>term.id===target.targetTermId)?target.targetTermId:'');
    setNewTitle(target.title+' (نسخه جدید)');
    setNewDescription(target.description);
    setNewQuestions(structuredClone(target.questions||[]));
    setNewCourseIds([...target.courseIds]);
    setThresholdByCourse({...target.recommendedMinimumByCourse});
    setNewStartsAt('');
    setNewEndsAt('');
    setCourseSearch('');
    setError('');
    setSuccess('الگوی فرم به سازنده منتقل شد؛ چارت و دروس را پیش از ثبت دوباره بررسی کن. هیچ پاسخی کپی نشده است.');
    createTitleInput.current?.focus();
  };
  function requestTemplateCopy(trigger:HTMLButtonElement){
    if(!survey||!isManagedSurvey(survey)||!templateKey||pendingTemplate||busy)return;
    if(templateWouldReplace){
      templateTrigger.current=trigger;
      setPendingTemplate(templateKey);
    }else copySurveyTemplate(survey);
  }
  function finishTemplateCopy(confirmed:boolean){
    if(templateDialog.current?.open)templateDialog.current.close();
    setPendingTemplate(null);
    if(confirmed&&pendingTemplate&&pendingTemplate===templateKey&&survey&&isManagedSurvey(survey)&&!busy){
      copySurveyTemplate(survey);
    }else templateTrigger.current?.focus();
  }

  async function verifyStatus(target:StatusTarget,request:number){
    try{
      const latest=await refresh();
      if(!statusRequestRef.current.isCurrent(request))return;
      const matches=latest?.filter(item=>item.id===target.id&&isManagedSurvey(item));
      const observed=matches?.length===1?matches[0].status:undefined;
      const valid=observed==='DRAFT'||observed==='OPEN'||observed==='CLOSED'||observed==='ARCHIVED';
      if(!valid&&latest){
        setListIssue('وضعیت این فرم در فهرست تازه قابل بررسی نیست.');
        setListState('error');
      }
      setStatusCheck({target,result:!valid?'unavailable':observed===target.next?'verified':'different'});
    }catch{
      if(!statusRequestRef.current.isCurrent(request))return;
      setListIssue('فهرست تازهٔ نیازسنجی قابل بررسی نیست.');
      setListState('error');
      setStatusCheck({target,result:'unavailable'});
    }finally{
      if(statusRequestRef.current.isCurrent(request))setBusy(false);
    }
  }

  const updateStatus=async(next:StatusTarget['next'])=>{
    if(!survey||!isManagedSurvey(survey)||busy||(next==='OPEN'&&selectedDraftIsEditing))return;
    const target={id:survey.id,title:survey.title,next};
    const request=statusRequestRef.current.begin();
    setBusy(true);setError('');setSuccess('');setStatusCheck(null);
    // The mutation can commit even if the response is lost. Never retry a write
    // automatically or confirm the outcome from that acknowledgment alone.
    await apiRequest<DemandSurvey>(`/api/demand/surveys/${encodeURIComponent(target.id)}/status`,{
      method:'PUT',body:JSON.stringify({status:next}),
    }).catch(()=>null);
    if(statusRequestRef.current.isCurrent(request))await verifyStatus(target,request);
  };

  const exportFile=async()=>{
    if(!survey || !detailReady || busy)return;
    // CSV is student-identifying data: NEVER download an old export after a
    // different form, permission scope or account replaces this workspace.
    const exportedKey=currentDetailKey;
    const exportEpoch=exportRequestRef.current.begin();
    const stillCurrent=()=>activeDetailKeyRef.current===exportedKey &&
      exportRequestRef.current.isCurrent(exportEpoch);
    setBusy(true);setError('');setSuccess('');
    try {
      const r=await apiRequest<{csv:string}>(`/api/demand/surveys/${survey.id}/export.csv?format=json`);
      if(!stillCurrent())return;
      if(!r.success || typeof r.data?.csv!=='string' || !r.data.csv) {
        setError(r.error || 'مجوز صادرات ریز اطلاعات لازم است.');return;
      }
      const blob=new Blob([r.data.csv],{type:'text/csv;charset=utf-8'});
      const url=URL.createObjectURL(blob);
      try {
        const a=document.createElement('a');
        a.href=url;a.download=`darschin-demand-${survey.id}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setSuccess('گزارش ریز نیازسنجی دریافت شد.');
      } finally {
        // Safari may consume the temporary Blob after the click event returns.
        window.setTimeout(()=>URL.revokeObjectURL(url),2000);
      }
    } finally {
      if(stillCurrent())setBusy(false);
    }
  };

  const exportSummary=async(section:'summary'|'questions'='summary')=>{
    if(!survey||!detailReady||busy)return;
    const expectedKey=currentDetailKey;
    const epoch=exportRequestRef.current.begin();
    const isCurrent=()=>activeDetailKeyRef.current===expectedKey&&
      exportRequestRef.current.isCurrent(epoch);
    setBusy(true);setError('');setSuccess('');
    try {
      const result=await apiRequest<{csv:string}>(
        '/api/demand/surveys/'+encodeURIComponent(survey.id)+'/'+section+'.csv?format=json');
      if(!isCurrent())return;
      if(!result.success||typeof result.data?.csv!=='string'){
        setError(result.error||'گزارش تجمیعی دریافت نشد.');return;
      }
      const blob=new Blob([result.data.csv],{type:'text/csv;charset=utf-8'});
      const url=URL.createObjectURL(blob);
      try {
        const link=document.createElement('a');
        link.href=url;link.download='darschin-demand-'+section+'-'+survey.id+'.csv';
        document.body.appendChild(link);link.click();link.remove();
        setSuccess('خروجی تجمیعی بدون اطلاعات شناسایی دانشجویان دریافت شد.');
      } finally {window.setTimeout(()=>URL.revokeObjectURL(url),2000);}
    } catch {if(isCurrent())setError('دریافت خروجی تجمیعی با مشکل ارتباط مواجه شد.');}
    finally {if(isCurrent())setBusy(false);}
  };

  const exportPrivateAnswers=async()=>{
    if(!survey||!detailReady||busy)return;
    const requestedKey=currentDetailKey;
    const ticket=exportRequestRef.current.begin();
    const stillCurrent=()=>activeDetailKeyRef.current===requestedKey&&
      exportRequestRef.current.isCurrent(ticket);
    setBusy(true);setError('');setSuccess('');
    try {
      const r=await apiRequest<{csv:string}>('/api/demand/surveys/'+
        encodeURIComponent(survey.id)+'/answers.csv?format=json');
      if(!stillCurrent())return;
      if(!r.success||typeof r.data?.csv!=='string'){
        setError(r.error||'برای دریافت متن پاسخ‌ها مجوز ویژه لازم است.');return;
      }
      const blob=new Blob([r.data.csv],{type:'text/csv;charset=utf-8'});
      const url=URL.createObjectURL(blob);
      try {
        const a=document.createElement('a');a.href=url;
        a.download='darschin-private-answers-'+survey.id+'.csv';
        document.body.appendChild(a);a.click();a.remove();
        setSuccess('خروجی خصوصی پاسخ‌ها دریافت شد؛ از اطلاعات دانشجویان محافظت کن.');
      } finally {window.setTimeout(()=>URL.revokeObjectURL(url),2000);}
    } catch {if(stillCurrent())setError('دریافت خروجی خصوصی ناموفق بود.');}
    finally {if(stillCurrent())setBusy(false);}
  };

  const toggle=(id:string)=>(ids:string[])=> ids.includes(id)?ids.filter(x=>x!==id):[...ids,id];
  const yearLabel=(entryId:string)=>entryYears.find(y=>y.id===entryId)?.year ?? entryId;
  const isDemoStudent = role==='student' && typeof window!=='undefined' && (
    window.location.pathname==='/demo/student' ||
    (import.meta.env.VITE_STATIC_PREVIEW==='true' && /^#\/demo\/student(?:\?|$)/.test(window.location.hash))
  );
  const switchDemoEntryYear=async(entryYearId:string, selectedTrackId:string='')=>{
    if(!isDemoStudent)return;
    setBusy(true);setError('');setSuccess('');
    const changed=await apiRequest<{profile:StudentAcademicProfile}>('/api/demo/academic-cohort',{
      method:'PUT',body:JSON.stringify({entryYearId,selectedTrackId}),
    });
    setBusy(false);
    if(!changed.success){setError(changed.error||'تغییر ورودی دمو انجام نشد.');return;}
    setProfile(changed.data?.profile || null);
    await refresh();
    setSuccess('ورودی آزمایشی تغییر کرد؛ اکنون فقط نیازسنجی منطبق با چارت همین ورودی نمایش داده می‌شود.');
  };

  return (
    <div className="darschin-page space-y-5" dir="rtl">
      <div className="dc-workspace-hero dc-workspace-section rounded-2xl border p-5" data-tone="aqua">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-black text-slate-950 dark:text-white"><span className="dc-workspace-icon" data-tone="aqua"><ClipboardList className="h-6 w-6" aria-hidden="true"/></span> نیازسنجی دروس ترم آینده</h2>
            <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-slate-300">
              {role==='student'?'درس‌های موردنیازت را درخواست کن؛ مشخصات پرونده‌ات دوباره پرسیده نمی‌شود.':'نیازسنجی مستقل برای مدیر گروه؛ آمار تقاضا و ریزگزارش امن دانشجویان.'}
            </p>
          </div>
          <button type="button" disabled={busy||!!draftEditCheck||listState==='loading'} onClick={e=>requestSurveyNavigation({kind:'refresh'},e.currentTarget)} className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-bold dark:border-slate-700"><RefreshCw className="h-4 w-4"/> به‌روزرسانی</button>
        </div>
        <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-6 text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          تقاضا به‌معنی ثبت‌نام قطعی نیست. حدنصاب‌ها فقط شاخص برنامه‌ریزی‌اند؛ تشکیل کلاس یا مجازبودن درس نیاز به تأیید آموزشی دارد.
        </p>
      </div>

      {listState==='error'&&<p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950 dark:text-rose-200">
        {listIssue}{surveys.length>0&&' فرم‌های قبلی تا دریافت فهرست تازه غیرفعال‌اند.'}
      </p>}
      {currentDetailError&&detailIssue&&<p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950 dark:text-rose-200">{detailIssue}</p>}
      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-semibold text-rose-800 dark:bg-rose-950 dark:text-rose-200">{error}</div>}
      {confirmedCreateId&&survey?.id===confirmedCreateId&&survey.status==='DRAFT'&&
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">پیش‌نویس مستقل این رشته و ورودی ساخته شد؛ برای پاسخ دانشجویان آن را باز کن.</p>}
      {success && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{success}</div>}
      {role==='admin'&&statusCheck&&(statusCheck.result==='verified'
        ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
            وضعیت ذخیره‌شدهٔ فرم تأیید شد: «{statusCheck.target.title}». این تغییر گروه درسی منتشر نمی‌کند.
          </p>
        : <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
            {statusCheck.result==='unavailable'
              ? 'وضعیت جدید این فرم هنوز قابل تأیید نیست. به‌روزرسانی فقط وضعیت ذخیره‌شده را می‌خواند.'
              : 'وضعیت ذخیره‌شده با درخواست یکسان نیست. وضعیت کنونی را روی فرم بررسی کن؛ درخواست تکرار نشده است.'}
          </p>)}
      {survey && !detailReady && !currentDetailError && <p role="status" aria-live="polite" className="rounded-xl bg-teal-50 p-3 text-xs font-bold text-teal-950 dark:bg-teal-950/40 dark:text-teal-200">در حال دریافت پاسخ و گزارش همین نیازسنجی…</p>}
      {survey && currentDetailError && <button type="button" onClick={()=>setDetailRevision(value=>value+1)} className="min-h-11 rounded-xl border border-amber-300 px-4 text-xs font-bold text-amber-900 dark:text-amber-200">تلاش دوباره برای دریافت اطلاعات همین فرم</button>}

      {isDemoStudent && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-950 dark:bg-emerald-950/40">
          <div>
            <p className="text-sm font-black text-emerald-950 dark:text-emerald-100">آزمایش تفکیک ورودی‌ها</p>
            <p className="mt-1 text-xs leading-6 text-emerald-800 dark:text-emerald-200">
              فقط در محیط دمو؛ دو ورودی دارای چارت‌های متفاوت هستند و برای ۱۴۰۳ نیازسنجی مشترک و گرایش‌های جداگانه هم وجود دارد.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="انتخاب ورودی آزمایشی" value={profile?.entryYearId || ''}
              disabled={busy} onChange={e=>void switchDemoEntryYear(e.target.value)}
              className="min-h-11 rounded-xl border border-emerald-300 bg-white px-3 text-sm font-black text-emerald-950 dark:border-emerald-800 dark:bg-slate-900 dark:text-white">
              {entryYears.map(y=><option key={y.id} value={y.id}>ورودی {y.year}</option>)}
            </select>
            {entryYears.find(y=>y.id===profile?.entryYearId)?.year===1403 && (
              <select aria-label="انتخاب گرایش آزمایشی" value={profile?.selectedTrackId || ''}
                disabled={busy} onChange={e=>void switchDemoEntryYear(profile!.entryYearId,e.target.value)}
                className="min-h-11 rounded-xl border border-emerald-300 bg-white px-3 text-sm font-black text-emerald-950 dark:border-emerald-800 dark:bg-slate-900 dark:text-white">
                <option value="">بدون انتخاب رسمی گرایش</option>
                {tracks.filter(t=>t.majorId===profile?.majorId).map(t=>
                  <option key={t.id} value={t.id}>{t.name}</option>
                )}
              </select>
            )}
          </div>
        </section>
      )}

      {role==='admin' && (
        <section aria-label="تعریف نیازسنجی برای رشته و ورودی مستقل"
          className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-lg font-black">تعریف نیازسنجی جدید برای چارت مشخص</h3>
          <p className="mt-1 text-xs leading-6 text-slate-600 dark:text-slate-300">
            ابتدا رشته، مقطع و ورودی را تعیین کن. هر نیازسنجی فقط به یک چارت و یک ورودی وصل می‌شود؛
            هیچ چارت دیگری خودکار انتخاب نمی‌شود.
          </p>
          <div className="mt-4 space-y-4">
            <fieldset className="rounded-2xl border border-teal-200 p-3 dark:border-teal-900">
              <legend className="px-2 text-sm font-black text-teal-900 dark:text-teal-200">
                ۱. حوزهٔ تحصیلی
              </legend>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {([
                  ['universityId','دانشگاه',scopeOptions.universityIds,universities,'دانشگاه را انتخاب کن'],
                  ['campusId','واحد دانشگاهی',scopeOptions.campusIds,campuses,'ابتدا دانشگاه را انتخاب کن'],
                  ['degreeLevelId','مقطع',scopeOptions.degreeLevelIds,degreeLevels,'ابتدا واحد دانشگاهی را انتخاب کن'],
                  ['majorId','رشته',scopeOptions.majorIds,majors,'ابتدا مقطع را انتخاب کن'],
                  ['entryYearId','سال ورود',scopeOptions.entryYearIds,entryYears,'ابتدا رشته را انتخاب کن'],
                ] as const).map(([field,label,ids,entities,placeholder])=>
                  <label key={field} className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {label}
                    <select value={newScope[field]} disabled={busy || (field!=='universityId'&&!ids.length)}
                      onChange={e=>changeScope(field,e.target.value)}
                      className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-transparent px-2 text-xs dark:border-slate-700">
                      <option value="">{placeholder}</option>
                      {ids.map(id=>{
                        const row=entities.find(item=>item.id===id) as (Option & {year?:number})|undefined;
                        return <option value={id} key={id}>
                          {typeof row?.year==='number'
                            ? 'ورودی '+row.year.toLocaleString('fa-IR')
                            : row?.name||'بدون عنوان'}
                        </option>;
                      })}
                    </select>
                  </label>)}
              </div>
              {!managerCharts.length&&<p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-6 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                چارت قابل دسترسی برای این مدیر وجود ندارد. مدیر کل باید چارت رشته، مقطع و ورودی را
                تعریف/فعال کند و مجوز مدیریت نیازسنجی این رشته را بدهد.
              </p>}
            </fieldset>
            {user&&newScope.universityId&&newScope.campusId&&newScope.degreeLevelId&&newScope.majorId&&
              <DemandAudiencePreview key={JSON.stringify([user.id,user.demandScopes,audienceRevision,newScope.universityId,
                newScope.campusId,newScope.degreeLevelId,newScope.majorId])} scope={newScope} termId={newTerm} tracks={tracks.filter(t=>newScopeTrackIds.has(t.id))} onCreated={()=>{if(!draftEditCheck)void refresh(false,{keepAudienceOpen:true});}}/>}
            <fieldset className="rounded-2xl border border-teal-200 p-3 dark:border-teal-900">
              <legend className="px-2 text-sm font-black text-teal-900 dark:text-teal-200">
                ۲. انتخاب نسخهٔ چارت و گرایش
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-bold">چارت همین رشته، مقطع و ورودی
                  <select value={newCurriculum} disabled={busy||!scopedCharts.length}
                    onChange={e=>{setNewCurriculum(e.target.value);setNewTrack('');setNewCourseIds([]);setThresholdByCourse({});}}
                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-transparent px-2 text-xs dark:border-slate-700">
                    <option value="">نسخهٔ چارت را صریحاً انتخاب کن</option>
                    {scopedCharts.map(chart=><option key={chart.id} value={chart.id}>
                      {chart.name} · نسخه {chart.version} · {chart.status==='active'?'فعال':'پیش‌نویس'}
                    </option>)}
                  </select>
                </label>
                <label className="text-xs font-bold">محدودهٔ گرایش
                  <select value={newTrack} disabled={busy||!curriculum}
                    onChange={e=>{setNewTrack(e.target.value);setNewCourseIds([]);setThresholdByCourse({});}}
                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-transparent px-2 text-xs dark:border-slate-700">
                    <option value="">تمام ورودی (دروس مشترک و اختیاری گرایش‌های فعال)</option>
                    {tracks.filter(t=>availableDemandTrackIds.has(t.id)).map(t=>
                      <option key={t.id} value={t.id}>فقط گرایش {t.name}</option>)}
                  </select>
                </label>
              </div>
              {scopedCharts.length===0 && newScope.entryYearId&&<p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-6 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                برای این رشته و ورودی چارت قابل استفاده پیدا نشد؛ آن را در «چارت‌های تحصیلی» تعریف
                و منتشر کن، سپس نیازسنجی را بساز.
              </p>}
              {curriculum&&<>
                <p className="mt-2 text-xs leading-6 text-slate-600 dark:text-slate-300">
                  چارت انتخابی: {curriculum.name} · ورودی {yearLabel(curriculum.entryYearId)} ·
                  {curriculum.status==='active'?'فعال':'پیش‌نویس'} ·
                  {chartReady?'دروس چارت بارگذاری شدند':createChartError?'دروس چارت دریافت نشدند':'در حال بررسی دروس همین چارت'}
                </p>
                {createChartError&&<div className="mt-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                  <p role="alert">{createChartError}</p>
                  <button type="button" disabled={busy} onClick={()=>{
                    setCreateChartIssue(null);
                    setCreateChartAttempt(attempt=>attempt+1);
                  }} className="mt-2 min-h-11 rounded-lg border border-current px-3 font-bold">
                    دریافت دوباره درس‌های چارت
                  </button>
                </div>}
              </>}
            </fieldset>
            <fieldset className="rounded-2xl border border-teal-200 p-3 dark:border-teal-900">
              <legend className="px-2 text-sm font-black text-teal-900 dark:text-teal-200">
                ۳. مشخصات نیازسنجی و نیمسال هدف
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-bold">عنوان نیازسنجی
                  <input ref={createTitleInput} maxLength={160} value={newTitle} disabled={busy}
                    onChange={e=>setNewTitle(e.target.value)} placeholder="مثلاً نیازسنجی برق ورودی ۱۴۰۴"
                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-transparent px-3 dark:border-slate-700"/>
                </label>
                <label className="text-xs font-bold">نیمسال هدف
                  <select value={newTermValid?newTerm:''} disabled={busy} onChange={e=>setNewTerm(e.target.value)}
                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-transparent px-3 dark:border-slate-700">
                    <option value="">نیمسال هدف را انتخاب کن</option>
                    {newTermOptions.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </label>
                <label className="text-xs font-bold">حدنصاب پیشنهادی پیش‌فرض برای هر درس
                  <input type="number" min={0} max={500} step={1} value={threshold} disabled={busy}
                    onChange={e=>setThreshold(Number(e.target.value))}
                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-transparent px-3 dark:border-slate-700"/>
                </label>
                <label className="text-xs font-bold sm:col-span-2">توضیحات و اطلاعیه
                  <textarea maxLength={1000} rows={2} value={newDescription} disabled={busy}
                    onChange={e=>setNewDescription(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-transparent p-3 dark:border-slate-700"/>
                </label>
                <label className="text-xs font-bold">شروع پاسخ‌دهی (اختیاری)
                  <input type="datetime-local" value={newStartsAt} disabled={busy}
                    onChange={e=>setNewStartsAt(e.target.value)}
                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-transparent px-3 dark:border-slate-700"/>
                </label>
                <label className="text-xs font-bold">پایان پاسخ‌دهی (اختیاری)
                  <input type="datetime-local" value={newEndsAt} disabled={busy}
                    onChange={e=>setNewEndsAt(e.target.value)}
                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-transparent px-3 dark:border-slate-700"/>
                </label>
              </div>
            </fieldset>
            <fieldset className="rounded-2xl border border-teal-200 p-3 dark:border-teal-900">
              <legend className="px-2 text-sm font-black text-teal-900 dark:text-teal-200">
                ۴. دروس مورد نیازسنجی و حدنصاب اختصاصی
              </legend>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {newCourseIds.length.toLocaleString('fa-IR')} از {availableDemandCourseIds.length.toLocaleString('fa-IR')} درس
                  · فقط دروس مجاز همین چارت برای این فرم
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" disabled={busy||!chartReady||!availableDemandCourseIds.length}
                    onClick={()=>setNewCourseIds(availableDemandCourseIds.slice(0,100))}
                    className="min-h-10 rounded-lg border border-teal-300 px-2.5 text-xs font-bold disabled:opacity-40">
                    انتخاب همه (تا ۱۰۰ درس)
                  </button>
                  <button type="button" disabled={busy||!newCourseIds.length} onClick={()=>setNewCourseIds([])}
                    className="min-h-10 rounded-lg border border-slate-300 px-2.5 text-xs font-bold disabled:opacity-40">
                    پاک‌کردن انتخاب
                  </button>
                </div>
              </div>
              <input type="search" aria-label="جستجوی درس‌های چارت"
                value={courseSearch} disabled={busy||!chartReady} onChange={e=>setCourseSearch(e.target.value)}
                className="mt-3 min-h-11 w-full rounded-xl border border-slate-300 bg-transparent px-3 text-xs dark:border-slate-700"
                placeholder="جستجوی نام یا کد درس در همین چارت"/>
              <div className="mt-2 grid max-h-96 gap-2 overflow-auto sm:grid-cols-2">
                {matchingDemandCourseIds.map(courseId=><div key={courseId}
                  className="rounded-xl border border-slate-200 p-2 dark:border-slate-700">
                  <label className="flex min-h-11 items-center gap-2 text-xs">
                    <input type="checkbox" disabled={busy} checked={newCourseIds.includes(courseId)}
                      onChange={()=>setNewCourseIds(toggle(courseId))}/>
                    <span className="min-w-0 font-bold">
                      {courseMap.get(courseId)?.name||courseId}
                      <span className="block text-[11px] font-normal text-slate-500">{courseMap.get(courseId)?.code||''}</span>
                    </span>
                  </label>
                  {newCourseIds.includes(courseId)&&<label className="mt-1 block text-[11px] font-bold">
                    حدنصاب مخصوص همین درس (صفر یعنی بدون حدنصاب)
                    <input type="number" min={0} max={500} step={1}
                      value={thresholdByCourse[courseId]??threshold} disabled={busy}
                      onChange={e=>setThresholdByCourse(previous=>({...previous,[courseId]:Number(e.target.value)}))}
                      className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-transparent px-2 text-xs dark:border-slate-700"/>
                  </label>}
                </div>)}
                {chartReady&&newCourseQuery&&availableDemandCourseIds.length>0&&matchingDemandCourseIds.length===0&&
                  <p role="status" className="text-xs text-slate-600 dark:text-slate-300">در درس‌های قابل انتخاب نتیجه‌ای پیدا نشد.</p>}
                {chartReady&&!availableDemandCourseIds.length&&
                  <p className="rounded-xl bg-amber-50 p-3 text-xs leading-6 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                    این چارت/گرایش درس فعال قابل نیازسنجی ندارد؛ ابتدا دروس چارت را تعریف کن.
                  </p>}
              </div>
            </fieldset>
            <DemandFormBuilder value={newQuestions} onChange={setNewQuestions} disabled={busy}/>
          </div>
          <button type="button"
            disabled={busy||!!draftEditCheck||listState!=='ready'||!curriculum||!chartReady||!newTermValid||newTitle.trim().length<5||
              !newCourseIds.length||newCourseIds.length>100||
              newCourseIds.some(id=>!availableDemandCourseIds.includes(id))||
              !parseDemandQuestions(newQuestions).ok}
            onClick={()=>void createSurvey()}
            className="mt-4 min-h-12 w-full rounded-xl bg-teal-800 px-5 text-sm font-black text-white disabled:opacity-40 sm:w-auto">
            {busy?'در حال ثبت پیش‌نویس…':'ساخت نیازسنجی مستقل برای همین ورودی'}
          </button>
        </section>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="text-base font-black">{role==='admin'?'پایش نیازسنجی‌ها':'نیازسنجی‌ها و سوابق پاسخ'}</h3>
        {listState==='loading'&&<p role="status" className="mt-3 p-3 text-sm">در حال دریافت فهرست نیازسنجی‌ها…</p>}
        {listState==='ready'&&!surveys.length&&<p role="status" className="mt-3 rounded-lg bg-slate-50 p-4 text-sm text-slate-500 dark:bg-slate-800">فعلاً نیازسنجی قابل دسترسی وجود ندارد.</p>}
        <div className="mt-3 flex flex-wrap gap-2">{surveys.map(s=><button key={s.id} type="button" disabled={busy||!!draftEditCheck||listState!=='ready'} onClick={e=>requestSurveyNavigation({kind:'select',surveyId:s.id},e.currentTarget)} className={`min-h-11 rounded-xl border px-4 text-xs font-bold ${selectedId===s.id?'border-teal-700 bg-teal-50 text-teal-950 dark:bg-teal-950 dark:text-teal-100':'border-slate-200 dark:border-slate-700'}`}>{s.title} · ورودی {yearLabel(s.entryYearIds[0] || curricula.find(c=>c.id===s.curriculumId)?.entryYearId || '')}{s.trackIds.length?' · گرایش '+(tracks.find(t=>t.id===s.trackIds[0])?.name || s.trackIds[0]):' · مشترک'} · {demandPhaseLabels[demandWindowPhase(s,windowClock)]}</button>)}</div>
      </section>

      {survey && role==='student' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-lg font-black">{survey.title}</h3>
          <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">{survey.description || 'این فرم صرفاً برای برآورد تقاضای ترم هدف است.'}</p>
          <DemandResponseWindow startsAt={survey.startsAt} endsAt={survey.endsAt}/>
          {detailReady&&!responseEditable&&<p role="status" className="rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs leading-6 dark:border-slate-700 dark:bg-slate-800">
            این فرم فقط برای مشاهده سوابق است؛ بازه پاسخ‌دهی یا دسترسی فعلی پرونده اجازه ویرایش نمی‌دهد.
          </p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-bold">شماره دانشجویی (یک‌بار ثبت می‌شود)
              <input inputMode="numeric" value={detailReady ? studentNumber : ''} disabled={busy || !detailReady || !responseEditable} onChange={e=>setStudentNumberDraft(e.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-transparent px-3 dark:border-slate-700" placeholder="شماره دانشجویی خودت"/>
            </label>
            <label className="text-xs font-bold">آیا احتمال می‌دهی در ترم هدف فارغ‌التحصیل شوی؟
              <select value={detailReady ? graduation : 'UNKNOWN'} disabled={busy || !detailReady || !responseEditable} onChange={e=>setGraduation(e.target.value as typeof graduation)} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-transparent px-3 dark:border-slate-700"><option value="UNKNOWN">هنوز مشخص نیست</option><option value="YES">بله (اظهار من)</option><option value="NO">خیر (اظهار من)</option></select>
            </label>
          </div>
          <p className="rounded-xl bg-slate-50 p-3 text-xs leading-6 dark:bg-slate-800">
            {visibleResponse&&!responseEditable?'مشخصات زمان ثبت پاسخ':'مشخصات از پروفایل'}: ورودی {visibleResponse&&!responseEditable?yearLabel(visibleResponse.snapshot.entryYearId):profile?.entryYearId?yearLabel(profile.entryYearId):'نامشخص'} · {(visibleResponse&&!responseEditable?visibleResponse.snapshot.isTrackSelected:profile?.isTrackSelected)?'گرایش انتخاب شده':'گرایش رسمی انتخاب نشده'}.
            این موارد برای گزارش به مدیر گروه از سمت سرور خوانده می‌شوند.
          </p>
          <h4 className="font-black">کدام درس‌ها را احتمالاً ترم آینده می‌خواهی؟</h4>
          <div className="grid gap-2 sm:grid-cols-2">
            {survey.courseIds.map(courseId=>{
              const impacted = downstreamCourseIds(courseId,survey.curriculumId||'',rules).length;
              return <label key={courseId} className="flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border border-slate-200 p-3 hover:border-teal-400 dark:border-slate-700">
                <input type="checkbox" checked={visibleSelectedCourses.includes(courseId)} disabled={busy||!detailReady||!responseEditable} onChange={()=>setSelectedCourses(toggle(courseId))} className="h-4 w-4"/>
                <span className="min-w-0"><span className="block text-sm font-bold">{courseMap.get(courseId)?.name||courseId}</span><span className="text-xs text-slate-500 dark:text-slate-400">{!chartReady?'روابط درسی هنوز بارگذاری نشده‌اند':impacted>0?`بر اساس گراف موجود، به ${impacted} درس بعدی وابستگی دارد (پیشنهاد، نه مجوز)`:'بدون وابستگی مستقیم یا غیرمستقیمِ ثبت‌شده'}</span></span>
              </label>;
            })}
          </div>
          {!!survey.questions?.length&&<DemandQuestionFields
            questions={survey.questions} answers={visibleAnswers}
            disabled={busy||!detailReady||!responseEditable}
            onChange={setAnswers}/>}
          {!!survey.questions?.length&&detailReady&&<div role="status"
            className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-xs font-bold text-teal-900 dark:border-teal-800 dark:bg-teal-950/30 dark:text-teal-200">
            تکمیل سؤال‌های اجباری قابل‌مشاهده: {answeredRequired.toLocaleString('fa-IR')}
            {' از '}{requiredAnswers.length.toLocaleString('fa-IR')}
            {requiredAnswers.length>0&&<div className="mt-2 h-2 overflow-hidden rounded-full bg-white dark:bg-slate-800">
              <div className="h-full bg-teal-700 transition-all" style={{
                width:((answeredRequired/requiredAnswers.length)*100)+'%',
              }}/>
            </div>}
          </div>}
          {detailReady&&unconfirmedResponseKey===currentDetailKey&&<div className="rounded-xl border border-amber-300 p-3 text-xs leading-6 dark:border-amber-800">
            <p>بدون پاک‌کردن تغییرات فرم یا ارسال دوباره، می‌توانی پاسخ ذخیره‌شده را بررسی کنی.</p>
            <button type="button" disabled={busy} onClick={()=>void submit(true)}
              className="mt-2 min-h-11 rounded-xl border border-amber-400 px-4 font-bold disabled:opacity-50">
              بررسی پاسخ ذخیره‌شده
            </button>
          </div>}
          <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-slate-600 dark:text-slate-300">{visibleSelectedCourses.length} درس انتخاب شده · {visibleResponse?(responseEditable?'پاسخ قبلی قابل ویرایش است':'پاسخ قبلی · فقط مشاهده'):(responseEditable?'اولین پاسخ شما':'پاسخ‌دهی در دسترس نیست')}</p>
            <button type="button" disabled={busy||!detailReady||!responseEditable} onClick={()=>void submit()} className="min-h-12 rounded-xl bg-teal-800 px-6 text-sm font-black text-white disabled:opacity-50">{busy?'در حال ذخیره…':'ثبت/به‌روزرسانی درخواست‌ها'}</button>
          </div>
        </section>
      )}

      {survey && role==='admin' && isManagedSurvey(survey) && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h3 className="text-lg font-black">{survey.title}</h3><p className="text-xs text-slate-500 dark:text-slate-400">وضعیت: {demandPhaseLabels[demandWindowPhase(survey,windowClock)]} · نیمسال: {terms.find(t=>t.id===survey.targetTermId)?.name || survey.targetTermId}</p></div>
            <div className="flex flex-wrap gap-2">
              {!survey.multiCohortGroupId&&(survey.status==='DRAFT'||survey.status==='CLOSED')&&<button disabled={busy||selectedDraftIsEditing} type="button" onClick={()=>void updateStatus('OPEN')} className="min-h-11 rounded-xl bg-teal-800 px-3 text-xs font-bold text-white">بازکردن برای دانشجویان</button>}
              {!survey.multiCohortGroupId&&survey.status==='DRAFT'&&<button disabled={busy||selectedDraftIsEditing} aria-expanded={selectedDraftIsEditing} type="button"
                onClick={()=>beginDraftEdit(survey)}
                className="min-h-11 rounded-xl border border-violet-400 px-3 text-xs font-bold text-violet-900 dark:text-violet-200">
                ویرایش سؤال‌ها و زمان‌بندی پیش‌نویس
              </button>}
              {survey.status==='OPEN'&&<button disabled={busy} type="button"
                onClick={event=>void shareSurvey(survey,event.currentTarget)}
                className="min-h-11 rounded-xl border border-teal-300 px-3 text-xs font-bold text-teal-900 dark:text-teal-200">
                کپی لینک امن فرم برای دانشجویان
              </button>}
              <button disabled={busy} type="button" onClick={event=>requestTemplateCopy(event.currentTarget)}
                className="min-h-11 rounded-xl border border-indigo-300 px-3 text-xs font-bold text-indigo-900 dark:text-indigo-200">
                استفاده از این فرم به‌عنوان الگو
              </button>
              {!survey.multiCohortGroupId&&survey.status==='OPEN'&&<button disabled={busy} type="button" onClick={()=>void updateStatus('CLOSED')} className="min-h-11 rounded-xl border border-amber-400 px-3 text-xs font-bold text-amber-700">بستن نیازسنجی</button>}
              {!survey.multiCohortGroupId&&survey.status==='CLOSED'&&<button disabled={busy} type="button" onClick={()=>void updateStatus('ARCHIVED')} className="min-h-11 rounded-xl border border-slate-300 px-3 text-xs font-bold">آرشیو</button>}
              <button type="button" disabled={busy||!detailReady} onClick={()=>void exportSummary()}
                className="flex min-h-11 items-center gap-2 rounded-xl border border-teal-400 px-3 text-xs font-bold text-teal-900 dark:text-teal-200">
                <Download className="h-4 w-4"/> گزارش تجمیعی بدون نام دانشجو
              </button>
              {(user?.permissions?.includes('demand.export')||user?.roles?.includes('super-admin'))&&
                <button type="button" disabled={busy||!detailReady} onClick={()=>void exportFile()}
                  className="flex min-h-11 items-center gap-2 rounded-xl border border-amber-400 px-3 text-xs font-bold text-amber-900 dark:text-amber-200">
                  <Download className="h-4 w-4"/> CSV با مشخصات دانشجویان (مجوز ویژه)
                </button>}
              {(user?.permissions?.includes('demand.export')||user?.roles?.includes('super-admin'))&&
                !!survey.questions?.length&&<button type="button" disabled={busy||!detailReady}
                  onClick={()=>void exportPrivateAnswers()}
                  className="flex min-h-11 items-center gap-2 rounded-xl border border-rose-300 px-3 text-xs font-bold text-rose-800 dark:text-rose-200">
                  <Download className="h-4 w-4"/> خروجی خصوصی پاسخ سؤال‌ها
                </button>}
            </div>
          </div>
          {visibleInvitation&&<div className="space-y-2 rounded-xl border border-teal-300 p-3 dark:border-teal-900">
            <label className="block text-sm font-bold">
              لینک این فرم برای دانشجویان
              <input ref={invitationField} type="text" readOnly dir="ltr" value={visibleInvitation.url}
                onFocus={event=>event.currentTarget.select()}
                className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-slate-50 px-3 text-left text-sm dark:border-slate-700 dark:bg-slate-950"/>
            </label>
            <p role="status" className="text-xs font-semibold">{visibleInvitation.copy==='copied'?'لینک ورود به همین فرم کپی شد.'
              :visibleInvitation.copy==='manual'?'کپی خودکار انجام نشد؛ لینک را دستی کپی کنید.'
              :'در حال تلاش برای کپی؛ می‌توانید لینک را دستی هم کپی کنید.'}</p>
            <p className="text-xs text-slate-600 dark:text-slate-300">باز کردن لینک به حساب دانشجو و ورودی مرتبط نیاز دارد.</p>
          </div>}
          {detailReady&&user&&(user.permissions?.includes('demand.export')||user.roles?.includes('super-admin'))&&
            <DemandParticipantReport key={JSON.stringify([user.id,user.demandScopes,currentDetailKey,survey.multiCohortGroupId])} surveyId={survey.id} groupId={survey.multiCohortGroupId} courses={[...new Set(survey.multiCohortGroupId?surveys.filter(isManagedSurvey).filter(row=>row.multiCohortGroupId===survey.multiCohortGroupId).flatMap(row=>row.courseIds):survey.courseIds)].map(id=>({id,name:courseMap.get(id)?.name||id}))} shortcut={participantShortcut?.key===currentDetailKey?participantShortcut:undefined}/>}
          {survey.status==='DRAFT'&&editingSurveyId===survey.id&&<section
            aria-label="ویرایش امن فرم پیش‌نویس"
            className="space-y-3 rounded-2xl border border-violet-300 bg-violet-50/30 p-3 dark:border-violet-800 dark:bg-violet-950/20">
            <h4 className="text-sm font-black">ویرایش پیش‌نویس فرم</h4>
            <p role="status" className="text-xs font-semibold text-violet-900 dark:text-violet-200">
              برای بازکردن فرم، ابتدا ویرایش را ذخیره یا لغو کن.
            </p>
            <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">
              تمام اجزای پیش‌نویس، از جمله نیمسال هدف، دروس، حدنصاب‌ها، زمان‌بندی و سؤال‌ها قابل اصلاح‌اند.
              رشته و ورودی همین فرم ثابت می‌مانند تا تقاضای ورودی‌ها مخلوط نشود.
            </p>
            <fieldset disabled={busy||!!draftEditCheck} className="space-y-3">
            <label className="block text-xs font-bold">عنوان فرم
              <input maxLength={160} value={editTitle} disabled={busy}
                onChange={e=>setEditTitle(e.target.value)} className="darschin-field mt-1 min-h-11"/>
            </label>
            <label className="block text-xs font-bold">راهنمای فرم
              <textarea rows={2} maxLength={1000} value={editDescription} disabled={busy}
                onChange={e=>setEditDescription(e.target.value)} className="darschin-field mt-1"/>
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="text-xs font-bold">شروع پاسخ‌دهی
                <input type="datetime-local" value={editStartsAt} disabled={busy}
                  onChange={e=>setEditStartsAt(e.target.value)} className="darschin-field mt-1 min-h-11"/>
              </label>
              <label className="text-xs font-bold">پایان پاسخ‌دهی
                <input type="datetime-local" value={editEndsAt} disabled={busy}
                  onChange={e=>setEditEndsAt(e.target.value)} className="darschin-field mt-1 min-h-11"/>
              </label>
            </div>
            <section className="space-y-3 rounded-2xl border border-teal-200 bg-white p-3 dark:border-teal-900 dark:bg-slate-900"
              aria-label="ویرایش دروس و حدنصاب پیش‌نویس">
              <h5 className="text-sm font-black">دروس نیازسنجی و حدنصاب پیشنهادی</h5>
              <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">
                چارت همین ورودی مبناست؛ افزودن، حذف و تغییر حدنصاب فقط پیش از انتشار ذخیره می‌شود.
              </p>
              <label className="block text-xs font-bold">نیمسال مورد نیازسنجی
                <select value={editTermValid?editTerm:''} disabled={busy} onChange={e=>setEditTerm(e.target.value)}
                  className="darschin-field mt-1 min-h-11 w-full">
                  <option value="" disabled>نیمسال هدف معتبر را انتخاب کن</option>
                  {editTermOptions.map(term=>
                    <option key={term.id} value={term.id}>{term.name}</option>)}
                </select>
              </label>
              {!editReady&&<div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                <p role={editLoadError?'alert':'status'}>{editLoadError||'در حال دریافت فهرست دروس همین چارت…'}</p>
                {editLoadError&&<button type="button" disabled={busy} onClick={()=>{
                  setEditLoadError('');
                  setEditCatalogAttempt(attempt=>attempt+1);
                }} className="mt-2 min-h-10 rounded-lg border border-current px-3 font-bold">
                  دریافت دوباره درس‌های چارت
                </button>}
              </div>}
              {editReady&&<>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold">
                    {editCourseIds.length.toLocaleString('fa-IR')} درس انتخاب‌شده
                  </span>
                  <div className="flex gap-2">
                    <button type="button" disabled={busy||!editAvailableIds.length}
                      onClick={()=>setEditCourseIds(editAvailableIds.slice(0,100))}
                      className="min-h-10 rounded-lg border border-teal-300 px-3 text-xs font-bold disabled:opacity-40">
                      انتخاب همه
                    </button>
                    <button type="button" disabled={busy||!editCourseIds.length}
                      onClick={()=>setEditCourseIds([])}
                      className="min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-bold disabled:opacity-40">
                      پاک‌کردن
                    </button>
                  </div>
                </div>
                {!!editMissingIds.length&&<div role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 p-3 dark:border-rose-900 dark:bg-rose-950/30">
                  <p className="text-xs font-bold text-rose-800 dark:text-rose-200">
                    تعدادی درس قبلی دیگر در چارت فعال نیستند؛ قبل از ذخیره حذفشان کن.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">{editMissingIds.map(id=>
                    <button key={id} type="button" disabled={busy}
                      onClick={()=>setEditCourseIds(prev=>prev.filter(x=>x!==id))}
                      className="min-h-10 rounded-lg border border-rose-300 px-2 text-xs text-rose-800 dark:text-rose-200">
                      حذف {courseMap.get(id)?.name||id}
                    </button>)}</div>
                </div>}
                <input type="search" value={editSearch} disabled={busy} aria-label="جستجوی دروس پیش‌نویس"
                  onChange={e=>setEditSearch(e.target.value)}
                  placeholder="نام یا کد درس را جستجو کن"
                  className="darschin-field min-h-11 w-full"/>
                <div className="grid max-h-96 gap-2 overflow-auto sm:grid-cols-2">
                  {draftCourseQuery&&editAvailableIds.length>0&&matchingDraftCourseIds.length===0&&
                    <p role="status" className="text-xs text-slate-600 dark:text-slate-300">در درس‌های قابل انتخاب نتیجه‌ای پیدا نشد.</p>}
                  {matchingDraftCourseIds.map(id=><div key={id}
                    className="rounded-xl border border-slate-200 p-2 dark:border-slate-700">
                    <label className="flex min-h-11 items-center gap-2 text-xs font-bold">
                      <input type="checkbox" checked={editCourseIds.includes(id)} disabled={busy}
                        onChange={()=>setEditCourseIds(prev=>prev.includes(id)?
                          prev.filter(x=>x!==id):prev.length>=100?prev:[...prev,id])}/>
                      <span>{courseMap.get(id)?.name||id}
                        <span className="block text-[11px] font-normal text-slate-500">
                          {courseMap.get(id)?.code||''}
                        </span>
                      </span>
                    </label>
                    {editCourseIds.includes(id)&&<label className="mt-1 block text-xs font-bold">
                      حدنصاب پیشنهادی این درس
                      <input type="number" min={0} max={500} step={1} disabled={busy}
                        value={editMinimums[id]??0}
                        onChange={e=>setEditMinimums(old=>({...old,[id]:Number(e.target.value)}))}
                        className="darschin-field mt-1 min-h-10 w-full"/>
                    </label>}
                  </div>)}
                </div>
              </>}
            </section>
            <DemandFormBuilder value={editQuestions} onChange={setEditQuestions} disabled={busy||!!draftEditCheck}/>
            </fieldset>
            {draftEditCheck&&<div className="space-y-2 rounded-xl border border-amber-400 p-3 text-xs leading-6">
              <p role="status">{draftEditCheck.checked
                ?'نسخهٔ فعلی با تغییرات شما مطابقت ندارد یا در دسترس نیست. تغییرات شما باقی مانده‌اند.'
                :'پیش از ارسال دوباره، نسخهٔ فعلی را بررسی کن. این بررسی چیزی ذخیره یا منتشر نمی‌کند.'}</p>
              <button type="button" disabled={busy} onClick={()=>void checkSavedDraft()}
                className="min-h-11 rounded-xl border border-current px-4 font-bold">بررسی نسخهٔ ذخیره‌شده</button>
            </div>}
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={()=>void saveDraft()}
                disabled={busy||!!draftEditCheck||!editReady||!editTermValid||!editCourseIds.length||editCourseIds.length>100||
                  !!editMissingIds.length||editTitle.trim().length<5||!parseDemandQuestions(editQuestions).ok}
                className="min-h-11 rounded-xl bg-violet-800 px-4 text-xs font-black text-white disabled:opacity-40">
                ذخیره تغییرات پیش‌نویس
              </button>
              <button type="button" disabled={busy} onClick={cancelDraftEdit}
                className="min-h-11 rounded-xl border border-slate-300 px-4 text-xs font-bold">
                {draftEditCheck?'انصراف از ویرایش و بارگذاری دوباره':'انصراف'}
              </button>
            </div>
          </section>}
          {(survey.startsAt!==undefined||survey.endsAt!==undefined)&&<div>
            <DemandResponseWindow startsAt={survey.startsAt} endsAt={survey.endsAt}/>
            <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">انتشار فرم به معنای نادیده‌گرفتن بازهٔ زمانی نیست.</p>
          </div>}
          <div className="rounded-xl bg-teal-50 p-4 dark:bg-teal-950/40"><p className="text-xs font-semibold text-teal-900 dark:text-teal-200">تعداد دانشجویان پاسخ‌دهنده</p><strong className="text-3xl font-black">{visibleReport?.participantCount ?? '—'}</strong></div>
          {visibleReport?.participation&&<DemandParticipationReport stats={visibleReport.participation}/>}

          {visibleReport&&<DemandWorkbookExport key={'workbook:'+currentDetailKey} survey={survey} report={visibleReport}
            scopeLabel={[survey.universityId,survey.campusId,survey.degreeLevelId,survey.majorId,
              survey.entryYearIds.map(yearLabel).join('، '),terms.find(t=>t.id===survey.targetTermId)?.name||survey.targetTermId].join(' · ')}
            courseLabel={id=>({name:courseMap.get(id)?.name||id,code:courseMap.get(id)?.code||id})}/>}
          {visibleReport&&<DemandCourseReport key={'course-report:'+currentDetailKey}
            filters={courseReportFilters} onChangeFilters={updateCourseReportFilters} onViewStudents={(user?.roles?.includes('super-admin')||user?.permissions?.includes('demand.export'))?id=>{
            setParticipantShortcut(old=>({key:currentDetailKey,id,revision:(old?.revision||0)+1}));
            document.getElementById('demand-participant-report')?.scrollIntoView({block:'start'});
          }:undefined} rows={visibleReport?.byCourse.map(item=>({
            ...item,name:courseMap.get(item.courseId)?.name||item.courseId,
            code:courseMap.get(item.courseId)?.code||'',
          }))}/>}
          {visibleReport&&<DemandDependencyPanel key={'dependency-panel:'+currentDetailKey} survey={survey} dependency={visibleReport.dependency}
            counts={visibleReport.byCourse} courseName={id=>courseMap.get(id)?.name||id}
            trackName={id=>tracks.find(t=>t.id===id)?.name||id}/>}
          {visibleReport&&<DemandCapacityPlanner key={capacityScope} survey={survey} report={visibleReport}
            inputs={capacityInputs} updateInputs={updateCapacityInputs} courseName={id=>courseMap.get(id)?.name||id}/>}
          {visibleReport&&<DemandTermAggregate key={JSON.stringify(['term-aggregate',user?.id,user?.demandScopes,currentDetailKey])} survey={survey} surveys={surveys.filter(isManagedSurvey)} chosen={aggregateIds}
            updateChosen={updateAggregateIds} courseName={id=>courseMap.get(id)?.name||id} yearLabel={id=>String(yearLabel(id))}/>}
          {visibleReport&&<DemandComparison key={'survey-comparison:'+currentDetailKey} survey={survey} surveys={surveys.filter(isManagedSurvey)} report={visibleReport}
            selected={selectedComparisonId} onSelect={selectComparison} courseName={id=>courseMap.get(id)?.name||id}
            surveyLabel={s=>s.title+' · '+(terms.find(t=>t.id===s.targetTermId)?.name||s.targetTermId)+' · '+s.entryYearIds.map(yearLabel).join('، ')+' · '+(s.trackIds.length?s.trackIds.map(id=>tracks.find(t=>t.id===id)?.name||id).join('، '):'مشترک')}/>}
          {!!visibleReport?.byQuestion?.length&&<section aria-label="آمار سؤال‌های فرم" className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-black">نتایج سؤال‌های اختصاصی (فقط آمار کلی)</h4>
              <button type="button" disabled={busy||!detailReady} onClick={()=>void exportSummary('questions')}
                className="min-h-11 rounded-xl border border-slate-300 px-3 text-xs font-bold disabled:opacity-40 dark:border-slate-600">
                دریافت CSV آمار سؤال‌ها
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {visibleReport.byQuestion.map(item=><article key={item.id}
                className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <strong className="text-xs text-slate-950 dark:text-white">{item.title}</strong>
                <p className="mt-1 text-[11px] text-slate-500">
                  {item.answeredCount.toLocaleString('fa-IR')} پاسخ
                  {typeof item.visibleCount==='number'&&` از ${item.visibleCount.toLocaleString('fa-IR')} نفر مشمول سؤال`}
                  {item.textAnswersPrivate?' · متن پاسخ‌ها خصوصی است':''}
                </p>
                {!!item.options.length&&<div className="mt-2 space-y-1">
                  {item.options.map(option=><div key={option.label}
                    className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-800">
                    <span>{option.label}</span><strong>{option.count.toLocaleString('fa-IR')}</strong>
                  </div>)}
                </div>}
              </article>)}
            </div>
            <p className="text-xs text-slate-500">متن پاسخ‌های تشریحی در این گزارش عمومی نمایش داده نمی‌شود؛ فقط مدیر دارای مجوز ویژه می‌تواند خروجی جداگانه دریافت کند.</p>
          </section>}
          <p className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-300"><ShieldCheck className="h-4 w-4"/> گزارش ریز فقط برای مدیر دارای مجوز صادر می‌شود؛ این آمار تشکیل کلاس نیست.</p>
        </section>
      )}
      {role==='admin'&&<dialog ref={templateDialog} role="alertdialog" aria-modal="true"
        aria-labelledby="demand-template-title" aria-describedby="demand-template-desc"
        onCancel={event=>{event.preventDefault();finishTemplateCopy(false);}}
        className="darschin-dialog m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 backdrop:bg-black/60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
        <h3 id="demand-template-title" className="font-black">جایگزینی پیش‌نویس با الگو؟</h3>
        <p id="demand-template-desc" className="my-3 text-sm leading-7">
          الگو جای پیش‌نویس ثبت‌نشدهٔ نیازسنجی جدید را می‌گیرد. فرم ذخیره‌شده و پاسخ‌های دانشجویان تغییر نمی‌کنند.
        </p>
        <div className="flex flex-wrap gap-2">
          <button ref={keepTemplateDraft} type="button" onClick={()=>finishTemplateCopy(false)}
            className="min-h-11 rounded-xl bg-teal-800 px-4 text-sm font-bold text-white">ادامهٔ ویرایش پیش‌نویس</button>
          <button type="button" onClick={()=>finishTemplateCopy(true)}
            className="min-h-11 rounded-xl border border-rose-400 px-4 text-sm font-bold">جایگزینی با الگو</button>
        </div>
      </dialog>}
      {role==='student'&&<dialog ref={reviewDraftDialog} role="alertdialog" aria-modal="true"
        aria-labelledby="demand-unsaved-title" aria-describedby="demand-unsaved-desc"
        onCancel={e=>{e.preventDefault();finishReview(false);}}
        className="darschin-dialog m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 backdrop:bg-black/60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
        <h3 id="demand-unsaved-title" className="font-black">تغییرات ذخیره‌نشده</h3>
        <p id="demand-unsaved-desc" className="my-3 text-sm leading-7">
          با ادامه، تغییرات ثبت‌نشدهٔ همین فرم پاک می‌شوند. پاسخ قبلیِ ثبت‌شده تغییر نمی‌کند.
        </p>
        <div className="flex flex-wrap gap-2">
          <button ref={keepDraftButton} type="button" onClick={()=>finishReview(false)}
            className="min-h-11 rounded-xl bg-teal-800 px-4 text-sm font-bold text-white">ادامهٔ ویرایش</button>
          <button type="button" onClick={()=>finishReview(true)}
            className="min-h-11 rounded-xl border border-rose-400 px-4 text-sm font-bold">کنار گذاشتن تغییرات</button>
        </div>
      </dialog>}
    </div>
  );
};
