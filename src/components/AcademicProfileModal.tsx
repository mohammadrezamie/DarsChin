// ============================================================================
// DARSCHYN (درس‌چین) - Student Academic Profile Setup Modal
// ============================================================================

import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  GraduationCap,
  Building,
  BookOpen,
  Calendar,
  Layers,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
} from 'lucide-react';
import {
  University, Province,
  Campus,
  DegreeLevel,
  Major,
  Track,
  EntryYear,
  AcademicTerm,
  StudentAcademicProfile,
} from '../types';
import { apiRequest } from '../utils/api';

interface AcademicProfileModalProps {
  onClose: () => void;
  onProfileUpdated: () => void;
}

export const AcademicProfileModal: React.FC<AcademicProfileModalProps> = ({
  onClose,
  onProfileUpdated,
}) => {
  const [universities, setUniversities] = useState<University[]>([]);
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [degreeLevels, setDegreeLevels] = useState<DegreeLevel[]>([]);
  const [majors, setMajors] = useState<Major[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [entryYears, setEntryYears] = useState<EntryYear[]>([]);
  const [terms, setTerms] = useState<AcademicTerm[]>([]);

  const [provinceId, setProvinceId] = useState('');
  const [campusId, setCampusId] = useState('');
  const [degreeLevelId, setDegreeLevelId] = useState('');
  const [majorId, setMajorId] = useState('');
  const [entryYearId, setEntryYearId] = useState('');
  const [currentTermId, setCurrentTermId] = useState('');
  const [previousTermGpa, setPreviousTermGpa] = useState<string>('');

  // Track status logic (Critical Requirement)
  const [isTrackSelected, setIsTrackSelected] = useState<boolean>(false);
  const [selectedTrackId, setSelectedTrackId] = useState<string>('');
  const [desiredTrackIds, setDesiredTrackIds] = useState<string[]>([]);

  const [scopeLocked,setScopeLocked]=useState(false);
  const [loadState,setLoadState]=useState<'loading'|'ready'|'error'>('loading');
  const [loadAttempt,retryLoad]=useState(0);
  const savingRef=useRef(false);
  const dialogRef=useRef<HTMLDivElement>(null),closeRef=useRef<HTMLButtonElement>(null);
  const closeCallback=useRef(onClose);closeCallback.current=onClose;
  const closeTimer=useRef<number|null>(null);
  const mounted=useRef(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(()=>{
    mounted.current=true;
    return ()=>{
      mounted.current=false;
      if(closeTimer.current!==null)window.clearTimeout(closeTimer.current);
    };
  },[]);

  // Keep the existing shared optical frame and its legacy consumers.
  // Modal keyboard ownership is local to this mounted profile editor.
  useEffect(()=>{
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    const overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    closeRef.current?.focus();
    const keydown=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){
        event.preventDefault();event.stopPropagation();
        if(!savingRef.current)closeCallback.current();
        return;
      }
      if(event.key!=='Tab')return;
      const dialog=dialogRef.current;if(!dialog)return;
      const controls=[...dialog.querySelectorAll<HTMLElement>('button,select,input,textarea,a[href],[tabindex="0"]')]
        .filter(el=>!el.matches(':disabled')&&el.tabIndex>=0&&el.getClientRects().length>0);
      if(!controls.length){event.preventDefault();dialog.focus();return;}
      const first=controls[0],last=controls[controls.length-1],active=document.activeElement;
      if(!dialog.contains(active)||active===dialog||(event.shiftKey&&active===first)||(!event.shiftKey&&active===last)){
        event.preventDefault();(event.shiftKey?last:first).focus();
      }
    };
    window.addEventListener('keydown',keydown,true);
    return()=>{
      window.removeEventListener('keydown',keydown,true);
      document.body.style.overflow=overflow;
      if(previous?.isConnected&&previous!==document.body)previous.focus();
      else document.querySelector<HTMLElement>('.dc-stepper h2')?.focus();
    };
  },[]);
  useEffect(()=>{if(saving)dialogRef.current?.focus();},[saving]);

  useEffect(() => {
    const controller=new AbortController();
    const loadAll = async () => {
      setLoadState('loading');
      try {
        const [metaRes, profileRes] = await Promise.all([
          apiRequest<{
            universities: University[];
            provinces: Province[];
            campuses: Campus[];
            degreeLevels: DegreeLevel[];
            majors: Major[];
            tracks: Track[];
            entryYears: EntryYear[];
            academicTerms: AcademicTerm[];
          }>('/api/academic/all-meta',{signal:controller.signal}),
          apiRequest<{ profile: StudentAcademicProfile|null }>('/api/student/profile',{signal:controller.signal}),
        ]);
        if(controller.signal.aborted)return;
        const meta=metaRes.data;
        const profile=profileRes.data?.profile;
        if(!metaRes.success||!meta||!profileRes.success||(profile!==null&&(!profile||typeof profile.campusId!=='string'))||
          ![meta.universities,meta.provinces,meta.campuses,meta.degreeLevels,meta.majors,meta.tracks,meta.entryYears,meta.academicTerms].every(Array.isArray)){
          setLoadState('error');return;
        }

        setUniversities(meta.universities.filter(item=>item.active));
        setProvinces(meta.provinces.filter(item=>item.active));
        setCampuses(meta.campuses.filter(item=>item.active));
        setDegreeLevels(meta.degreeLevels.filter(item=>item.active));
        setMajors(meta.majors.filter(item=>item.active));
        setTracks(meta.tracks.filter(item=>item.active));
        setEntryYears(meta.entryYears.filter(item=>item.active));
        setTerms(meta.academicTerms.filter(item=>item.active));
        setScopeLocked(profile?.curriculumId!=null);
        setCampusId(profile?.campusId||'');
        setProvinceId(meta.campuses.find(item=>item.id===profile?.campusId)?.provinceId||'');
        setDegreeLevelId(profile?.degreeLevelId||'');
        setMajorId(profile?.majorId||'');
        setEntryYearId(profile?.entryYearId||'');
        setCurrentTermId(profile?.currentTermId||meta.academicTerms.find(item=>item.active&&item.isCurrent)?.id||'');
        setIsTrackSelected(Boolean(profile?.isTrackSelected));
        setSelectedTrackId(profile?.selectedTrackId||'');
        setDesiredTrackIds(profile?.desiredTrackIds||[]);
        setPreviousTermGpa(typeof profile?.previousTermGpa==='number'?String(profile.previousTermGpa):'');
        setLoadState('ready');
      } catch {
        if(!controller.signal.aborted)setLoadState('error');
      }
    };
    void loadAll();
    return ()=>controller.abort();
  },[loadAttempt]);

  const selectedCampus=campuses.find(item=>item.id===campusId);
  const selectedUniversity=universities.find(item=>item.id===selectedCampus?.universityId);
  const eligibleCampuses=campuses.filter(item=>universities.some(university=>university.id===item.universityId));
  const filteredCampuses=eligibleCampuses.filter(item=>!provinceId||item.provinceId===provinceId||item.id===campusId);
  const filteredMajors=majors.filter(item=>item.degreeLevelId===degreeLevelId);
  const filteredTracks=tracks.filter(item=>item.majorId===majorId);

  function chooseRegion(value:string){
    setProvinceId(value);
    if(value&&selectedCampus?.provinceId!==value)setCampusId('');
  }
  function chooseDegree(value:string){
    setDegreeLevelId(value);
    if(degreeLevelId!==value)chooseMajor('');
  }
  function chooseMajor(value:string){
    setMajorId(value);
    setIsTrackSelected(false);
    setSelectedTrackId('');
    setDesiredTrackIds([]);
  }

  const toggleDesiredTrack = (trackId: string) => {
    setDesiredTrackIds((prev) =>
      prev.includes(trackId) ? prev.filter((id) => id !== trackId) : [...prev, trackId]
    );
  };

  const selectAllTracks = () => {
    setDesiredTrackIds(filteredTracks.map((t) => t.id));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if(loadState!=='ready'||savingRef.current)return;
    setMessage(null);

    if(!selectedUniversity||!selectedCampus||!degreeLevels.some(row=>row.id===degreeLevelId)||!filteredMajors.some(row=>row.id===majorId)||!entryYears.some(row=>row.id===entryYearId)||!terms.some(row=>row.id===currentTermId)){
      setMessage({type:'error',text:'لطفاً واحد، مقطع، رشته، سال ورود و نیمسال پرونده را مشخص کنید.'});
      return;
    }
    if(isTrackSelected&&!filteredTracks.some(track=>track.id===selectedTrackId)){
      setMessage({type:'error',text:'لطفاً گرایش رسمیِ معتبر برای رشتهٔ خود را مشخص کنید.'});
      return;
    }

    if(!isTrackSelected&&desiredTrackIds.some(id=>!filteredTracks.some(track=>track.id===id))){
      setMessage({type:'error',text:'برخی گرایش‌های ذخیره‌شده دیگر در فهرست معتبر نیستند. انتخاب گرایش‌ها را پاک و دوباره بررسی کنید.'});return;
    }
    savingRef.current=true;
    setSaving(true);
    const payload: Partial<StudentAcademicProfile> = {
      universityId:selectedUniversity.id,
      campusId:selectedCampus.id,
      degreeLevelId,
      majorId,
      entryYearId,
      currentTermId,
      isTrackSelected,
      selectedTrackId:isTrackSelected?selectedTrackId:null,
      desiredTrackIds:isTrackSelected?[]:desiredTrackIds,
      previousTermGpa:previousTermGpa?parseFloat(previousTermGpa):null,
    };
    let error='خطا در ذخیره پروفایل تحصیلی.';
    try {
      const res=await apiRequest('/api/student/profile',{method:'PUT',body:JSON.stringify(payload)});
      if(!mounted.current)return;
      if(res.success){
        setMessage({type:'success',text:'پرونده تحصیلی شما با موفقیت به‌روزرسانی شد.'});
        closeTimer.current=window.setTimeout(()=>{onProfileUpdated();onClose();},700);
        return;
      }
      error=res.error||error;
    } catch {
      if(!mounted.current)return;
    }
    savingRef.current=false;
    setSaving(false);
    setMessage({type:'error',text:error});
  };

  return (
    <div className="dc-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div
        id="academicProfileModalContainer" ref={dialogRef} tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="تنظیمات پروندهٔ تحصیلی" aria-describedby="academic-profile-description" aria-busy={saving||loadState==='loading'}
        className="darschin-dialog dc-optical-dialog darschin-page bg-liquid-glass w-full max-w-2xl max-h-[92dvh] overflow-y-auto overscroll-contain rounded-3xl p-4 shadow-xl sm:p-6 relative my-4"
      >
        <button
          id="btnCloseProfileModal" ref={closeRef}
          type="button"
          aria-label="بستن تنظیمات پروندهٔ تحصیلی"
          onClick={()=>{if(!savingRef.current)onClose();}} disabled={saving}
          className="dc-dialog-close absolute top-3 left-3 sm:top-4 sm:left-4"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="dc-dialog-heading flex items-center gap-3 mb-6 pb-4 pl-12 border-b">
          <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              تنظیمات پرونده تحصیلی و گرایش
            </h3>
            <p id="academic-profile-description" className="text-xs leading-6 text-slate-500 dark:text-slate-400">
              مشخصات تحصیلی شما مبنای تطبیق چارت و بررسی پیش‌نیازهای دروس ارائه‌شده است.
            </p>
          </div>
        </div>

        {message && (
          <div role={message.type==='error'?'alert':'status'}
            className={`mb-4 p-3 rounded-xl text-xs flex items-center gap-2 ${
              message.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                : 'bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
            }`}
          >
            {message.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{message.text}</span>
          </div>
        )}

        {loadState==='loading' ? (
          <div role="status" className="py-12 text-center text-xs text-slate-500">در حال بارگذاری اطلاعات تحصیلی...</div>
        ) : loadState==='error' ? (
          <div className="space-y-3 rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
            <p role="alert">دریافت پرونده یا فهرست آموزشی ممکن نشد. تا دریافت اطلاعات، امکان ویرایش یا ذخیره وجود ندارد.</p>
            <button type="button" onClick={()=>{setLoadState('loading');retryLoad(n=>n+1);}}
              className="min-h-11 rounded-lg border border-rose-300 px-3 font-semibold focus-visible:ring-2 focus-visible:ring-rose-500">
              تلاش دوباره برای دریافت پرونده
            </button>
          </div>
        ) : (
          <form onSubmit={handleSave}>
            <fieldset disabled={saving} className="min-w-0 space-y-4">
            {scopeLocked&&<p role="status" className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-6 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">نسخهٔ چارت شما تثبیت شده است. برای اصلاح واحد، مقطع، رشته یا سال ورود با پشتیبانی تماس بگیرید. تنظیمات نیمسال و گرایش همچنان قابل تغییر هستند.</p>}
            <div className="vh-profile-review rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-6 dark:border-slate-700 dark:bg-slate-800" aria-label="خلاصه پرونده در حال ویرایش">
              <strong>پرونده در حال ویرایش</strong>
              <p>{[selectedCampus?.name,filteredMajors.find(row=>row.id===majorId)?.name,terms.find(row=>row.id===currentTermId)?.name].filter(Boolean).join(' · ')||'ابتدا اطلاعات تحصیلی را انتخاب کن.'}</p>
              <p>تا ذخیره و تأیید سرور، این انتخاب‌ها به پرونده ثبت نمی‌شوند.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* University (Read-Only) */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  دانشگاه
                </label>
                <div className="w-full px-3 py-2 text-xs rounded-xl bg-slate-100 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 text-slate-500 cursor-not-allowed">
                  {selectedUniversity?.name||'با انتخاب واحد مشخص می‌شود.'}
                </div>
              </div>

              {/* Province */}
              <div>
                <label htmlFor="selectProfileProvince" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">استان / منطقه (اختیاری)</label>
                <select
                  id="selectProfileProvince"
                  disabled={scopeLocked||saving}
                  value={provinceId}
                  onChange={(e) => chooseRegion(e.target.value)}
                  className="darschin-field dc-dialog-field text-sm"
                >
                  <option value="">-- همه واحدها / واحدهای مستقل --</option>
                  {provinces.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Campus / Unit */}
              <div>
                <label htmlFor="selectProfileCampus" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">واحد / پردیس دانشگاهی</label>
                <select
                  id="selectProfileCampus"
                  disabled={scopeLocked||saving}
                  value={campusId}
                  onChange={(e) => setCampusId(e.target.value)}
                  required
                  className="darschin-field dc-dialog-field text-sm"
                >
                  <option value="">-- انتخاب واحد --</option>
                  {filteredCampuses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Degree Level */}
              <div>
                <label htmlFor="selectProfileDegree" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">مقطع تحصیلی</label>
                <select
                  id="selectProfileDegree"
                  disabled={scopeLocked||saving}
                  value={degreeLevelId}
                  onChange={(e) => chooseDegree(e.target.value)}
                  required
                  className="darschin-field dc-dialog-field text-sm"
                >
                  <option value="">-- انتخاب مقطع --</option>
                  {degreeLevels.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Major */}
              <div>
                <label htmlFor="selectProfileMajor" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">رشته تحصیلی</label>
                <select
                  id="selectProfileMajor"
                  disabled={scopeLocked||saving}
                  value={majorId}
                  onChange={(e) => chooseMajor(e.target.value)}
                  required
                  className="darschin-field dc-dialog-field text-sm"
                >
                  <option value="">-- انتخاب رشته --</option>
                  {filteredMajors.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Entry Year */}
              <div>
                <label htmlFor="selectProfileEntryYear" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">سال ورود</label>
                <select
                  id="selectProfileEntryYear"
                  disabled={scopeLocked||saving}
                  value={entryYearId}
                  onChange={(e) => setEntryYearId(e.target.value)}
                  required
                  className="darschin-field dc-dialog-field text-sm"
                >
                  <option value="">-- انتخاب سال ورود --</option>
                  {entryYears.map((y) => (
                    <option key={y.id} value={y.id}>
                      ورودی سال {y.year}
                    </option>
                  ))}
                </select>
              </div>

              {/* Current Term */}
              <div>
                <label htmlFor="selectProfileCurrentTerm" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">نیمسال تحصیلی جاری</label>
                <select
                  id="selectProfileCurrentTerm" required
                  value={currentTermId}
                  onChange={(e) => setCurrentTermId(e.target.value)}
                  className="darschin-field dc-dialog-field text-sm"
                >
                  <option value="">-- انتخاب نیمسال --</option>
                  {terms.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} {t.isCurrent ? '(ترم جاری)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* TRACK SELECTION STATUS (CRITICAL REQUIREMENT) */}
            <div className="p-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-900/60 mt-4">
              <div className="flex items-center gap-2 mb-3">
                <Layers className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  وضعیت انتخاب گرایش تخصصی:
                </span>
              </div>

              <div className="text-xs text-slate-600 dark:text-slate-300 mb-3">
                آیا گرایش تخصصی خود را به صورت رسمی در آموزش دانشگاه تعیین کرده‌اید؟
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-4">
                <button
                  type="button"
                  id="btnTrackSelectedOfficial" aria-pressed={isTrackSelected}
                  onClick={() => setIsTrackSelected(true)}
                  className={`p-3 rounded-xl border text-right transition-all flex items-start gap-2.5 ${
                    isTrackSelected
                      ? 'bg-white dark:bg-slate-800 border-teal-600 text-teal-950 dark:text-teal-200 shadow-xs'
                      : 'bg-transparent border-slate-200/80 dark:border-slate-700/80 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <div className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center ${isTrackSelected ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-400'}`}>
                    {isTrackSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </div>
                  <div>
                    <div className="font-bold text-xs">بله، گرایش رسمی انتخاب شده است</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">یک گرایش مشخص برای ارزیابی چارت لحاظ می‌شود.</div>
                  </div>
                </button>

                <button
                  type="button"
                  id="btnTrackNotSelectedUndeclared" aria-pressed={!isTrackSelected}
                  onClick={() => setIsTrackSelected(false)}
                  className={`p-3 rounded-xl border text-right transition-all flex items-start gap-2.5 ${
                    !isTrackSelected
                      ? 'bg-white dark:bg-slate-800 border-teal-600 text-teal-950 dark:text-teal-200 shadow-xs'
                      : 'bg-transparent border-slate-200/80 dark:border-slate-700/80 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <div className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center ${!isTrackSelected ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-400'}`}>
                    {!isTrackSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </div>
                  <div>
                    <div className="font-bold text-xs">خیر، هنوز گرایش تعیین نشده (دانشجوی بدون گرایش)</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">می‌توانید چند گرایش یا همه گرایش‌ها را بررسی کنید.</div>
                  </div>
                </button>
              </div>

              {/* STATE A: Exactly one official track */}
              {isTrackSelected ? (
                <div>
                  <label htmlFor="selectProfileOfficialTrack" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">گرایش رسمی ثبت‌شده در آموزش:</label>
                  <select
                    id="selectProfileOfficialTrack"
                    value={selectedTrackId}
                    onChange={(e) => setSelectedTrackId(e.target.value)}
                    required
                    className="darschin-field dc-dialog-field text-sm"
                  >
                    <option value="">-- انتخاب گرایش رسمی --</option>
                    {filteredTracks.map((t) => (
                      <option key={t.id} value={t.id}>
                        گرایش {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                /* STATE B: Undeclared - Multi-track selection */
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p id="profile-desired-tracks-label" className="text-xs font-semibold text-slate-700 dark:text-slate-300">به کدام گرایش‌ها علاقه‌مند هستید؟ (بررسی تطبیقی چندگانه)</p>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={!filteredTracks.length} onClick={selectAllTracks} className="min-h-11 text-xs text-teal-700 dark:text-teal-400 font-semibold">انتخاب همه گرایش‌ها</button>
                      <button type="button" disabled={!desiredTrackIds.length} onClick={()=>setDesiredTrackIds([])} className="min-h-11 text-xs text-teal-700 dark:text-teal-400 font-semibold">پاک کردن انتخاب گرایش‌ها</button>
                    </div>
                  </div>
                  {!filteredTracks.length&&<p className="text-xs leading-6">برای رشتهٔ انتخاب‌شده گرایشی در فهرست فعلی موجود نیست.</p>}
                  <div role="group" aria-labelledby="profile-desired-tracks-label" className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {filteredTracks.map((track) => {
                      const isChecked = desiredTrackIds.includes(track.id);
                      return (
                        <label
                          key={track.id}
                          className={`flex min-h-11 items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer focus-within:ring-2 focus-within:ring-teal-600 ${
                            isChecked
                              ? 'bg-white dark:bg-slate-800 border-teal-600 text-teal-950 dark:text-teal-200'
                              : 'bg-white/50 dark:bg-slate-850 border-slate-200/80 dark:border-slate-700/80 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleDesiredTrack(track.id)}
                            className="rounded text-teal-700 focus:ring-teal-600 w-4 h-4"
                          />
                          <span className="text-xs font-medium">{track.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={()=>{if(!savingRef.current)onClose();}}
                className="min-h-11 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
              >
                انصراف
              </button>
              <button
                id="btnSaveAcademicProfile"
                type="submit"
                disabled={saving}
                className="min-h-11 px-5 py-2 dc-primary-action disabled:opacity-50 text-sm font-bold"
              >
                {saving ? 'در حال ذخیره...' : 'ذخیره پرونده تحصیلی'}
              </button>
            </div>
            </fieldset>
          </form>
        )}
      </div>
    </div>
  );
};
