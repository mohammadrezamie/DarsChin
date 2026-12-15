// ============================================================================
// DARSCHYN (درس‌چین) - Universal Offerings Import & Matching Modal
// ============================================================================

import React, { useState, useRef } from 'react';
import {
  X,
  UploadCloud,
  Download,
  FileJson,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  FileText,
  Sparkles,
  ArrowRight,
  ClipboardPaste,
  FileSpreadsheet,
  Layers,
} from 'lucide-react';
import { ExtensionExportPayload, type StudentAcademicProfile } from '../types';
import {useAuth} from '../context/AuthContext';
import {isImportReview,type ImportObservation,type ImportReview} from '../domain/import-operation';
import { apiRequest } from '../utils/api';
import { ExtensionDownload } from './ExtensionDownload';

interface ImportOfferingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportSuccess: () => void;
  academicScope: Pick<StudentAcademicProfile,"userId"|"campusId"|"currentTermId"> | null;
}

export const ImportOfferingsModal: React.FC<ImportOfferingsModalProps> = props => {
  const {user}=useAuth();
  const scope=props.academicScope?.userId===user?.id?props.academicScope:null;
  return <ImportOfferingsSession key={user?.id??'guest'} {...props} academicScope={scope}/>;
};

type UploadAttempt={requestId:string;body:string;previouslyAbsent:boolean};
const ImportOfferingsSession: React.FC<ImportOfferingsModalProps> = ({isOpen,onClose,academicScope}) => {
  const [jsonText, setJsonText] = useState('');
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isReadingSource, setIsReadingSource] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const sourceGeneration = useRef(0);
  const pendingSource = useRef<number | null>(null);

  const [importResult,setImportResult]=useState<ImportReview|null>(null);
  const [attempt,setAttempt]=useState<UploadAttempt|null>(null);
  const [lookupError,setLookupError]=useState(false);
  const operationBusy=useRef(false);

  if (!isOpen) return null;

  const beginSourceRead = () => {
    const generation = ++sourceGeneration.current;
    pendingSource.current = generation;
    setIsReadingSource(true);
    setError(null);
    return generation;
  };

  const finishSourceRead = (generation: number) => {
    if (pendingSource.current !== generation) return false;
    pendingSource.current = null;
    setIsReadingSource(false);
    return true;
  };

  const cancelSourceRead = () => {
    pendingSource.current = null;
    setIsReadingSource(false);
  };

  const handleClose = () => {
    cancelSourceRead();
    onClose();
  };

  const processFile = (file: File) => {
    const generation = beginSourceRead();
    setSelectedFileName(file.name);
    setJsonText('');

    const reader = new FileReader();
    reader.onload = () => {
      if (!finishSourceRead(generation)) return;
      if (typeof reader.result === 'string') setJsonText(reader.result);
      else setError('خطا در خواندن محتوای فایل انتخاب‌شده.');
    };
    const handleReadError = () => {
      if (finishSourceRead(generation)) setError('خطا در بارگذاری فایل از حافظه دستگاه.');
    };
    reader.onerror = handleReadError;
    try {
      reader.readAsText(file);
    } catch {
      handleReadError();
    }
  };

  // Handle file input change
  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      e.currentTarget.value = '';
      processFile(file);
    }
  };

  // Drag & drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  // Clipboard Paste handler
  const handlePasteFromClipboard = async () => {
    const generation = beginSourceRead();
    try {
      const text = await navigator.clipboard?.readText?.();
      if (!finishSourceRead(generation)) return;
      if (text?.trim()) {
        setJsonText(text);
        setSelectedFileName('متن کپی‌شده از حافظه موقت (Clipboard)');
        return;
      }
      setError('دسترسی به حافظه کلیپ‌بورد یا متنی یافت نشد. لطفاً مستقیماً متن را در کادر پیست کنید.');
    } catch {
      if (finishSourceRead(generation)) setError('مرورگر اجازه دسترسی مستقیم به کلیپ‌بورد را نداد. لطفاً متن را دستی پیست کنید.');
    }
  };

  async function submitAttempt(next:UploadAttempt) {
    if(operationBusy.current)return;
    operationBusy.current=true;
    setAttempt({...next,previouslyAbsent:false});
    setIsProcessing(true);setError(null);setLookupError(false);
    try{
      const response=await apiRequest<ImportReview&{requestId?:string}>('/api/imports/process',{method:'POST',body:next.body});
      if(response.success===true&&response.data?.requestId===next.requestId&&isImportReview(response.data)){
        setImportResult(response.data);setAttempt(null);
      }else if(response.success===false&&typeof response.error==='string'){
        setError(response.error);
      }
    }catch{
      // The server might already have staged the upload. Verify it by reading.
    }finally{
      operationBusy.current=false;setIsProcessing(false);
    }
  }

  const handleProcessImport = (payloadToProcess?: unknown) => {
    if(pendingSource.current!==null||operationBusy.current||attempt)return;
    let payload=payloadToProcess;
    if(payload===undefined){
      if(!jsonText.trim()){
        setError('لطفاً ابتدا فایلی را انتخاب یا متن داده‌ها را وارد کنید.');return;
      }
      try{payload=JSON.parse(jsonText.trim());}
      catch{payload=jsonText;/* Preserve empty edge columns in CSV/TSV. */}
    }
    const termId=academicScope?.currentTermId,campusId=academicScope?.campusId;
    if(!termId||!campusId){
      setError('قبل از ارسال فایل، واحد دانشگاهی و نیمسال را در پروندهٔ تحصیلی مشخص کنید.');return;
    }
    const requestId=globalThis.crypto?.randomUUID?.();
    if(!requestId){setError('برای ثبت قابل پیگیری، درس‌چین را روی اتصال امن باز کنید.');return;}
    void submitAttempt({requestId,body:JSON.stringify({payload,requestId,termId,campusId}),previouslyAbsent:false});
  };

  async function verifyAttempt(){
    if(!attempt||operationBusy.current)return;
    const current=attempt;
    operationBusy.current=true;setIsProcessing(true);setLookupError(false);
    setAttempt({...current,previouslyAbsent:false});
    try{
      const response=await apiRequest<ImportObservation>('/api/imports/operations/'+encodeURIComponent(current.requestId));
      if(response.success!==true||response.data?.requestId!==current.requestId){setLookupError(true);return;}
      if(response.data.outcome==='STAGED'&&isImportReview(response.data.review)){
        setImportResult(response.data.review);setAttempt(null);setError(null);
      }else if(response.data.outcome==='NOT_OBSERVED'){
        setAttempt({...current,previouslyAbsent:true});
      }else setLookupError(true);
    }catch{setLookupError(true);}
    finally{operationBusy.current=false;setIsProcessing(false);}
  }

  // Demo 1-Click Simulation with realistic test payload
  const handleTestDemoData = () => {
    const demoPayload: ExtensionExportPayload = {
      schemaVersion: '1.0',
      source: 'mock-educational-system',
      extractedAt: new Date().toISOString(),
      term: 'نیمسال فرضی دمو',
      university: 'دانشگاه نمونه (کاملاً ساختگی)',
      campus: 'واحد نمونه',
      records: [
        { courseCode: 'DEMO-101', courseName: 'ریاضی عمومی ۲', group: '01', instructor: 'استاد نمونه الف', units: 3, day: 'شنبه', startTime: '08:00', endTime: '10:00', capacity: 40, availableCapacity: 8 },
        { courseCode: 'DEMO-102', courseName: 'مدارهای الکتریکی ۱', group: '02', instructor: 'استاد نمونه ب', units: 3, day: 'دوشنبه', startTime: '10:00', endTime: '12:00', capacity: 35, availableCapacity: 15 },
        { courseCode: 'DEMO-999', courseName: 'درس ناشناخته برای بررسی', group: '99', instructor: 'نامشخص', units: 3, day: 'نامشخص', startTime: '', endTime: '', capacity: 10 },

      ],
    };
    setSelectedFileName('داده‌های ساختگی آموزشیار (۳ گروه؛ یکی نیازمند بررسی)');
    setJsonText(JSON.stringify(demoPayload, null, 2));
    handleProcessImport(demoPayload);
  };

  return (
    <div className="dc-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div
        id="importOfferingsModalContainer"
        role="dialog"
        aria-modal="true"
        aria-label="ورود دروس ارائه‌شده"
        className="darschin-dialog dc-optical-dialog darschin-page bg-liquid-glass w-full max-w-3xl rounded-3xl p-4 shadow-xl sm:p-6 relative my-4"
      >
        <button
          id="btnCloseImportModal"
          type="button"
          aria-label="بستن پنجره واردکردن فایل"
          onClick={handleClose}
          className="dc-dialog-close absolute top-4 left-4"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="dc-dialog-heading flex items-center gap-3 mb-5 pb-4 pl-12 border-b">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <UploadCloud className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              دریافت و تطبیق دروس ارائه‌شده نیمسال
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              فایل دروس ارائه‌شده را اینجا وارد کنید یا بکشید و رها کنید.
            </p>
          </div>
        </div>

        {error && (
          <div role="alert" className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
            <XCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {importResult ? (
          /* RESULT REPORT VIEW */
          <div className="space-y-4">
            <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-xl">
              <div className="flex items-center gap-2 mb-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <span className="font-bold text-sm text-emerald-950 dark:text-emerald-200">
                  بررسی اولیه انجام شد؛ انتشار نیازمند تأیید مدیر است
                </span>
              </div>
              <p className="text-xs text-emerald-800 dark:text-emerald-300">
                اطلاعات در صف بررسی نگهداری می‌شوند. تا زمانی که مدیر تطبیق‌ها را تأیید و منتشر نکرده باشد، هیچ گروه جدیدی وارد فهرست دروس ارائه‌شده یا تحلیل پیش‌نیازها نمی‌شود.
              </p>
            </div>

            {/* Metrics Breakdown */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-700/80 text-center">
                <span className="text-xl font-bold text-slate-900 dark:text-white block">
                  {importResult.summary.total}
                </span>
                <span className="text-[11px] text-slate-500">کل رکوردهای شناسایی‌شده</span>
              </div>

              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl border border-emerald-200 dark:border-emerald-800 text-center">
                <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400 block">
                  {importResult.summary.matched}
                </span>
                <span className="text-[11px] text-emerald-700 dark:text-emerald-400">پیشنهاد تطبیق اولیه</span>
              </div>

              <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800 text-center">
                <span className="text-xl font-bold text-amber-600 dark:text-amber-400 block">
                  {importResult.summary.review}
                </span>
                <span className="text-[11px] text-amber-700 dark:text-amber-400">نیازمند بررسی</span>
              </div>

              <div className="p-3 bg-red-50 dark:bg-red-950/40 rounded-xl border border-red-200 dark:border-red-800 text-center">
                <span className="text-xl font-bold text-red-600 dark:text-red-400 block">
                  {importResult.summary.invalid}
                </span>
                <span className="text-[11px] text-red-700 dark:text-red-400">نامعتبر</span>
              </div>
            </div>

            {/* Records Details Table */}
            <div className="max-h-56 overflow-auto rounded-xl border border-slate-200/80 dark:border-slate-700/80">
              <table className="w-full min-w-[640px] text-xs text-right border-collapse">
                <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  <tr>
                    <th className="py-2 px-3">کد استخراج‌شده</th>
                    <th className="py-2 px-3">نام درس</th>
                    <th className="py-2 px-3">گروه</th>
                    <th className="py-2 px-3">وضعیت تطبیق</th>
                    <th className="py-2 px-3">علت یا روش تطبیق</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {importResult.records.slice(0, 100).map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="py-2 px-3 font-mono">{r.rawData.courseCode || '---'}</td>
                      <td className="py-2 px-3 font-semibold">{r.rawData.courseName}</td>
                      <td className="py-2 px-3">{r.rawData.group}</td>
                      <td className="py-2 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            r.status === 'MATCHED'
                              ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                              : r.status === 'NEEDS_REVIEW'
                              ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                              : 'bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300'
                          }`}
                        >
                          {r.status === 'MATCHED'
                            ? '✓ تطبیق اولیه'
                            : r.status === 'NEEDS_REVIEW'
                            ? '⚠️ نیازمند بررسی'
                            : '❌ نامعتبر'}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-slate-500 dark:text-slate-400 text-[11px]">
                        {r.reviewReason || '---'}
                      </td>
                    </tr>
                  ))}
                  {importResult.records.length > 100 && (
                    <tr className="bg-slate-50 dark:bg-slate-800/20">
                      <td colSpan={5} className="py-3 px-3 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
                         و {importResult.records.length - 100} مورد دیگر...
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setImportResult(null);
                  setSelectedFileName(null);
                  setJsonText('');
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
              >
                بارگذاری فایل دیگر
              </button>
              <button
                id="btnDoneImportReport"
                type="button"
                onClick={handleClose}
                className="px-5 py-2 bg-blue-600 shadow-lg shadow-blue-500/20 active:scale-95 transition-all hover:bg-blue-700 text-white text-xs font-bold rounded-xl"
              >
                مشاهده نتایج در میز کار
              </button>
            </div>
          </div>
        ) : attempt ? (
          <section aria-label="پیگیری بارگذاری" className="space-y-3 rounded-xl border border-amber-300 p-4 text-sm dark:border-amber-800">
            <p role="status">{isProcessing?'در حال بررسی وضعیت بارگذاری…':lookupError
              ?'وضعیت صف هنوز قابل بررسی نیست. هیچ ارسال دوباره‌ای انجام نشد.'
              :attempt.previouslyAbsent
                ?'این بارگذاری هنوز در صف دیده نشد. اگر دوباره می‌فرستی، همین فایل با همان شناسه ارسال می‌شود.'
                :'ثبت فایل هنوز تأیید نشده است. ابتدا وضعیت صف را بخوانید؛ این بررسی چیزی ثبت نمی‌کند.'}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={isProcessing} onClick={()=>void verifyAttempt()}
                className="dc-primary-action min-h-11 px-4 font-bold disabled:opacity-50">بررسی صف تطبیق</button>
              {attempt.previouslyAbsent&&<button type="button" disabled={isProcessing}
                onClick={()=>void submitAttempt(attempt)} className="dc-secondary-action min-h-11 px-4 font-bold">ارسال دوبارهٔ همین فایل</button>}
              <button type="button" disabled={isProcessing} onClick={()=>{setAttempt(null);setError(null);setLookupError(false);}}
                className="dc-secondary-action min-h-11 px-4 font-bold">انصراف از پیگیری و بازگشت به ورودی</button>
            </div>
            <p className="text-xs">انصراف فقط پیگیری را می‌بندد؛ فایل احتمالیِ ثبت‌شده حذف نمی‌شود.</p>
          </section>
        ) : (
          /* FORM VIEW */
          <div className="space-y-4">
            {/* Chrome Extension Download Card */}
            <div className="p-4 bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="p-2 bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300 rounded-xl shrink-0 mt-0.5">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                    افزونهٔ قدیمی درس‌چین برای آموزشیار
                  </h4>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-0.5 leading-relaxed">
                    با نصب افزونه در کروم، در صفحه انتخاب واحد آموزشیار دکمه «استخراج دروس» را بزنید و فایل JSON را در این کادر قرار دهید.
                  </p>
                </div>
              </div>
              <ExtensionDownload
                className="w-full sm:w-auto px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-all text-center shrink-0 flex items-center justify-center gap-1.5"
              />
            </div>

            {/* Quick Demo Button */}
            <div className="p-3.5 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="text-xs text-blue-900 dark:text-blue-200">
                  برای آزمون و دیباگ رابط کاربری می‌توانید سه ردیف کاملاً ساختگی را بررسی کنید؛ این داده‌ها از آموزشیار واقعی دریافت نشده‌اند.
                </span>
              </div>
              <button
                id="btnLoadDemoExtractionData"
                type="button"
                onClick={handleTestDemoData}
                disabled={isReadingSource || isProcessing}
                className="w-full sm:w-auto px-4 py-2 bg-blue-600 shadow-lg shadow-blue-500/20 active:scale-95 transition-all hover:bg-blue-700 text-white text-xs font-bold rounded-xl shrink-0"
              >
                ⚡ بارگذاری سریع داده‌های دمو
              </button>
            </div>

            {/* Universal File Drop / Select Area */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-2xl p-6 flex flex-col items-center justify-center transition-all ${
                isDragging
                  ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/40 scale-[0.99]'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 hover:border-blue-400 hover:bg-slate-100/50 dark:hover:bg-slate-800'
              }`}
            >
              <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-2">
                <UploadCloud className="w-6 h-6" />
              </div>

              {selectedFileName ? (
                <div className="text-center">
                  <span className="text-xs font-bold text-blue-600 dark:text-blue-400 block mb-1">
                    ✓ فایل انتخاب‌شده: {selectedFileName}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    برای تغییر فایل، از دکمه انتخاب فایل استفاده کنید یا فایل دیگری بکشید و رها کنید
                  </span>
                </div>
              ) : (
                <div className="text-center">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-1 block">
                    فایل دروس را انتخاب کنید
                  </span>
                  <span className="text-[11px] text-slate-500">
                    یا هر فایلی را مستقیماً به داخل این کادر بکشید و رها کنید
                  </span>
                </div>
              )}

              <button type="button" onClick={()=>fileInputRef.current?.click()}
                className="dc-secondary-action mt-3 inline-flex min-h-11 items-center justify-center px-4 text-sm font-bold focus-visible:ring-2">
                انتخاب فایل دروس
              </button>
              {/* No restrictive accept filter that causes empty folders */}
              <input
                ref={fileInputRef}
                id="fileInputImportOfferings"
                type="file"
                accept="*/*,.json,.txt,.csv,.tsv,.xlsx"
                onChange={handleFileInputChange}
                className="hidden"
              />
            </div>

            {/* Paste JSON / Text Area & Direct Clipboard Button */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="textareaImportJson" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  یا جای‌گذاری متن خروجی افزونه:
                </label>
                <button
                  type="button"
                  onClick={handlePasteFromClipboard}
                  className="text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 font-medium"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  جای‌گذاری از Clipboard
                </button>
              </div>
              <textarea
                id="textareaImportJson"
                rows={5}
                value={jsonText}
                onChange={(e) => {
                  cancelSourceRead();
                  setError(null);
                  setJsonText(e.target.value);
                  setSelectedFileName(null);
                }}
                placeholder='متن خروجی افزونه یا ساختار JSON را در اینجا قرار دهید...'
                className="darschin-field dc-dialog-field p-3 font-mono text-xs"
              />
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
              >
                انصراف
              </button>
              <button
                id="btnProcessImportJson"
                type="button"
                disabled={isReadingSource || isProcessing || !jsonText.trim()}
                onClick={() => handleProcessImport()}
                className="px-5 py-2.5 dc-primary-action disabled:opacity-50 text-sm font-bold"
              >
                {isProcessing ? 'در حال تطبیق با چارت...' : isReadingSource ? 'در حال خواندن داده‌ها...' : 'شروع اعتبارسنجی و تطبیق دروس'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
