import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../utils/api';
import { CurriculumVersionControls, activeVersionsFor } from './CurriculumVersionControls';
import { NewCurriculumForm } from './NewCurriculumForm';
import {curriculumRuleText,createCurriculumRuleExpression} from '../domain/curriculum-review';
import {CurriculumReviewPanel} from './CurriculumReviewPanel';
import {CurriculumVersionDiff} from './CurriculumVersionDiff';
import { ruleScopeCourseIds, scopedDependencyErrors } from '../domain/curriculum-rule-scope';
import { isCurriculumRecord } from '../domain/curriculum-receipt';
import { sameCurriculumScope, type CurriculumScope } from '../domain/student-curriculum';
import { Plus, Search, Layers, ChevronDown, ChevronRight, Edit2, Trash2, Check, X, ShieldAlert, BookOpen, GitFork } from 'lucide-react';
import { Curriculum, CurriculumCourse, Course, AcademicRule, Track, Major, EntryYear, CourseClassification } from '../types';

type ChartDetails = {
  curriculum: Curriculum;
  courses: (CurriculumCourse & { course?: Course })[];
  prerequisites: AcademicRule[];
  corequisites: AcademicRule[];
};
const validChartDetails=(details:ChartDetails|undefined,id:string):details is ChartDetails=>Boolean(
  details?.curriculum?.id===id&&typeof details.curriculum.name==='string'&&typeof details.curriculum.version==='string'&&
  ['active','draft','archived'].includes(details.curriculum.status)&&
  Array.isArray(details.courses)&&details.courses.every(row=>
    row?.curriculumId===id&&typeof row.id==='string'&&typeof row.courseId==='string')&&
  Array.isArray(details.prerequisites)&&details.prerequisites.every(rule=>
    rule?.curriculumId===id&&rule.relationshipType==='PREREQUISITE'&&rule.expression)&&
  Array.isArray(details.corequisites)&&details.corequisites.every(rule=>
    rule?.curriculumId===id&&rule.relationshipType==='COREQUISITE'&&rule.expression),
);

type RuleForm = { sourceCourseId: string; additionalCourseIds:string[]; operator:'AND'|'OR'; relationshipType: 'PREREQUISITE' | 'COREQUISITE'; trackId: string };
type CloneIntent = {sourceId:string; scope:CurriculumScope; version:string; name:string};
const matchesCloneDestination=(value:unknown,intent:CloneIntent):value is Curriculum=>
  isCurriculumRecord(value)&&value.id!==intent.sourceId&&value.status==='draft'&&
  sameCurriculumScope(value,intent.scope)&&value.version===intent.version&&value.name===intent.name;
const emptyRule: RuleForm = { sourceCourseId: '', additionalCourseIds:[],operator:'AND',relationshipType: 'PREREQUISITE', trackId: '' };
const emptyCourseAssignment = {courseId:'',trackId:'',suggestedSemester:1,classification:'MAJOR_REQUIRED'};

