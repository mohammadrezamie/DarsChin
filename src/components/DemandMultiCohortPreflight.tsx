import React,{useEffect,useRef,useState} from 'react';
import {apiRequest} from '../utils/api';
import {catalogSearchKey} from '../utils/catalog-search';
import {createDemandGroupLookup,matchingDemandGroup,matchesDemandGroupRead,type DemandGroupSummary} from '../utils/demand-group-lookup';
import type {DemandAudienceScope,previewDemandAudience} from '../domain/demand-cohort-charts';
import {observedGroupCreation,observedPlanRevision,readConflictingPlanRevision,groupMatchesCreatedPlan,firstPlanReceiptId,observedInitialPlanSave,scopedPlanList,type GroupCreationTarget,type InitialPlanSave} from '../domain/demand-group-creation';
import {MAX_MULTI_COHORTS,type MultiCohortChoice,type MultiCohortPreflight,type MultiCohortDraft} from '../domain/demand-multi-cohort';

type GroupTransition={previous:DemandGroupSummary;next:'OPEN'|'CLOSED'|'ARCHIVED'};
type GroupRead={groupId:string}&(
 |{plan:Pick<MultiCohortDraft,'title'|'cohorts'>;transition?:never}
 |{transition:GroupTransition;plan?:never}
);
type PlanReplacement={kind:'new'}|{kind:'restore';id:string;revision:number};