export const AdminCurriculumBuilder: React.FC = () => {
  const { user } = useAuth();
  const [curricula, setCurricula] = useState<Curriculum[]>([]);
  const [majors, setMajors] = useState<Major[]>([]);
  const [entryYears, setEntryYears] = useState<EntryYear[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);

  const [loading, setLoading] = useState(true);
  const [operationError, setOperationError] = useState('');
  const [chartSearch,setChartSearch]=useState('');
  const [chartListError,setChartListError]=useState('');
  const [chartListPending,setChartListPending]=useState(true);
  const chartListRequest=useRef(0);
  const chartListChanges=useRef(0);

  const [publishing, setPublishing] = useState(false);
  const [publishNotice, setPublishNotice] = useState('');
  const [publishedAway,setPublishedAway]=useState<Curriculum|null>(null);
  const publishPending=useRef(false);
  const [cloneOpen,setCloneOpen]=useState(false);
  const [cloneYear,setCloneYear]=useState('');
  const [cloneVersion,setCloneVersion]=useState('1.0');
  const [cloneName,setCloneName]=useState('');
  const [cloneRules,setCloneRules]=useState(true);
  const [cloning,setCloning]=useState(false);
  const [checkingClone,setCheckingClone]=useState(false);
  const [cloneRecovery,setCloneRecovery]=useState<CloneIntent|null>(null);
  const [recoveredClone,setRecoveredClone]=useState<Curriculum|null>(null);
  const cloneBusy=cloning||checkingClone;

  const [cloneFeedback,setCloneFeedback]=useState('');
  const [completedClone,setCompletedClone]=useState<Curriculum|null>(null);
  const clonePending=useRef(false);
  const [selectedCurriculumId, setSelectedCurriculumId] = useState<string | null>(null);
  const detailsRequestRef = useRef(0);
  const selectedChartRef = useRef<string | null>(null);
  const chartSelectionRevision = useRef(0);
  const assignmentsPending = useRef(new Set<string>());
  const [assignmentSaves,setAssignmentSaves] = useState<ReadonlySet<string>>(() => new Set());
  const ruleWritePending = useRef(false);
  const [ruleSaving, setRuleSaving] = useState(false);
  
  const [curriculumFull, setCurriculumFull] = useState<ChartDetails|null>(null);
  const [detailError,setDetailError] = useState<{id:string;message:string}|null>(null);
  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);

  const [addCourseForm, setAddCourseForm] = useState(emptyCourseAssignment);
  const [addRuleForm, setAddRuleForm] = useState<RuleForm>(emptyRule);

  const matchingCharts=curricula.filter(c=>{
    const major=majors.find(m=>m.id===c.majorId)?.name||'';
    const year=entryYears.find(y=>y.id===c.entryYearId)?.year?.toString()||'';
    const search=chartSearch.trim().toLowerCase();
    return !search||[c.name,c.version,major,year].some(value=>value.toLowerCase().includes(search));
  });
  const selectedChart=curriculumFull?.curriculum.id===selectedCurriculumId ? curriculumFull.curriculum : undefined;
  const currentDetailError=detailError?.id===selectedCurriculumId?detailError:null;
  const hasAdminPermission=(permission:string)=>Boolean(user && (
    (user.id==='usr-super' && user.roles.includes('super-admin')) ||
    (user.roles.includes('admin') && user.permissions?.includes(permission))
  ));
  const canManageChart=hasAdminPermission('curriculum.manage');
  const canManageRules=hasAdminPermission('prerequisite.manage');
  const editable=canManageChart&&selectedChart?.status==='draft';
  const rulesEditable=editable&&canManageRules;
  const ruleActionLabel=rulesEditable?'تنظیم پیش‌نیاز و هم‌نیاز':'نمایش پیش‌نیاز و هم‌نیاز';
  const savingAssignment=selectedCurriculumId!==null&&assignmentSaves.has(selectedCurriculumId);
  const activeVersions=selectedChart?activeVersionsFor(selectedChart,curricula):[];
  const isDemo=typeof window!=='undefined'&&(window.location.pathname.startsWith('/demo/')||window.location.hash==='#/demo'||window.location.hash.startsWith('#/demo/'));
  const relevantTracks=tracks.filter(t=>t.active&&t.majorId===selectedChart?.majorId);
  const assignments: CurriculumCourse[]=selectedChart ? curriculumFull?.courses??[] : [];
  const commonRuleTargets=ruleScopeCourseIds(assignments,selectedCurriculumId||'');
  const scopeOptions=activeCourseId ? [
    ...(commonRuleTargets.has(activeCourseId)?[{id:'',name:'مشترک برای همهٔ گرایش‌ها'}]:[]),
    ...relevantTracks.filter(track=>ruleScopeCourseIds(assignments,selectedCurriculumId||'',track.id).has(activeCourseId)),
  ] : [];
  const ruleScopeValid=scopeOptions.some(option=>option.id===addRuleForm.trackId);
  const scopeCourses=ruleScopeValid
    ? ruleScopeCourseIds(assignments,selectedCurriculumId||'',addRuleForm.trackId)
    : new Set<string>();
  const relevantRuleCourses=courses.filter(c=>c.active&&scopeCourses.has(c.id)&&c.id!==activeCourseId);
  const sourceIds=[addRuleForm.sourceCourseId,...addRuleForm.additionalCourseIds];
  const ruleExpression=activeCourseId?createCurriculumRuleExpression(sourceIds,addRuleForm.operator,scopeCourses,activeCourseId):null;
  const ruleCandidate:AcademicRule|null=ruleExpression&&selectedCurriculumId&&activeCourseId?{id:'__local_rule_preview__',curriculumId:selectedCurriculumId,targetCourseId:activeCourseId,relationshipType:addRuleForm.relationshipType,trackId:addRuleForm.trackId||null,expression:ruleExpression}:null;
  const rulePreviewErrors=ruleCandidate&&curriculumFull?scopedDependencyErrors(assignments,[...curriculumFull.prerequisites,...curriculumFull.corequisites,ruleCandidate],ruleCandidate.curriculumId,ruleCandidate.trackId):[];
  const canWriteRule=rulesEditable&&ruleScopeValid&&!ruleSaving&&Boolean(ruleCandidate)&&sourceIds.every(id=>relevantRuleCourses.some(c=>c.id===id))&&!rulePreviewErrors.length;
  const scopeLabel=(trackId?:string|null)=>trackId
    ? 'فقط گرایش: '+(tracks.find(t=>t.id===trackId)?.name||'گرایش نامشخص')
    : 'مشترک برای همهٔ گرایش‌ها';
  const courseName=(id:string)=>courses.find(course=>course.id===id)?.name||id;
  const ruleKind=(rule:AcademicRule)=>rule.relationshipType==='PREREQUISITE'?'پیش‌نیاز':'هم‌نیاز';
  const ruleSources=(rule:AcademicRule)=>curriculumRuleText(rule.expression,courseName);
  const ruleRemoveLabel=(rule:AcademicRule)=>'حذف '+ruleKind(rule)+' '+ruleSources(rule)+'، '+scopeLabel(rule.trackId);

  function selectChart(id:string|null){
    if(selectedChartRef.current!==id)chartSelectionRevision.current++;
    selectedChartRef.current=id;
    setSelectedCurriculumId(id);
  }

  function chooseRuleTarget(assignment:CurriculumCourse){
    if(ruleWritePending.current)return;
    setActiveCourseId(assignment.courseId);
    setAddRuleForm({...emptyRule,trackId:assignment.trackId||''});
    setOperationError('');
  }

  const updateStoredCharts=(update:(charts:Curriculum[])=>Curriculum[])=>{
    chartListChanges.current++;
    setCurricula(update);
  };
  const reloadChartList = async () => {
    const request=++chartListRequest.current;
    const change=chartListChanges.current;
    setChartListError('');
    setChartListPending(true);
    try {
      const response=await apiRequest<unknown>('/api/curriculum');
      if(request!==chartListRequest.current)return;
      if(change!==chartListChanges.current){
        setChartListError('چارت‌ها هنگام دریافت فهرست تغییر کردند؛ برای دیدن فهرست تازه دوباره بررسی کن.');
        return;
      }
      if(response.success&&Array.isArray(response.data)&&response.data.every(isCurriculumRecord)&&
        new Set(response.data.map(chart=>chart.id)).size===response.data.length){
        setCurricula(response.data);
      }else{
        setChartListError(response.success?'پاسخ فهرست چارت‌ها کامل یا معتبر نیست.':response.error||'فهرست چارت‌ها دریافت نشد.');
      }
    }catch{
      if(request===chartListRequest.current)setChartListError('ارتباط برای دریافت فهرست چارت‌ها برقرار نشد.');
    }finally{
      if(request===chartListRequest.current)setChartListPending(false);
    }
  };

  const fetchData = async () => {
    setLoading(true);
    const [,majRes,yearRes,trkRes,crsRes] = await Promise.all([
      reloadChartList(),
      apiRequest('/api/academic/majors'),
      apiRequest('/api/academic/entry-years'),
      apiRequest('/api/academic/tracks'),
      apiRequest('/api/academic/courses')
    ]);
    if(majRes.success&&Array.isArray(majRes.data))setMajors(majRes.data);
    if(yearRes.success&&Array.isArray(yearRes.data))setEntryYears(yearRes.data);
    if(trkRes.success&&Array.isArray(trkRes.data))setTracks(trkRes.data);
    if(crsRes.success&&Array.isArray(crsRes.data))setCourses(crsRes.data);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const loadCurriculumDetails = async (id: string) => {
    if(selectedChartRef.current!==id)return;
    const requestId=++detailsRequestRef.current;
    setCurriculumFull(null);
    setDetailError(null);
    try {
      const res=await apiRequest<ChartDetails>(`/api/curriculum/${encodeURIComponent(id)}/full`);
      if(requestId!==detailsRequestRef.current||selectedChartRef.current!==id)return;
      if(res.success&&validChartDetails(res.data,id)){setCurriculumFull(res.data);return;}
      setDetailError({id,message:res.success?'پاسخ جزئیات این چارت کامل یا معتبر نیست.':res.error||'جزئیات چارت دریافت نشد.'});
    } catch {
      if(requestId===detailsRequestRef.current&&selectedChartRef.current===id)
        setDetailError({id,message:'ارتباط برای دریافت جزئیات چارت برقرار نشد.'});
    }
  };

  useEffect(() => {
    ++detailsRequestRef.current;
    setCurriculumFull(null);
    setDetailError(null);
    setOperationError('');
    setPublishNotice('');
    setCloneOpen(false);
    setCloneYear('');
    setCloneName('');
    setCloneFeedback('');
    setCloneRecovery(null);
    setRecoveredClone(null);
    setAddCourseForm(emptyCourseAssignment);
    setAddRuleForm(emptyRule);
    setActiveCourseId(null);
    if (selectedCurriculumId) void loadCurriculumDetails(selectedCurriculumId);
  }, [selectedCurriculumId]);

  const handlePublishChart = async () => {
    const id=selectedCurriculumId;
    if(!id||!selectedChart||!editable||activeVersions.length||!curriculumFull?.courses?.length||publishPending.current)return;
    if(!window.confirm('پس از فعال‌سازی، این چارت برای دانشجویان همین رشته و ورودی در دسترس قرار می‌گیرد. ادامه می‌دهید؟'))return;
    const revision=chartSelectionRevision.current;
    const sameSelection=()=>selectedChartRef.current===id&&chartSelectionRevision.current===revision;
    const uncertain='نتیجهٔ فعال‌سازی مشخص نیست. پیش از تلاش دوباره، وضعیت همین چارت را بررسی کن.';
    publishPending.current=true;
    setPublishing(true);setPublishNotice('');setPublishedAway(null);
    try {
      const result=await apiRequest<Curriculum>('/api/curriculum/'+encodeURIComponent(id),{
        method:'PUT',body:JSON.stringify({status:'active'}),
      });
      if(!result.success){
        if(sameSelection())setPublishNotice(result.error||uncertain);
        return;
      }
      const published=result.data;
      if(published?.id!==id||published.status!=='active'){
        if(sameSelection())setPublishNotice(uncertain);
        return;
      }
      updateStoredCharts(prev=>prev.map(c=>c.id===id?published:c));
      setCurriculumFull(prev=>prev?.curriculum.id===id?{...prev,curriculum:published}:prev);
      if(sameSelection())setPublishNotice('چارت با موفقیت فعال شد.');
      else setPublishedAway(published);
    } catch {if(sameSelection())setPublishNotice(uncertain);}
    finally {publishPending.current=false;setPublishing(false);}
  };

  const handleClone = async () => {
    const source=selectedChart;
    if(!canManageChart||!source||!cloneYear||!cloneVersion.trim()||!cloneName.trim()||clonePending.current||cloneRecovery)return;
    if(!window.confirm('چارت تازه صرفاً پیش‌نویس مستقل است. دروس و روابط انتخاب‌شده از چارت مبدأ کپی شوند؟'))return;
    const revision=chartSelectionRevision.current;
    const sameSelection=()=>selectedChartRef.current===source.id&&chartSelectionRevision.current===revision;
    const intent:CloneIntent={sourceId:source.id,scope:{...source,entryYearId:cloneYear},version:cloneVersion.trim(),name:cloneName.trim()};
    const recover=(message:string)=>{
      if(!sameSelection())return;
      setCloneRecovery(intent);
      setCloneFeedback(message+' برای جلوگیری از کپی دوباره، پیش‌نویس مقصد را بررسی کن.');
    };
    clonePending.current=true;
    setCloning(true);setCloneFeedback('');setCompletedClone(null);setRecoveredClone(null);
    try {
      const result=await apiRequest<{curriculum:unknown;copiedCourses:number;copiedRules:number}>(
        '/api/curriculum/'+encodeURIComponent(source.id)+'/clone',{
          method:'POST',body:JSON.stringify({
            entryYearId:intent.scope.entryYearId,version:intent.version,name:intent.name,copyRules:cloneRules,
            revision:intent.scope.entryYearId===source.entryYearId,
          }),
        });
      const receipt=result.data;
      const draft=receipt?.curriculum;
      if(!result.success||!receipt||!matchesCloneDestination(draft,intent)||
        !Number.isSafeInteger(receipt.copiedCourses)||receipt.copiedCourses<=0||
        !Number.isSafeInteger(receipt.copiedRules)||receipt.copiedRules<0||
        (!cloneRules&&receipt.copiedRules!==0)){
        recover(result.success?'نتیجهٔ ساخت پیش‌نویس تأیید نشد.':result.error||'ساخت چارت جدید تأیید نشد.');
        return;
      }
      updateStoredCharts(old=>old.some(chart=>chart.id===draft.id)?old:[...old,draft]);
      if(sameSelection()){
        selectChart(draft.id);
        setCloneOpen(false);
        setCloneFeedback('');
      } else {
        setCompletedClone(draft);
      }
    } catch {recover('نتیجهٔ ساخت پیش‌نویس مشخص نیست.');}
    finally {clonePending.current=false;setCloning(false);}
  };
  const recoverClone = async () => {
    if(!canManageChart||!cloneRecovery||cloneRecovery.sourceId!==selectedCurriculumId||clonePending.current)return;
    const expected=cloneRecovery;
    const revision=chartSelectionRevision.current;
    const sameSelection=()=>selectedChartRef.current===expected.sourceId&&chartSelectionRevision.current===revision;
    clonePending.current=true;setCheckingClone(true);setCloneFeedback('');
    try {
      const result=await apiRequest<unknown>('/api/curriculum');
      if(!sameSelection())return;
      if(!result.success||!Array.isArray(result.data)||!result.data.every(isCurriculumRecord)){
        setCloneFeedback('فهرست معتبر دریافت نشد؛ فرم کپی و چارت فعلی حفظ شدند.');return;
      }
      const candidates=result.data.filter(chart=>sameCurriculumScope(chart,expected.scope)&&chart.version===expected.version);
      if(candidates.length===1&&matchesCloneDestination(candidates[0],expected)){
        updateStoredCharts(old=>old.some(chart=>chart.id===candidates[0].id)?old:[...old,candidates[0]]);
        setRecoveredClone(candidates[0]);
      }else if(candidates.length){
        setCloneFeedback('نسخهٔ مقصد پیدا شد اما پیش‌نویس مطابق یکتا نیست؛ کپی انجام نمی‌شود.');
      }else{
        setCloneRecovery(null);
        setCloneFeedback('نسخهٔ مطابق پیدا نشد؛ فرم کپی حفظ شده و می‌توانی دوباره تلاش کنی.');
      }
    } catch {if(sameSelection())setCloneFeedback('فهرست دریافت نشد؛ فرم کپی حفظ شده است.');}
    finally {clonePending.current=false;setCheckingClone(false);}
  };

  const handleAddCourse = async () => {
    const id=selectedCurriculumId;
    if(!id||!editable||assignmentsPending.current.has(id))return;
    setOperationError('');
    const submitted=addCourseForm;
    if(!submitted.courseId){setOperationError('ابتدا درس را انتخاب کن.');return;}
    if(submitted.trackId&&!relevantTracks.some(t=>t.id===submitted.trackId)){
      setOperationError('گرایش انتخاب‌شده متعلق به رشتهٔ همین چارت نیست.');return;
    }
    if(!Number.isInteger(submitted.suggestedSemester)||submitted.suggestedSemester<1||submitted.suggestedSemester>16){
      setOperationError('نیمسال پیشنهادی باید بین ۱ تا ۱۶ باشد.');return;
    }
    const selectedRevision=chartSelectionRevision.current;
    const sameSelection=()=>selectedChartRef.current===id&&chartSelectionRevision.current===selectedRevision;
    assignmentsPending.current.add(id);
    setAssignmentSaves(new Set(assignmentsPending.current));
    try {
      const res=await apiRequest(`/api/curriculum/${encodeURIComponent(id)}/courses`,{
        method:'POST',body:JSON.stringify(submitted),
      });
      if(!res.success){
        if(sameSelection())setOperationError(res.error||'افزودن درس انجام نشد.');
        return;
      }
      if(sameSelection())setAddCourseForm(current=>current===submitted?emptyCourseAssignment:current);
      if(selectedChartRef.current===id)await loadCurriculumDetails(id);
    } catch {
      if(sameSelection())setOperationError('نتیجهٔ ثبت مشخص نیست. پیش از تلاش دوباره، جزئیات چارت را بررسی کن.');
    } finally {
      assignmentsPending.current.delete(id);
      setAssignmentSaves(new Set(assignmentsPending.current));
    }
  };

  const handleRemoveCourse = async (courseId: string, trackId?: string | null) => {
    const id=selectedCurriculumId;
    if(!editable||!id)return;
    if(!confirm('انتساب این درس از چارت حذف شود؟ سوابق نیازسنجی حذف نخواهند شد.'))return;
    const revision=chartSelectionRevision.current;
    const sameSelection=()=>selectedChartRef.current===id&&chartSelectionRevision.current===revision;
    const query=`?trackId=${encodeURIComponent(trackId||'')}`;
    setOperationError('');
    try {
      const result=await apiRequest(`/api/curriculum/${encodeURIComponent(id)}/courses/${encodeURIComponent(courseId)}${query}`,{method:'DELETE'});
      if(!result.success){
        if(sameSelection())setOperationError(result.error||'حذف درس انجام نشد.');
        return;
      }
      if(sameSelection())setActiveCourseId(current=>current===courseId?null:current);
      if(selectedChartRef.current===id)await loadCurriculumDetails(id);
    } catch {
      if(sameSelection())setOperationError('نتیجهٔ حذف مشخص نیست. پیش از تلاش دوباره، جزئیات چارت را بررسی کن.');
    }
  };

  const handleAddRule = async () => {
    const id=selectedCurriculumId;
    if(!id||!activeCourseId||!canWriteRule||!ruleExpression||ruleWritePending.current)return;
    ruleWritePending.current=true;
    setRuleSaving(true);
    setOperationError('');
    try {
      const res = await apiRequest('/api/curriculum/rules', {
        method: 'POST',
        body: JSON.stringify({
          curriculumId: id,
          targetCourseId: activeCourseId,
          ...(addRuleForm.trackId ? { trackId: addRuleForm.trackId } : {}),
          relationshipType: addRuleForm.relationshipType,
          expression: ruleExpression,
        }),
      });
      if(selectedChartRef.current!==id)return;
      if (res.success) {
        setAddRuleForm(prev=>({...prev,sourceCourseId:'',additionalCourseIds:[]}));
        await loadCurriculumDetails(id);
      } else {
        setOperationError(res.error || 'ثبت قانون انجام نشد.');
      }
    } finally {
      ruleWritePending.current=false;
      setRuleSaving(false);
    }
  };

  const handleRemoveRule = async (rule: AcademicRule) => {
    const id=selectedCurriculumId;
    if(!rulesEditable||!selectedChart||!id||rule.curriculumId!==id||rule.targetCourseId!==activeCourseId||ruleWritePending.current)return;
    const message=`در چارت «${selectedChart.name}»، ${ruleKind(rule)} «${ruleSources(rule)}» برای درس «${courseName(rule.targetCourseId)}» حذف شود؟ دامنه: ${scopeLabel(rule.trackId)}.`;
    if(!window.confirm(message))return;
    const revision=chartSelectionRevision.current;
    const sameSelection=()=>selectedChartRef.current===id&&chartSelectionRevision.current===revision;
    const uncertain='نتیجهٔ حذف قانون مشخص نیست. پیش از تلاش دوباره، جزئیات همین چارت را بررسی کن.';
    ruleWritePending.current=true;
    setRuleSaving(true);
    setOperationError('');
    try {
      const result=await apiRequest('/api/curriculum/rules/'+encodeURIComponent(rule.id),{method:'DELETE'});
      if(!result.success){
        if(sameSelection())setOperationError(result.error||uncertain);
        return;
      }
      if(selectedChartRef.current===id)await loadCurriculumDetails(id);
    } catch {if(sameSelection())setOperationError(uncertain);}
    finally {
      ruleWritePending.current=false;
      setRuleSaving(false);
    }
  };

  const renderRuleRow = (r: AcademicRule) => (
    <div key={r.id} className="flex items-center justify-between bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-[10px] bg-slate-100 dark:bg-slate-800 px-1 rounded">{scopeLabel(r.trackId)}</span>
        <span>{ruleSources(r)}</span>
      </div>
      {rulesEditable&&<button type="button" aria-label={ruleRemoveLabel(r)} disabled={ruleSaving} onClick={() => void handleRemoveRule(r)} className="text-red-500"><X className="w-3.5 h-3.5" /></button>}
    </div>
  );

  if (loading && !curricula.length) return <div className="p-8 text-center">در حال بارگذاری...</div>;

  return (
    <div dir="rtl" className="darschin-page space-y-4">
      {canManageChart&&<NewCurriculumForm onCreated={(chart) => {
        updateStoredCharts(prev => [...prev, chart]);
        selectChart(chart.id);
        void fetchData();
      }} />}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-6 shadow-xs border border-slate-200 dark:border-slate-800">
        <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
          <Layers className="w-5 h-5 text-emerald-600" />
          مدیریت ساختار چارت تحصیلی
        </h2>
        
        <div className="mb-6">
          <label htmlFor="chart-filter" className="mb-1 block text-sm font-medium">جستجوی چارت بر اساس رشته، ورودی یا عنوان</label>
          <input id="chart-filter" type="search" value={chartSearch} onChange={e=>setChartSearch(e.target.value)}
            className="darschin-field mb-3 min-h-11" placeholder="مثلاً برق ۱۴۰۳"/>
          <label htmlFor="chart-selection" className="block text-sm font-medium mb-2">چارت‌های فعال و پیش‌نویس:</label>
          <select id="chart-selection"
            className="w-full p-2 border rounded-xl dark:bg-slate-800 dark:border-slate-700 text-sm focus:ring-2 focus:ring-emerald-600"
            value={selectedCurriculumId || ''}
            onChange={(e) => selectChart(e.target.value||null)}
          >
            <option value="">-- یک چارت انتخاب کنید --</option>
            {matchingCharts.map(c => (
              <option key={c.id} value={c.id}>{c.name} ·
                {majors.find(m=>m.id===c.majorId)?.name||'رشته نامشخص'} ·
                ورودی {entryYears.find(y=>y.id===c.entryYearId)?.year||'نامشخص'} ·
                {c.status === 'active' ? 'فعال' : c.status === 'draft' ? 'پیش‌نویس' : 'آرشیو'} ({c.version})</option>
            ))}
            {selectedCurriculumId&&!matchingCharts.some(chart=>chart.id===selectedCurriculumId)&&
              <option value={selectedCurriculumId}>
                {curricula.find(chart=>chart.id===selectedCurriculumId)?.name||'چارت انتخابی'} (انتخاب فعلی)
              </option>}
          </select>
          {chartListPending&&<p role="status" className="mt-2 text-xs">در حال دریافت فهرست چارت‌ها…</p>}
          {chartListError&&<div className="mt-2 rounded-xl border border-rose-300 p-3 text-xs dark:border-rose-800">
            <p role="alert">{chartListError}</p>
            {curricula.length>0&&<p className="mt-1">آخرین فهرست دریافت‌شده بدون تغییر نمایش داده می‌شود.</p>}
            <button type="button" onClick={()=>void reloadChartList()}
              className="mt-2 min-h-11 rounded-lg border px-3 font-bold">دریافت دوبارهٔ فهرست چارت‌ها</button>
          </div>}
          {!chartListPending&&!chartListError&&!matchingCharts.length&&<p className="mt-2 text-xs text-amber-800 dark:text-amber-200">
            نتیجه‌ای برای جستجوی فعلی نبود؛ عبارت را تغییر بده.
          </p>}
        </div>

        {canManageChart&&publishedAway&&<p role="status" className="mb-4 rounded-xl border border-emerald-300 p-3 text-sm text-emerald-900 dark:border-emerald-800 dark:text-emerald-200">
          چارت «{publishedAway.name}» فعال شد. چارت فعلی تغییر نکرد.
        </p>}
        {canManageChart&&completedClone&&<div className="mb-4 rounded-xl border border-emerald-300 p-3 text-sm text-emerald-900 dark:border-emerald-800 dark:text-emerald-200">
          <p role="status">پیش‌نویس «{completedClone.name}» ساخته شد. چارت فعلی تغییر نکرد.</p>
          <button type="button" className="mt-2 min-h-11 rounded-lg border px-3 text-xs font-bold focus-visible:ring-2 focus-visible:ring-emerald-600"
            onClick={()=>{selectChart(completedClone.id);setCompletedClone(null);}}>بازکردن پیش‌نویس کپی‌شده</button>
        </div>}
        {selectedCurriculumId&&!selectedChart&&(currentDetailError?<div className="mb-4 rounded-xl border border-rose-300 p-3 text-sm text-rose-900 dark:border-rose-900 dark:text-rose-200">
          <p role="alert">{currentDetailError.message}</p>
          <button type="button" className="mt-2 min-h-11 rounded-lg border px-3 text-xs font-bold focus-visible:ring-2 focus-visible:ring-rose-600"
            onClick={()=>void loadCurriculumDetails(selectedCurriculumId)}>دریافت دوبارهٔ جزئیات چارت</button>
        </div>:<p role="status" className="mb-4 text-sm">در حال دریافت جزئیات چارت…</p>)}
        {selectedChart&&canManageChart&&<section aria-label="تکثیر چارت یا ایجاد نسخه جدید"
          className="mb-4 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3 dark:border-indigo-900 dark:bg-indigo-950/25">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-indigo-950 dark:text-indigo-200">
                ساخت چارت مستقل یا نسخه جدید همان ورودی
              </h3>
              <p className="mt-1 text-xs leading-6 text-slate-700 dark:text-slate-300">
                رشته و مقطع ثابت می‌مانند؛ درس‌ها و پیش‌نیازهای چارت مبدأ را
                در پیش‌نویس جدید کپی کن. برای چارت فعال می‌توانی نسخهٔ جدید همان ورودی را بسازی؛
                چارت فعلی تغییر نمی‌کند و انتشار نسخهٔ جایگزین نیازمند بررسی جداگانه است.
                پاسخ‌های نیازسنجی و اطلاعات دانشجو کپی نمی‌شوند.
              </p>
            </div>
            <button type="button" aria-expanded={cloneOpen} disabled={cloneBusy||Boolean(cloneRecovery)} onClick={()=>{
              setCloneOpen(v=>!v);setCloneYear('');setCloneName('');setCloneFeedback('');setRecoveredClone(null);
            }} className="min-h-11 rounded-xl bg-indigo-800 px-3 text-xs font-bold text-white">
              {cloneOpen?'بستن':'ساخت پیش‌نویس جدید'}
            </button>
          </div>
          {cloneOpen&&<div className="mt-3 grid gap-3 border-t border-indigo-200 pt-3 sm:grid-cols-2 dark:border-indigo-900">
            <label className="text-xs font-bold">سال ورود مقصد
              <select value={cloneYear} disabled={cloneBusy||Boolean(cloneRecovery)} onChange={e=>setCloneYear(e.target.value)}
                className="darschin-field mt-1 min-h-11 w-full">
                <option value="">ورودی مقصد را انتخاب کن</option>
                {selectedChart.status==='active'&&entryYears.some(year=>year.active&&year.id===selectedChart.entryYearId)&&
                  <option value={selectedChart.entryYearId}>نسخه جدید همین ورودی (چارت فعال بدون تغییر)</option>}
                {entryYears.filter(year=>year.active&&year.id!==selectedChart.entryYearId).map(year=>
                  <option key={year.id} value={year.id}>ورودی {year.year.toLocaleString('fa-IR')}</option>)}
              </select>
            </label>
            {cloneYear===selectedChart.entryYearId&&<p className="text-xs leading-6 text-indigo-900 dark:text-indigo-200 sm:col-span-2">
              نسخه جدید باید شماره متفاوت داشته باشد؛ با ساخت پیش‌نویس، چارت فعال و سوابق آن تغییر نمی‌کنند.
            </p>}
            <label className="text-xs font-bold">نسخه چارت جدید
              <input className="darschin-field mt-1 min-h-11" maxLength={48} value={cloneVersion}
                disabled={cloneBusy||Boolean(cloneRecovery)} onChange={e=>setCloneVersion(e.target.value)}/>
            </label>
            <label className="text-xs font-bold sm:col-span-2">عنوان مستقل چارت مقصد
              <input className="darschin-field mt-1 min-h-11" maxLength={150} value={cloneName}
                disabled={cloneBusy||Boolean(cloneRecovery)} onChange={e=>setCloneName(e.target.value)}
                placeholder="مثلاً چارت کارشناسی برق ورودی ۱۴۰۴"/>
            </label>
            <label className="flex min-h-11 items-center gap-2 text-xs font-bold sm:col-span-2">
              <input type="checkbox" checked={cloneRules} disabled={cloneBusy||Boolean(cloneRecovery)}
                onChange={e=>setCloneRules(e.target.checked)}/>
              پیش‌نیازها و هم‌نیازهای موجود را هم کپی کن (نیازمند بازبینی مدیر)
            </label>
            <button type="button" disabled={cloneBusy||Boolean(cloneRecovery)||!cloneYear||!cloneName.trim()||!cloneVersion.trim()||(cloneYear===selectedChart.entryYearId&&cloneVersion.trim()===selectedChart.version)}
              onClick={()=>void handleClone()} className="min-h-11 rounded-xl bg-indigo-800 px-4 text-xs font-black text-white disabled:opacity-50 sm:col-span-2">
              {cloning?'در حال ایجاد پیش‌نویس…':'کپی چارت و بازکردن پیش‌نویس جدید'}
            </button>
          </div>}
          {cloneRecovery&&!recoveredClone&&<button type="button" disabled={cloneBusy}
            onClick={()=>void recoverClone()} className="mt-2 min-h-11 rounded-lg border px-3 text-xs font-bold disabled:opacity-50">
            {checkingClone?'در حال بررسی فهرست…':'بررسی پیش‌نویس مقصد'}
          </button>}
          {recoveredClone&&<div className="mt-2 text-sm">
            <p role="status">پیش‌نویس مطابق در مقصد پیدا شد. دروس و روابط آن را بررسی کن؛ چارت فعلی باز می‌ماند.</p>
            <button type="button" onClick={()=>selectChart(recoveredClone.id)}
              className="mt-2 min-h-11 rounded-lg border px-3 text-xs font-bold">بازکردن پیش‌نویس مطابق</button>
          </div>}
          {cloneFeedback&&<p role="alert" className="mt-2 text-xs font-bold text-rose-700 dark:text-rose-300">{cloneFeedback}</p>}
        </section>}
        {operationError&&<p role="alert" className="mb-4 rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">{operationError}</p>}
        {selectedChart && curriculumFull && (
          <>
          <section aria-label="وضعیت انتشار چارت" className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900 dark:bg-emerald-950/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-black text-emerald-950 dark:text-emerald-200">
                  {curriculumFull.curriculum?.name} · {curriculumFull.curriculum?.status==='active'?'فعال':
                    curriculumFull.curriculum?.status==='draft'?'پیش‌نویس':'آرشیو'}
                </p>
                <p className="mt-1 text-xs leading-6 text-emerald-900 dark:text-emerald-200">
                  {(curriculumFull.courses?.length||0).toLocaleString('fa-IR')} درس ·
                  {((curriculumFull.prerequisites?.length||0)+(curriculumFull.corequisites?.length||0)).toLocaleString('fa-IR')} رابطهٔ آموزشی
                </p>
              </div>
              {editable&&!activeVersions.length&&<button type="button"
                disabled={publishing||!curriculumFull.courses?.length} onClick={()=>void handlePublishChart()}
                className="min-h-11 rounded-xl bg-emerald-800 px-4 text-xs font-black text-white disabled:opacity-50">
                {publishing?'در حال فعال‌سازی…':'فعال‌کردن چارت پس از بررسی'}
              </button>}
            </div>
            {editable&&!curriculumFull.courses?.length&&
              <p className="mt-2 text-xs text-amber-900 dark:text-amber-200">پیش از فعال‌سازی، درس‌ها را به چارت اضافه کن.</p>}
            {publishNotice&&<p role="status" className="mt-2 text-xs font-bold text-emerald-900 dark:text-emerald-200">{publishNotice}</p>}
          </section>
          {selectedChart&&canManageChart&&<CurriculumVersionControls key={selectedChart.id+':'+selectedChart.version+':'+selectedChart.status}
            chart={selectedChart} charts={curricula} hasCourses={!!curriculumFull.courses?.length} demo={isDemo}
            onReplaced={(next,previousId)=>{
              updateStoredCharts(old=>old.map(row=>row.id===next.id?next:row.id===previousId?{...row,status:'archived'}:row));
              setCurriculumFull((old:any)=>old?.curriculum?.id===next.id?{...old,curriculum:next}:old);
            }}/>}
          <CurriculumVersionDiff key={selectedChart.id+':'+selectedChart.version+':'+selectedChart.status} chart={selectedChart} charts={curricula} courses={courses} tracks={relevantTracks}/>
          <CurriculumReviewPanel key={selectedChart.id} chart={selectedChart} assignments={assignments} courses={courses} rules={[...curriculumFull.prerequisites,...curriculumFull.corequisites]} tracks={relevantTracks}/>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-4">
              {!editable&&<p role="status" className="rounded-xl border border-slate-200 p-3 text-xs leading-6 dark:border-slate-700">{canManageChart
                ? 'این نسخه فقط خواندنی است. برای تغییر دروس یا مقررات، پیش‌نویس مستقل بساز.'
                : 'این چارت فقط برای مشاهده است. برای ساخت یا تغییر چارت دسترسی جداگانه لازم است.'}</p>}
              {editable&&<div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                <h3 className="font-bold text-sm mb-4">افزودن درس به چارت</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <select 
                    className="p-2 border rounded-lg text-xs dark:bg-slate-900 dark:border-slate-700"
                    value={addCourseForm.courseId}
                    onChange={(e) => setAddCourseForm({...addCourseForm, courseId: e.target.value})}
                  >
                    <option value="">-- انتخاب درس --</option>
                    {courses.filter(c=>c.active).map(c => <option key={c.id} value={c.id}>{c.code} - {c.name}</option>)}
                  </select>
                  <select 
                    className="p-2 border rounded-lg text-xs dark:bg-slate-900 dark:border-slate-700"
                    value={addCourseForm.classification}
                    onChange={(e) => setAddCourseForm({...addCourseForm, classification: e.target.value as CourseClassification})}
                  >
                    <option value="MAJOR_REQUIRED">رشته‌ای اجباری</option>
                    <option value="MAJOR_ELECTIVE">رشته‌ای اختیاری</option>
                    <option value="TRACK_REQUIRED">گرایشی اجباری</option>
                    <option value="TRACK_ELECTIVE">گرایشی اختیاری</option>
                  </select>
                  <select 
                    className="p-2 border rounded-lg text-xs dark:bg-slate-900 dark:border-slate-700"
                    value={addCourseForm.trackId}
                    onChange={(e) => setAddCourseForm({...addCourseForm, trackId: e.target.value})}
                  >
                    <option value="">مشترک بین گرایش‌ها</option>
                    {relevantTracks.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                  <label className="flex flex-col gap-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                    نیمسال پیشنهادی
                    <input type="number" aria-label="نیمسال پیشنهادی درس" min={1} max={16} step={1}
                      value={addCourseForm.suggestedSemester}
                      onChange={e=>setAddCourseForm(prev=>({...prev,suggestedSemester:Number(e.target.value)}))}
                      className="min-h-10 rounded-lg border border-slate-300 bg-white px-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"/>
                  </label>
                  <button type="button" disabled={savingAssignment||!addCourseForm.courseId}
                    onClick={()=>void handleAddCourse()}
                    className="bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold p-2 flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> {savingAssignment?'در حال افزودن…':'افزودن'}
                  </button>
                </div>
              </div>}

              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-sm text-right">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800">
                      <th className="p-2 rounded-r-lg">کد</th>
                      <th className="p-2">نام درس</th>
                      <th className="p-2">دسته‌بندی (نقش)</th>
                      <th className="p-2">گرایش</th>
                      <th className="p-2 rounded-l-lg">عملیات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {curriculumFull.courses.map((cc: any) => (
                      <tr 
                        key={cc.id} 
                        className={`border-b dark:border-slate-700/50 cursor-pointer transition-colors ${activeCourseId === cc.courseId && addRuleForm.trackId === (cc.trackId||'') ? 'bg-emerald-50 dark:bg-emerald-950/30' : 'hover:bg-slate-50 dark:hover:bg-slate-800/30'}`}
                        onClick={()=>chooseRuleTarget(cc)}
                      >
                        <td className="p-2 font-mono text-xs">{cc.course?.code}</td>
                        <td className="p-2 font-bold">
                          <button type="button" disabled={ruleSaving}
                            aria-label={ruleActionLabel+'، '+(cc.course?.name||'درس نامشخص')+'، '+scopeLabel(cc.trackId)}
                            className="min-h-11 rounded px-1 text-right focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-600 disabled:opacity-50"
                            onClick={event=>{event.stopPropagation();chooseRuleTarget(cc);}}>
                            {cc.course?.name||'درس نامشخص'}
                          </button>
                        </td>
                        <td className="p-2 text-xs">
                          {cc.classification === 'MAJOR_REQUIRED' && 'رشته‌ای اجباری'}
                          {cc.classification === 'MAJOR_ELECTIVE' && 'رشته‌ای اختیاری'}
                          {cc.classification === 'TRACK_REQUIRED' && 'گرایشی اجباری'}
                          {cc.classification === 'TRACK_ELECTIVE' && 'گرایشی اختیاری'}
                        </td>
                        <td className="p-2 text-xs">
                          {cc.trackId ? relevantTracks.find(t=>t.id===cc.trackId)?.name||'گرایش نامعتبر' : 'مشترک'}
                          <span className="mt-0.5 block text-[11px] text-slate-500">نیمسال {Number(cc.suggestedSemester).toLocaleString('fa-IR')}</span>
                        </td>
                        <td className="p-2 flex items-center gap-2">
                           {editable&&<button aria-label="حذف انتساب درس" onClick={(e) => { e.stopPropagation(); void handleRemoveCourse(cc.courseId,cc.trackId); }} className="text-red-500 hover:text-red-700 p-1"><Trash2 className="w-4 h-4" /></button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="grid gap-2 md:hidden" aria-label="دروس چارت در موبایل">
                {curriculumFull.courses.map((cc:any)=><article key={cc.id}
                  className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                  <strong className="text-sm text-slate-950 dark:text-white">{cc.course?.name||'درس نامشخص'}</strong>
                  <p className="mt-1 text-xs leading-6 text-slate-600 dark:text-slate-300">
                    کد {cc.course?.code||'نامشخص'} · نیمسال {Number(cc.suggestedSemester).toLocaleString('fa-IR')} ·
                    {cc.trackId ? relevantTracks.find(t=>t.id===cc.trackId)?.name||'گرایش نامعتبر' : 'مشترک'}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" disabled={ruleSaving} onClick={()=>chooseRuleTarget(cc)} className="min-h-11 rounded-lg bg-teal-700 px-3 text-xs font-bold text-white">
                      {ruleActionLabel}
                    </button>
                    {editable&&<button type="button" aria-label={'حذف درس '+(cc.course?.name||'نامشخص')+' از چارت'}
                      onClick={()=>void handleRemoveCourse(cc.courseId,cc.trackId)}
                      className="min-h-11 rounded-lg border border-rose-300 px-3 text-xs font-bold text-rose-700 dark:border-rose-800 dark:text-rose-300">
                      حذف انتساب
                    </button>}
                  </div>
                </article>)}
              </div>
            </div>

            {/* Rule Builder Sidebar */}
            <div className="lg:col-span-1 bg-slate-50 dark:bg-slate-800/30 border border-slate-200 dark:border-slate-700 rounded-2xl p-4">
              {!activeCourseId ? (
                <div className="text-center text-slate-500 text-sm py-8">
                  یک درس را از جدول انتخاب کنید تا قوانین آن را ببینید.
                </div>
              ) : (
                <div role="region" aria-label="قوانین درس" className="space-y-4">
                  <h3 className="font-bold text-md text-slate-800 dark:text-white border-b pb-2 dark:border-slate-700">
                    قوانین درس: {courses.find(c => c.id === activeCourseId)?.name}
                  </h3>
                  {editable&&!canManageRules&&<p className="text-xs leading-6 text-slate-600 dark:text-slate-300">
                    برای ویرایش پیش‌نیازها و هم‌نیازها دسترسی جداگانه لازم است.
                  </p>}

                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-slate-500">پیش‌نیازها</h4>
                    {curriculumFull.prerequisites.filter((r: AcademicRule) => r.targetCourseId === activeCourseId).map(renderRuleRow)}
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-slate-500 mt-4">هم‌نیازها</h4>
                    {curriculumFull.corequisites.filter((r: AcademicRule) => r.targetCourseId === activeCourseId).map(renderRuleRow)}
                  </div>

                  {rulesEditable&&<div className="mt-6 border-t pt-4 dark:border-slate-700 space-y-3">
                    <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">افزودن قانون جدید</h4>
                    <label className="block space-y-1 text-xs">
                      <span>دامنهٔ قانون</span>
                      <select disabled={ruleSaving||!scopeOptions.length}
                        className="block min-h-11 w-full rounded-lg border p-2 dark:bg-slate-900 dark:border-slate-700"
                        value={ruleScopeValid?addRuleForm.trackId:'unavailable'}
                        onChange={e=>setAddRuleForm({...addRuleForm,trackId:e.target.value,sourceCourseId:'',additionalCourseIds:[]})}>
                        {!ruleScopeValid&&<option value="unavailable" disabled>دامنهٔ مجاز را انتخاب کنید</option>}
                        {scopeOptions.map(scope=><option key={scope.id} value={scope.id}>{scope.name}</option>)}
                      </select>
                    </label>
                    <label className="block space-y-1 text-xs">
                    <span>درس مرتبط</span>
                    <select disabled={ruleSaving||!ruleScopeValid}
                      className="block min-h-11 w-full p-2 border rounded-lg text-xs dark:bg-slate-900 dark:border-slate-700"
                      value={addRuleForm.sourceCourseId}
                      onChange={(e) => setAddRuleForm({...addRuleForm, sourceCourseId: e.target.value,additionalCourseIds:addRuleForm.additionalCourseIds.filter(id=>id!==e.target.value)})}
                    >
                      <option value="">درس دیگری از همین چارت را انتخاب کن</option>
                      {relevantRuleCourses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                    </label>
                    {addRuleForm.sourceCourseId&&<details className="rounded-lg border p-2 text-xs">
                      <summary className="min-h-11 cursor-pointer font-bold">افزودن شرط ترکیبی (و / یا)</summary>
                      <label className="block">منطق شرط<select className="darschin-field min-h-11" disabled={ruleSaving} value={addRuleForm.operator} onChange={e=>setAddRuleForm({...addRuleForm,operator:e.target.value as RuleForm['operator']})}><option value="AND">و — همه درس‌ها</option><option value="OR">یا — دست‌کم یک درس</option></select></label>
                      <div className="max-h-48 overflow-auto">{relevantRuleCourses.filter(c=>c.id!==addRuleForm.sourceCourseId).map(c=><label key={c.id} className="flex items-center gap-2 min-h-11"><input type="checkbox" checked={addRuleForm.additionalCourseIds.includes(c.id)} disabled={ruleSaving||(!addRuleForm.additionalCourseIds.includes(c.id)&&addRuleForm.additionalCourseIds.length>=11)} onChange={e=>setAddRuleForm({...addRuleForm,additionalCourseIds:e.target.checked?[...addRuleForm.additionalCourseIds,c.id]:addRuleForm.additionalCourseIds.filter(id=>id!==c.id)})}/>{c.name}</label>)}</div>
                      <p className="leading-6">این فرم یک گروه ساده می‌سازد؛ قوانین چندلایهٔ موجود فقط با ساختار واقعی نمایش داده می‌شوند.</p>
                    </details>}
                    {ruleExpression&&<p className="text-xs leading-7" data-rule-expression-preview>پیش‌نمایش: {curriculumRuleText(ruleExpression,courseName)}</p>}
                    {rulePreviewErrors.length>0&&<p role="status" className="text-xs leading-6 text-amber-900 dark:text-amber-200">{rulePreviewErrors.join(' ')}</p>}
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex-1 space-y-1 text-xs"><span>نوع رابطه</span>
                      <select disabled={ruleSaving}
                        className="block min-h-11 w-full p-2 border rounded-lg text-xs dark:bg-slate-900 dark:border-slate-700"
                        value={addRuleForm.relationshipType}
                        onChange={e=>setAddRuleForm({...addRuleForm,relationshipType:e.target.value as RuleForm['relationshipType']})}
                      >
                        <option value="PREREQUISITE">پیش‌نیاز</option>
                        <option value="COREQUISITE">هم‌نیاز</option>
                      </select>
                      </label>
                      <span className="text-[11px] text-slate-500 dark:text-slate-300">فقط دروس مشترک یا گرایش انتخابی</span>
                    </div>
                    <button type="button"
                      onClick={()=>void handleAddRule()}
                      disabled={!canWriteRule}
                      className="w-full bg-slate-800 hover:bg-slate-900 dark:bg-slate-200 dark:hover:bg-white dark:text-slate-900 text-white rounded-lg text-xs font-bold p-2 flex items-center justify-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> ثبت قانون
                    </button>
                  </div>}
                </div>
              )}
            </div>
          </div>
          </>
        )}
      </div>
    </div>
  );
};