export function DemandMultiCohortPreflight({scope,termId,cohorts,tracks=[],onCreated}:{scope:DemandAudienceScope;termId:string;cohorts:ReturnType<typeof previewDemandAudience>['cohorts'];tracks?:{id:string;name:string}[];onCreated?:()=>void}){
 const ready=cohorts.filter(c=>c.status==='ready'&&c.chartId);
 const [selected,setSelected]=useState<MultiCohortChoice[]>([]);
 const [courseQueries,setCourseQueries]=useState(()=>new Map<string,string>());
 const [result,setResult]=useState<{key:string;data?:MultiCohortPreflight;error?:string}>();
 const [busy,setBusy]=useState(false);
 const [title,setTitle]=useState('');
 const [editing,setEditing]=useState<{id:string;revision:number;createdSurveyGroupId?:string}|undefined>();
 const [savedFingerprint,setSavedFingerprint]=useState('');
 const [groupInfo,setGroupInfo]=useState<DemandGroupSummary>();
 const [failedGroupRead,setFailedGroupRead]=useState<GroupRead>();
 const [unconfirmedCreation,setUnconfirmedCreation]=useState<GroupCreationTarget>();
 const [unconfirmedRevision,setUnconfirmedRevision]=useState<GroupCreationTarget>();
 const [revisionConflict,setRevisionConflict]=useState<MultiCohortDraft>();
 const [unconfirmedFirstSave,setUnconfirmedFirstSave]=useState<InitialPlanSave>();
 const verificationBlocked=!!unconfirmedCreation||!!unconfirmedRevision||!!revisionConflict||!!unconfirmedFirstSave;
 const [draftList,setDraftList]=useState<{key:string;data?:MultiCohortDraft[];error?:string}>();
 const [saveMessage,setSaveMessage]=useState('');
 const [listRevision,setListRevision]=useState(0);
 const listKey=JSON.stringify([scope.universityId,scope.campusId,scope.degreeLevelId,scope.majorId,termId,listRevision]);
 const currentList=draftList?.key===listKey?draftList:undefined;
 const drafts=currentList?.data??[];
 const listError=currentList?.error;
 const request=useRef<AbortController|null>(null);
 const discardDialog=useRef<HTMLDialogElement>(null);
 const discardTitleId=React.useId();
 const discardDescriptionId=React.useId();
 const replacement=useRef<{action:PlanReplacement;opener:HTMLButtonElement}|null>(null);
 const heading=useRef<HTMLHeadingElement>(null);
 const [groupLookup]=useState(createDemandGroupLookup);
 useEffect(()=>()=>groupLookup.cancel(),[groupLookup]);
 const currentGroup=matchingDemandGroup(editing?.createdSurveyGroupId,groupInfo);
 const key=JSON.stringify([scope.universityId,scope.campusId,scope.degreeLevelId,scope.majorId,termId,selected]);
 useEffect(()=>{request.current?.abort();setBusy(false);return()=>request.current?.abort();},[key]);
 const visible=result?.key===key?result:undefined;
 const fingerprint=JSON.stringify([title.trim(),selected]);
 const planSaved=!!editing&&savedFingerprint===fingerprint;
 const locked=!!editing?.createdSurveyGroupId;
 const hasUnsavedChanges=!locked&&(editing?!planSaved:!!title||selected.length>0);
 const planScope={universityId:scope.universityId,campusId:scope.campusId,degreeLevelId:scope.degreeLevelId,majorId:scope.majorId,targetTermId:termId};
 const getDraftList=(signal:AbortSignal)=>{
  const params=new URLSearchParams(planScope);
  return apiRequest<MultiCohortDraft[]>('/api/demand/multi-cohort-drafts?'+params,{signal});
 };
 useEffect(()=>{
  if(!termId)return;
  const controller=new AbortController();
  void (async()=>{try{const r=await getDraftList(controller.signal);
    if(!controller.signal.aborted)setDraftList(r.success&&scopedPlanList(r.data,planScope)
      ?{key:listKey,data:r.data}:{key:listKey,error:r.error||'طرح‌های ذخیره‌شده دریافت نشدند.'});
  }catch{if(!controller.signal.aborted)setDraftList({key:listKey,error:'طرح‌های ذخیره‌شده دریافت نشدند.'});}})();
  return()=>controller.abort();
 },[listKey]);
 const beginPlanVerification=(message:string)=>{
  request.current?.abort();const controller=new AbortController();request.current=controller;
  setBusy(true);setSaveMessage(message);return controller;
 };
 const verifyPlanRevision=async(target:GroupCreationTarget,controller:AbortController)=>{
  const unavailable=()=>{
   if(!controller.signal.aborted){
    setUnconfirmedRevision(target);setSaveMessage('ذخیرهٔ تغییرات طرح تأیید نشد؛ وضعیت طرح را دوباره بررسی کنید.');
   }
  };
  try{
   const fresh=await getDraftList(controller.signal);
   if(controller.signal.aborted)return;
   const rows=fresh.success===true?fresh.data:undefined;
   const observed=observedPlanRevision(rows,target);
   if(observed==='unverified'){
    const newer=readConflictingPlanRevision(rows,target);
    if(!newer){unavailable();return;}
    setDraftList({key:listKey,data:rows});
    setUnconfirmedRevision(undefined);
    setRevisionConflict(newer);
    setSaveMessage('');
    return;
   }
   setUnconfirmedRevision(undefined);
   if(observed==='unchanged'){
    setSaveMessage('فهرست تازه نشان می‌دهد این تغییرات هنوز ذخیره نشده‌اند.');
    return;
   }
   setEditing({id:target.id,revision:target.revision+1});
   setSavedFingerprint(JSON.stringify([target.title,target.cohorts]));setListRevision(n=>n+1);
   setSaveMessage('طرح ذخیره شد؛ هنوز منتشر نشده است.');
  }catch{unavailable();}
  finally{if(!controller.signal.aborted)setBusy(false);}
 };
 const retryPlanRevision=()=>{
  if(busy||!unconfirmedRevision||editing?.id!==unconfirmedRevision.id)return;
  void verifyPlanRevision(unconfirmedRevision,beginPlanVerification('در حال بررسی ذخیرهٔ تغییرات طرح…'));
 };
 const verifyFirstSave=async(target:InitialPlanSave,controller:AbortController)=>{
  const unavailable=()=>{
   if(!controller.signal.aborted){
    setUnconfirmedFirstSave(target);setSaveMessage('ثبت طرح جدید تأیید نشد؛ فهرست را دوباره بررسی کنید.');
   }
  };
  try{
   const fresh=await getDraftList(controller.signal);
   if(controller.signal.aborted)return;
   if(fresh.success!==true||!scopedPlanList(fresh.data,target.fields)){unavailable();return;}
   const observed=observedInitialPlanSave(fresh.data,target);
   setDraftList({key:listKey,data:fresh.data});
   if(observed==='verified'&&target.receiptId){
    setEditing({id:target.receiptId,revision:1});setSavedFingerprint(JSON.stringify([target.fields.title,target.fields.cohorts]));
    setUnconfirmedFirstSave(undefined);setSaveMessage('طرح ذخیره شد؛ هنوز منتشر نشده است.');
   }else if(observed==='review'){
    setUnconfirmedFirstSave(target);
    setSaveMessage('طرح تازه‌ای در فهرست هست. آن را خودتان باز و بررسی کنید؛ ذخیره دوباره انجام نشد.');
   }else if(observed==='not-created'){
    setUnconfirmedFirstSave(undefined);setSaveMessage('فهرست تازه ثبت طرح جدید را تأیید نکرد.');
   }else unavailable();
  }catch{unavailable();}
  finally{if(!controller.signal.aborted)setBusy(false);}
 };
 const retryFirstSave=()=>{
  if(busy||editing||!unconfirmedFirstSave)return;
  void verifyFirstSave(unconfirmedFirstSave,beginPlanVerification('در حال بررسی ثبت طرح جدید…'));
 };
 const save=async()=>{
  if(!visible?.data?.ok||title.trim().length<5||busy||locked||verificationBlocked||(!editing&&!currentList?.data))return;
  const fields={...planScope,cohorts:selected,title:title.trim()};
  const controller=beginPlanVerification('');
  if(editing){
   const target:GroupCreationTarget={...fields,id:editing.id,revision:editing.revision};
   await apiRequest('/api/demand/multi-cohort-drafts/'+encodeURIComponent(target.id),{
    method:'PUT',body:JSON.stringify({...fields,expectedRevision:target.revision}),signal:controller.signal,
   }).catch(()=>null);
   if(!controller.signal.aborted)await verifyPlanRevision(target,controller);
   return;
  }
  const target:InitialPlanSave={fields,knownIds:new Set(drafts.map(draft=>draft.id))};
  const receipt=await apiRequest<MultiCohortDraft>('/api/demand/multi-cohort-drafts',{
   method:'POST',body:JSON.stringify(fields),signal:controller.signal,
  }).catch(()=>null);
  if(!controller.signal.aborted)await verifyFirstSave({...target,receiptId:firstPlanReceiptId(receipt?.success===true?receipt.data:undefined,target)},controller);
 };
 const readGroup=async(target:GroupRead)=>{
  const {groupId,transition}=target;
  setFailedGroupRead(undefined);
  setGroupInfo(undefined);
  setSaveMessage('در حال دریافت وضعیت گروه فرم‌ها…');
  const response=await groupLookup.read(groupId,async signal=>{
   const r=await apiRequest<DemandGroupSummary>('/api/demand/multi-cohort-groups/'+encodeURIComponent(groupId),{signal});
   const group=r.success===true?r.data:undefined;
   const verified=transition
    ?matchesDemandGroupRead(transition.previous,group)
    :groupMatchesCreatedPlan(group,groupId,target.plan);
   return verified?group:undefined;
  });
  if(!response)return;
  if(!response.group){
   setFailedGroupRead(target);
   setSaveMessage(transition?'تغییر وضعیت گروه تأیید نشد؛ وضعیت را دوباره بررسی کنید.':'طرح بازیابی شد؛ وضعیت گروه فرم‌ها دریافت نشد.');
   return;
  }
  setGroupInfo(response.group);
  if(!transition){setSaveMessage('گروه فرم‌های این طرح قبلاً ساخته شده است.');return;}
  if(response.group.status!==transition.next){
   setSaveMessage('فهرست تازه نشان می‌دهد وضعیت گروه به حالت درخواستی تغییر نکرده است.');
   return;
  }
  setSaveMessage(transition.next==='OPEN'?'همهٔ ورودی‌ها با هم برای دانشجویان باز شدند.':transition.next==='CLOSED'?'پاسخ‌دهی همهٔ ورودی‌ها بسته شد.':'همهٔ فرم‌ها آرشیو شدند.');
  onCreated?.();
 };
 const restore=async(draft:MultiCohortDraft)=>{
  const valid=!!draft.createdSurveyGroupId||draft.cohorts.every(c=>ready.some(row=>row.entryYearId===c.entryYearId&&row.chartId===c.curriculumId&&c.courseIds.every(id=>row.courses.some(course=>course.id===id))));
  if(!valid){setSaveMessage('چارت یا درس‌های این طرح تغییر کرده‌اند؛ طرح قبلی حفظ شده است.');return;}
  request.current?.abort();groupLookup.cancel();setGroupInfo(undefined);setFailedGroupRead(undefined);setUnconfirmedCreation(undefined);setUnconfirmedRevision(undefined);setUnconfirmedFirstSave(undefined);setRevisionConflict(undefined);
  const groupId=draft.createdSurveyGroupId;
  setEditing({id:draft.id,revision:draft.revision??1,createdSurveyGroupId:groupId});setTitle(draft.title);setCourseQueries(new Map());const restored=draft.cohorts.map(c=>({...c,trackIds:c.trackIds??[]}));setSelected(restored);setSavedFingerprint(JSON.stringify([draft.title.trim(),restored]));setResult(undefined);
  if(groupId)await readGroup({groupId,plan:{title:draft.title,cohorts:restored}});
  else setSaveMessage('طرح بازیابی شد؛ برای استفاده دوباره اعتبارسنجی کنید.');
 };
 const replacePlan=(action:PlanReplacement)=>{
  if(busy)return;
  if(action.kind==='restore'){
   const conflict=revisionConflict?.id===action.id?revisionConflict:undefined;
   if(conflict&&action.revision<conflict.revision)return;
   const draft=conflict?.revision===action.revision?conflict:drafts.find(item=>item.id===action.id&&(item.revision??1)===action.revision);
   if(draft)void restore(draft);
   return;
  }
  request.current?.abort();groupLookup.cancel();setEditing(undefined);setGroupInfo(undefined);setFailedGroupRead(undefined);
  setUnconfirmedCreation(undefined);setUnconfirmedRevision(undefined);setUnconfirmedFirstSave(undefined);setRevisionConflict(undefined);
  setSavedFingerprint('');setTitle('');setSelected([]);setCourseQueries(new Map());setResult(undefined);setSaveMessage('');
  heading.current?.focus();
 };
 const requestReplacement=(action:PlanReplacement,opener:HTMLButtonElement)=>{
  if(busy)return;
  if(!hasUnsavedChanges){replacePlan(action);return;}
  const dialog=discardDialog.current;
  if(!dialog||dialog.open)return;
  replacement.current={action,opener};
  dialog.showModal();
  dialog.querySelector<HTMLButtonElement>('[data-plan-keep]')?.focus();
 };
 const closeReplacement=(discard:boolean)=>{
  const pending=replacement.current;
  replacement.current=null;
  discardDialog.current?.close();
  if(pending?.opener.isConnected)pending.opener.focus();
  if(discard&&pending)replacePlan(pending.action);
 };
 const searchCourses=(entryYearId:string,value:string)=>setCourseQueries(previous=>{
  const next=new Map(previous);
  if(value)next.set(entryYearId,value);else next.delete(entryYearId);
  return next;
 });
 const update=(id:string,fn:(c:MultiCohortChoice)=>MultiCohortChoice)=>setSelected(old=>old.map(c=>c.entryYearId===id?fn(c):c));
 const verifyGroupCreation=async(target:GroupCreationTarget,controller:AbortController)=>{
  const unavailable=()=>{
   if(!controller.signal.aborted){
    setUnconfirmedCreation(target);setSaveMessage('ساخت گروه فرم‌ها تأیید نشد؛ وضعیت طرح را دوباره بررسی کنید.');
   }
  };
  try{
   const list=await getDraftList(controller.signal);
   if(controller.signal.aborted)return;
   const observed=observedGroupCreation(list.success===true?list.data:undefined,target);
   if(observed.state==='not-created'){
    setUnconfirmedCreation(undefined);
    setSaveMessage('فهرست تازه نشان می‌دهد برای این نسخه از طرح هنوز گروهی ساخته نشده است.');
    return;
   }
   if(observed.state!=='linked'){unavailable();return;}
   const response=await apiRequest<DemandGroupSummary>('/api/demand/multi-cohort-groups/'+encodeURIComponent(observed.groupId),{signal:controller.signal});
   if(controller.signal.aborted)return;
   const group=response.success===true?response.data:undefined;
   if(!groupMatchesCreatedPlan(group,observed.groupId,target)){unavailable();return;}
   setEditing({id:target.id,revision:observed.revision,createdSurveyGroupId:observed.groupId});
   setGroupInfo(group);setUnconfirmedCreation(undefined);setListRevision(n=>n+1);
   setSaveMessage(group.status==='DRAFT'?'پیش‌نویس همهٔ ورودی‌ها ساخته شد؛ هنوز برای دانشجویان باز نشده است.':'گروه این طرح و وضعیت فعلی فرم‌ها تأیید شد.');
   onCreated?.();
  }catch{unavailable();}
  finally{if(!controller.signal.aborted)setBusy(false);}
 };

 const createGroup=async()=>{
  if(!editing||editing.createdSurveyGroupId||!visible?.data?.ok||!planSaved||busy||verificationBlocked)return;
  const target:GroupCreationTarget={...scope,id:editing.id,revision:editing.revision,title:title.trim(),targetTermId:termId,cohorts:selected};
  const controller=beginPlanVerification('در حال بررسی ثبت گروه فرم‌ها…');
  // Only the fresh scoped plan and linked group can confirm materialization.
  // Recovery repeats those reads, never the creation write.
  await apiRequest('/api/demand/multi-cohort-drafts/'+encodeURIComponent(target.id)+'/create-group',{
   method:'POST',body:JSON.stringify({expectedRevision:target.revision}),signal:controller.signal,
  }).catch(()=>null);
  if(!controller.signal.aborted)await verifyGroupCreation(target,controller);
 };
 const retryGroupCreation=()=>{
  if(busy||!unconfirmedCreation||editing?.id!==unconfirmedCreation.id)return;
  void verifyGroupCreation(unconfirmedCreation,beginPlanVerification('در حال بررسی ثبت گروه فرم‌ها…'));
 };
 const changeGroupStatus=async(status:GroupTransition['next'])=>{
  if(!currentGroup||busy)return;
  const groupId=currentGroup.id;
  request.current?.abort();const controller=new AbortController();request.current=controller;setBusy(true);setSaveMessage('');setGroupInfo(undefined);
  // A write can persist even when its response is lost. After this one PUT,
  // confirm by reading the same group; retrying only ever repeats the GET.
  await apiRequest<DemandGroupSummary>('/api/demand/multi-cohort-groups/'+encodeURIComponent(groupId)+'/status',{
   method:'PUT',body:JSON.stringify({status}),signal:controller.signal,
  }).catch(()=>null);
  if(controller.signal.aborted)return;
  try{await readGroup({groupId,transition:{previous:currentGroup,next:status}});}
  finally{if(!controller.signal.aborted)setBusy(false);}
 };
 const run=async()=>{
  request.current?.abort();const controller=new AbortController();request.current=controller;setBusy(true);setResult(undefined);
  try{
   const r=await apiRequest<MultiCohortPreflight>('/api/demand/multi-cohort-preflight',{method:'POST',body:JSON.stringify({universityId:scope.universityId,campusId:scope.campusId,degreeLevelId:scope.degreeLevelId,majorId:scope.majorId,targetTermId:termId,cohorts:selected}),signal:controller.signal});
   if(!controller.signal.aborted)setResult({key,data:r.data,error:r.success&&r.data?.ok?undefined:r.error||'طرح فرم معتبر نیست.'});
  }catch{if(!controller.signal.aborted)setResult({key,error:'اعتبارسنجی انجام نشد.'});}
  finally{if(!controller.signal.aborted)setBusy(false);}
 };
 return <section aria-label="اعتبارسنجی طرح چندورودی" className="space-y-3 rounded-xl border p-3">
  <h4 ref={heading} tabIndex={-1} className="font-bold">آماده‌سازی طرح نیازسنجی چندورودی</h4>
  <p className="text-sm leading-6">برای هر ورودی درس‌های همان چارت و حدنصاب مستقل را مشخص کنید. طرح می‌تواند ذخیره شود؛ هنوز هیچ فرم دانشجویی ایجاد یا منتشر نمی‌شود. دامنهٔ این ابزار نیازسنجی عمومی است.</p>
  {termId&&!currentList&&<p aria-live="polite" className="text-sm">در حال دریافت طرح‌های ذخیره‌شده…</p>}
  {listError&&<div className="space-y-2"><p role="alert">{listError}</p>
   <button type="button" className="min-h-11 rounded-lg border px-3 text-sm" onClick={()=>setListRevision(n=>n+1)}>تلاش دوباره برای فهرست طرح‌ها</button></div>}
  {currentList?.data?.length===0&&<p className="text-sm">طرح ذخیره‌شده‌ای در این حوزه و نیمسال نیست.</p>}
  {editing&&<div className="flex flex-wrap items-center gap-2 text-sm"><span>{editing.createdSurveyGroupId?'طرح استفاده‌شده برای ساخت فرم‌ها':'ویرایش طرح ذخیره‌شده'} · نسخه {editing.revision.toLocaleString('fa-IR')}</span><button type="button" className="min-h-11 rounded-lg border px-3" disabled={busy} onClick={e=>requestReplacement({kind:'new'},e.currentTarget)}>شروع طرح جدید</button></div>}
  {!!drafts.length&&<div className="space-y-2"><h5 className="font-bold">طرح‌های ذخیره‌شده</h5>{drafts.map(d=><div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2"><span className="min-w-0 break-words">{d.title} · {d.cohorts.length.toLocaleString('fa-IR')} ورودی</span><button type="button" className="min-h-11 rounded-lg border px-3 text-sm" disabled={busy||(revisionConflict?.id===d.id&&(d.revision??1)<revisionConflict.revision)} onClick={e=>requestReplacement({kind:'restore',id:d.id,revision:d.revision??1},e.currentTarget)}>بازکردن طرح</button></div>)}</div>}
  {currentGroup&&<div className="space-y-2 rounded-xl border p-3" aria-label="وضعیت گروه فرم‌ها"><p className="font-bold">{currentGroup.title}</p><p className="text-sm">{currentGroup.surveys.length.toLocaleString('fa-IR')} فرم مستقل برای ورودی‌ها · وضعیت {currentGroup.status==='DRAFT'?'پیش‌نویس':currentGroup.status==='OPEN'?'باز':currentGroup.status==='CLOSED'?'بسته':currentGroup.status==='ARCHIVED'?'آرشیو':'ناسازگار'}</p><ul className="space-y-1 text-sm">{currentGroup.surveys.map(s=><li key={s.id}>ورودی {s.entryYearId} · {s.courseCount.toLocaleString('fa-IR')} درس · {s.status==='DRAFT'?'پیش‌نویس':s.status==='OPEN'?'باز':s.status==='CLOSED'?'بسته':'آرشیو'}</li>)}</ul>{currentGroup.status==='DRAFT'&&<button type="button" className="min-h-11 rounded-xl border px-3 text-sm font-bold disabled:opacity-50" disabled={busy} onClick={()=>void changeGroupStatus('OPEN')}>بازکردن همهٔ ورودی‌ها برای دانشجویان</button>}{currentGroup.status==='OPEN'&&<button type="button" className="min-h-11 rounded-xl border px-3 text-sm font-bold disabled:opacity-50" disabled={busy} onClick={()=>void changeGroupStatus('CLOSED')}>بستن پاسخ‌دهی همهٔ ورودی‌ها</button>}{currentGroup.status==='CLOSED'&&<button type="button" className="min-h-11 rounded-xl border px-3 text-sm font-bold disabled:opacity-50" disabled={busy} onClick={()=>void changeGroupStatus('OPEN')}>بازگشایی همهٔ ورودی‌ها</button>}</div>}
  {ready.length<2?<p className="text-sm">حداقل دو چارت فعال با درس قابل انتخاب لازم است.</p>:ready.map(row=>{
   const choice=selected.find(c=>c.entryYearId===row.entryYearId);
   const courseQuery=courseQueries.get(row.entryYearId)??'';
   const term=catalogSearchKey(courseQuery);
   const visibleCourses=choice?row.courses.filter(course=>
    (!choice.trackIds?.length||!course.trackIds?.length||course.trackIds.includes(choice.trackIds[0]))&&
    (!term||catalogSearchKey(`${course.name} ${course.code??''}`).includes(term)),
   ):[];
   return <div key={row.entryYearId} data-testid={"multi-cohort-choice-"+row.entryYearId} className="min-w-0 rounded-lg border p-2">
    <label className="flex min-h-11 items-center gap-2 font-bold"><input type="checkbox" checked={!!choice} disabled={busy||verificationBlocked||locked||(!choice&&selected.length>=MAX_MULTI_COHORTS)} onChange={e=>setSelected(old=>e.target.checked?[...old,{entryYearId:row.entryYearId,curriculumId:row.chartId!,trackIds:[],courseIds:[],recommendedMinimumByCourse:{}}]:old.filter(c=>c.entryYearId!==row.entryYearId))}/>ورودی {row.year?.toLocaleString('fa-IR')||row.entryYearId}</label>
    {choice&&<div className="space-y-2"><label className="block text-sm">گرایش این ورودی<select data-testid={"multi-cohort-track-"+row.entryYearId} value={choice.trackIds?.[0]??''} disabled={busy||verificationBlocked||locked} className="mt-1 min-h-11 w-full rounded-lg border bg-transparent px-2" onChange={e=>update(row.entryYearId,old=>({...old,trackIds:e.target.value?[e.target.value]:[],courseIds:[],recommendedMinimumByCourse:{}}))}><option value="">همهٔ گرایش‌ها / درس‌های مشترک</option>{tracks.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
     <label className="block text-sm">جستجوی درس‌های این ورودی
      <input type="search" value={courseQuery} maxLength={100} onChange={event=>searchCourses(row.entryYearId,event.target.value)}
       placeholder="نام یا کد درس" className="darschin-field mt-1 min-h-11"/>
     </label>
     {term&&!visibleCourses.length&&<p role="status" className="text-sm">در درس‌های این ورودی نتیجه‌ای پیدا نشد.</p>}
     <div className="max-h-64 space-y-2 overflow-auto">
     {visibleCourses.map(c=><div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2">
      <label className="flex min-h-11 min-w-0 items-center gap-2 text-sm"><input data-testid={"multi-cohort-course-"+c.id} type="checkbox" checked={choice.courseIds.includes(c.id)} disabled={busy||verificationBlocked||locked||(!choice.courseIds.includes(c.id)&&choice.courseIds.length>=100)} onChange={e=>update(row.entryYearId,old=>{
       const next={...old.recommendedMinimumByCourse};if(!e.target.checked)delete next[c.id];
       return {...old,courseIds:e.target.checked?[...old.courseIds,c.id]:old.courseIds.filter(id=>id!==c.id),recommendedMinimumByCourse:next};
      })}/><span className="break-words">{c.name} · <bdi>{c.code}</bdi></span></label>
      {choice.courseIds.includes(c.id)&&<label className="text-xs">حدنصاب <input data-testid={"multi-cohort-minimum-"+c.id} type="number" disabled={busy||verificationBlocked||locked} min={0} max={500} step={1} value={Number.isNaN(choice.recommendedMinimumByCourse[c.id])?'':choice.recommendedMinimumByCourse[c.id]??0} className="min-h-11 w-20 rounded-lg border bg-transparent px-2" onChange={e=>update(row.entryYearId,old=>({...old,recommendedMinimumByCourse:{...old.recommendedMinimumByCourse,[c.id]:e.target.valueAsNumber}}))}/></label>}
     </div>)}
    </div></div>}
   </div>;
  })}
  {!!selected.length&&<section aria-label="مرور انتخاب‌های طرح" className="rounded-xl border px-3">
   <details>
    <summary className="min-h-11 cursor-pointer py-3 text-sm font-bold">مرور درس‌ها و حدنصاب‌های انتخاب‌شده</summary>
    <p className="pb-2 text-sm">انتخاب‌های فعلی به تفکیک ورودی، مستقل از جستجوی درس‌ها. این مرور طرح را اعتبارسنجی، ذخیره یا منتشر نمی‌کند.</p>
    <div className="grid gap-2 pb-3 sm:grid-cols-2">
     {selected.map(choice=>{
      const row=ready.find(cohort=>cohort.entryYearId===choice.entryYearId&&cohort.chartId===choice.curriculumId);
      const courseById=new Map(row?.courses.map(course=>[course.id,course]));
      const trackId=choice.trackIds?.[0];
      const track=trackId?tracks.find(item=>item.id===trackId)?.name??'گرایش ناموجود':'همهٔ گرایش‌ها / درس‌های مشترک';
      return <div key={choice.entryYearId} data-testid={"multi-cohort-review-"+choice.entryYearId} className="min-w-0 rounded-lg border p-2 text-sm">
       <h5 className="font-bold">ورودی {row?.year?.toLocaleString('fa-IR')??choice.entryYearId} · {choice.courseIds.length.toLocaleString('fa-IR')} درس</h5>
       <p className="mt-1 break-words">{track}</p>
       {choice.courseIds.length?<ul className="mt-2 max-h-60 space-y-1 overflow-auto">
        {choice.courseIds.map(id=>{
         const course=courseById.get(id);
         const threshold=choice.recommendedMinimumByCourse[id]??0;
         const display=Number.isNaN(threshold)?'وارد نشده':!Number.isInteger(threshold)||threshold<0||threshold>500?'نامعتبر':threshold.toLocaleString('fa-IR');
         return <li key={id} data-testid={"review-course-"+id} className="flex flex-wrap justify-between gap-x-2 gap-y-1 rounded-md border p-2">
          <span className="min-w-0 break-words">{course?.name??'درس ناموجود در چارت فعلی'}{course?.code&&<> · <bdi>{course.code}</bdi></>}</span>
          <span>حدنصاب: {display}</span>
         </li>;
        })}
       </ul>:<p className="mt-2">هنوز درسی برای این ورودی انتخاب نشده است.</p>}
      </div>;
     })}
    </div>
   </details>
  </section>}
  <button type="button" className="min-h-11 rounded-xl border px-3 text-sm font-bold disabled:opacity-50" disabled={locked||verificationBlocked||!termId||selected.length<2||selected.some(c=>!c.courseIds.length||Object.values(c.recommendedMinimumByCourse).some(n=>!Number.isInteger(n)||n<0||n>500))||busy} onClick={()=>void run()}>{busy?'در حال بررسی…':'اعتبارسنجی طرح چندورودی'}</button>
  {visible?.error&&<p role="alert">{visible.error}</p>}
  {visible?.data?.ok&&<div className="space-y-2"><label className="block text-sm">عنوان طرح<input value={title} disabled={busy||verificationBlocked||!!editing?.createdSurveyGroupId} maxLength={160} onChange={e=>setTitle(e.target.value)} className="darschin-field mt-1 min-h-11"/></label>{!editing?.createdSurveyGroupId&&<><button type="button" disabled={busy||verificationBlocked||title.trim().length<5||(!editing&&!currentList?.data)} className="min-h-11 rounded-xl border px-3 text-sm font-bold disabled:opacity-50" onClick={()=>void save()}>{editing?'ذخیره تغییرات طرح':'ذخیره طرح چندورودی'}</button>{editing&&<button type="button" disabled={busy||verificationBlocked||!planSaved} className="min-h-11 rounded-xl border px-3 text-sm font-bold disabled:opacity-50" onClick={()=>void createGroup()}>ساخت پیش‌نویس فرم‌ها برای همهٔ ورودی‌ها</button>}{editing&&!planSaved&&<p className="text-xs">ابتدا تغییرات طرح را ذخیره کنید.</p>}</>}</div>}
  {saveMessage&&<p className="text-sm" aria-live="polite">{saveMessage}</p>}
  {unconfirmedFirstSave&&!editing&&
   <button type="button" className="min-h-11 rounded-lg border px-3 text-sm font-bold" disabled={busy}
    onClick={retryFirstSave}>بررسی دوباره ذخیره طرح جدید</button>}
  {unconfirmedRevision&&editing?.id===unconfirmedRevision.id&&
   <button type="button" className="min-h-11 rounded-lg border px-3 text-sm font-bold" disabled={busy}
    onClick={retryPlanRevision}>بررسی دوباره ذخیره طرح</button>}
  {revisionConflict&&editing?.id===revisionConflict.id&&<div className="space-y-2 rounded-xl border p-3 text-sm">
   <p role="status">نسخهٔ جدیدتری از این طرح ذخیره شده است. تغییرات فعلی شما هنوز در این صفحه هستند و ذخیره نشده‌اند.</p>
   <p className="break-words">{revisionConflict.title} · نسخه {revisionConflict.revision.toLocaleString('fa-IR')}</p>
   <button type="button" className="min-h-11 rounded-lg border px-3 font-bold" disabled={busy}
    onClick={e=>requestReplacement({kind:'restore',id:revisionConflict.id,revision:revisionConflict.revision},e.currentTarget)}>بازکردن نسخهٔ جدیدتر طرح</button>
  </div>}
  {unconfirmedCreation&&editing?.id===unconfirmedCreation.id&&
   <button type="button" className="min-h-11 rounded-lg border px-3 text-sm font-bold" disabled={busy}
    onClick={retryGroupCreation}>بررسی دوباره ساخت گروه فرم‌ها</button>}
  {failedGroupRead&&editing?.createdSurveyGroupId===failedGroupRead.groupId&&
   <button type="button" className="min-h-11 rounded-lg border px-3 text-sm font-bold"
    onClick={()=>void readGroup(failedGroupRead)}>تلاش دوباره برای وضعیت گروه فرم‌ها</button>}
  <dialog ref={discardDialog} role="alertdialog" aria-labelledby={discardTitleId} aria-describedby={discardDescriptionId}
   onCancel={e=>{e.preventDefault();closeReplacement(false);}}
   className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border bg-white p-4 text-slate-950 backdrop:bg-black/50 dark:bg-slate-900 dark:text-slate-100">
   <h5 id={discardTitleId} className="font-bold">تغییرات ذخیره‌نشدهٔ طرح</h5>
   <p id={discardDescriptionId} className="mt-2 text-sm leading-6">با ادامه، تغییرات فعلی این طرح کنار گذاشته می‌شوند. طرح‌های ذخیره‌شده و فرم‌ها تغییر نمی‌کنند.</p>
   <div className="mt-3 flex flex-wrap gap-2">
    <button type="button" data-plan-keep className="min-h-11 rounded-lg border px-3 text-sm font-bold" onClick={()=>closeReplacement(false)}>ادامهٔ ویرایش</button>
    <button type="button" className="min-h-11 rounded-lg border px-3 text-sm" onClick={()=>closeReplacement(true)}>کنارگذاشتن تغییرات</button>
   </div>
  </dialog>
  {visible?.data?.ok&&!locked&&<p role="status">طرح {visible.data.cohorts.length.toLocaleString('fa-IR')} ورودی و {visible.data.uniqueCourseCount.toLocaleString('fa-IR')} درس یکتا معتبر است؛ هنوز هیچ فرمی ایجاد نشده است.</p>}
 </section>;
}
