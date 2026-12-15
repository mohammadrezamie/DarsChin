import {workspaceTone} from '../domain/workspace-tone';
import {vahedchiLandingPreview,vahedchiProduct} from '../brand/vahedchi-preview';
import React, { useLayoutEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, MoreHorizontal } from 'lucide-react';
import {studentDockItems} from './student-workspace-items';
import type {StudentWorkspaceId} from '../utils/student-workspace-navigation';

export type StudentDestination = StudentWorkspaceId;

interface Props {
  active: StudentDestination;
  demandAvailable: boolean;
  onSelect: (destination: StudentDestination) => void;
}

/**
 * Compact, thumb-reachable navigation on small devices. Only three frequently
 * used workspaces are permanent; the secondary destinations are still
 * discoverable by a labelled, keyboard-accessible sheet.
 */
export const StudentMobileDock: React.FC<Props> = ({ active, demandAvailable, onSelect }) => {
  const [expanded, setExpanded] = useState(false);
  const moreRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const outsidePress = useRef(false);
  const sheetId=useId();
  const {primary,secondary}=studentDockItems(vahedchiProduct);
  const secondaryItem=secondary.find(item=>item.id===active);
  const activeSecondary = Boolean(secondaryItem);

  const closeSheet=()=>{
    sheetRef.current?.close();
    outsidePress.current=false;
    setExpanded(false);
  };
  const outside=(event:React.PointerEvent<HTMLDialogElement>|React.MouseEvent<HTMLDialogElement>)=>{
    if(event.target!==event.currentTarget)return false;
    const rect=event.currentTarget.getBoundingClientRect();
    return event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom;
  };
  useLayoutEffect(()=>{
    if(!expanded)return;
    const dialog=sheetRef.current;
    if(!dialog)return;
    const desktop=window.matchMedia('(min-width: 768px)');
    const desktopNav=()=>document.querySelector<HTMLElement>('.dc-workspace-nav[aria-label="بخش‌های میز کار دانشجو"]');
    const onResize=()=>{
      const nav=desktopNav();
      if(!desktop.matches&&(!nav||getComputedStyle(nav).display==='none'))return;
      dialog.close();outsidePress.current=false;setExpanded(false);
      const selected=nav?.querySelector<HTMLButtonElement>('button[aria-current="page"]:not([disabled])')??nav?.querySelector<HTMLButtonElement>('button:not([disabled])');
      selected?.focus({preventScroll:true});
    };
    if(desktop.matches){onResize();return;}
    // Native modal owns the top layer, Escape, inert background and focus.
    // Repeated layout effects in StrictMode must not reopen an existing modal.
    if(!dialog.open){dialog.showModal();closeRef.current?.focus({preventScroll:true});}
    desktop.addEventListener('change',onResize);
    window.addEventListener('resize',onResize);
    const nav=desktopNav(),observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(onResize);
    if(nav)observer?.observe(nav);
    return()=>{
      desktop.removeEventListener('change',onResize);
      window.removeEventListener('resize',onResize);
      observer?.disconnect();
    };
  },[expanded]);

  const openSheet=()=>{
    if(window.matchMedia('(min-width: 768px)').matches)return;
    // Safari pointer activation need not focus buttons; explicitly establish
    // the invoker before showModal so native dismissal returns there.
    moreRef.current?.focus({preventScroll:true});
    outsidePress.current=false;
    setExpanded(true);
  };
  const navigate = (destination: StudentDestination) => {
    closeSheet();
    onSelect(destination);
  };

  return () => {
      document.body.style.overflow = oldOverflow;
      window.removeEventListener('keydown', onKeyDown);
      desktop.removeEventListener('change',onResize);
      window.removeEventListener('resize',onResize);
      if(closeReason.current==='desktop'){
        const nav=document.querySelector<HTMLElement>('.dc-workspace-nav[aria-label="بخش‌های میز کار دانشجو"]');
        const selected=nav?.querySelector<HTMLButtonElement>('button[aria-current="page"]:not([disabled])')??nav?.querySelector<HTMLButtonElement>('button:not([disabled])');
        selected?.focus({preventScroll:true});
      }else if(closeReason.current==='dismiss'&&previousFocusRef.current?.isConnected) previousFocusRef.current.focus({ preventScroll: true });
    };
  }, [expanded]);

  const navigate = (destination: StudentDestination) => {
    closeReason.current='navigate';
    setExpanded(false);
    onSelect(destination);
  };

  return (
    <>
      <nav aria-label="دسترسی سریع میز کار دانشجو" className="dc-student-dock fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 shadow-[0_-12px_35px_-24px_rgba(15,23,42,0.5)] backdrop-blur-xl dark:border-slate-700 dark:bg-slate-900/95 md:hidden print:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
        <div className="mx-auto grid max-w-lg grid-cols-4 gap-1 px-2 py-1.5" dir="rtl">
          {primary.map(item => {
            const Icon = item.icon;
            const selected = active === item.id;
            return (
              <button key={item.id} type="button" aria-current={selected ? 'page' : undefined}
                onClick={() => navigate(item.id)}
                data-tone={workspaceTone(item.id)} className={`dc-workspace-tab flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-bold leading-5 transition-colors focus-visible:ring-2 focus-visible:ring-teal-600 ${selected ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/65 dark:text-teal-200' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
                <span className="dc-workspace-icon" data-tone={workspaceTone(item.id)}><Icon aria-hidden="true" className="h-[19px] w-[19px]" /></span>
                <span>{item.dockLabel}</span>
              </button>
            );
          })}
          <button ref={moreRef} type="button"
            aria-label="بخش‌های بیشتر میز کار"
            aria-current={(vahedchiLandingPreview||vahedchiProduct)&&activeSecondary?'page':undefined}
            aria-haspopup="dialog" aria-expanded={expanded} aria-controls={expanded?sheetId:undefined}
            onClick={openSheet}
            className={`dc-dock-more flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-bold leading-5 transition-colors focus-visible:ring-2 focus-visible:ring-teal-600 ${activeSecondary ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/65 dark:text-teal-200' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
            <MoreHorizontal aria-hidden="true" className="h-[19px] w-[19px]" />
            <span>{(vahedchiLandingPreview||vahedchiProduct)&&secondaryItem?<span className="vc-dock-current">{secondaryItem.dockLabel}</span>:'بیشتر'}</span>
          </button>
        </div>
      </nav>

      {expanded && (
        <dialog ref={sheetRef} id={sheetId} aria-label="سایر بخش‌های میز کار دانشجو" dir="rtl"
          onClose={()=>{if(!sheetRef.current?.open){outsidePress.current=false;setExpanded(false);}}}
          onPointerDown={event=>{outsidePress.current=event.isPrimary&&event.button===0&&outside(event);}}
          onPointerCancel={()=>{outsidePress.current=false;}}
          onClick={event=>{const dismiss=outsidePress.current&&outside(event);outsidePress.current=false;if(dismiss)closeSheet();}}
          className={"dc-student-native-sheet print:hidden rounded-t-[1.65rem] border border-slate-200 bg-white px-4 pt-3 shadow-2xl dark:border-slate-700 dark:bg-slate-900"+(vahedchiProduct?" vh-student-dock-sheet":"")}
          style={{paddingBottom:'calc(1rem + env(safe-area-inset-bottom, 0px))'}}>
            <div className="mx-auto mb-3 h-1 w-12 rounded-full bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">بخش‌های میز کار</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">دسترسی سریع، بدون جابه‌جایی در صفحه‌های بلند</p>
              </div>
              <button ref={closeRef} type="button" aria-label="بستن فهرست بخش‌ها"
                onClick={closeSheet}
                className="min-h-11 min-w-11 rounded-xl bg-slate-100 text-sm font-bold text-slate-700 focus-visible:ring-2 focus-visible:ring-teal-600 dark:bg-slate-800 dark:text-slate-100">
                بستن
              </button>
            </div>
            <div className="grid gap-2">
              {secondary.map(item => {
                const Icon = item.icon;
                const disabled = item.id === 'demand' && !demandAvailable && active!==item.id;
                return (
                  <button key={item.id} type="button"
                    disabled={disabled}
                    data-student-destination={item.id}
                    aria-current={active === item.id ? 'page' : undefined}
                    onClick={() => navigate(item.id)}
                    className={`flex min-h-[64px] w-full items-center gap-3 rounded-2xl border px-3 py-2 text-right transition-colors focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-55 ${active === item.id ? 'border-teal-300 bg-teal-50 dark:border-teal-800 dark:bg-teal-950/45' : 'border-slate-200 bg-slate-50 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:hover:bg-slate-800'}`}>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-teal-700 dark:bg-slate-900 dark:text-teal-300"><Icon aria-hidden="true" className="h-5 w-5" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-slate-900 dark:text-slate-100">{item.id==='demand'?'نیازسنجی ترم آینده':item.id==='recommendations'?'پیشنهاد درس':item.label}</span>
                      <span className="block text-xs leading-6 text-slate-600 dark:text-slate-400">{disabled ? 'بسته؛ منتظر اعلام مدیر گروه' : item.detail}</span>
                    </span>
                    {active === item.id && <span className="shrink-0 text-xs font-bold text-teal-800 dark:text-teal-300">فعلی</span>}
                  </button>
                );
              })}
              <Link to="/help" onClick={event=>{if(!event.defaultPrevented&&event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey)closeSheet();}}
                className="flex min-h-[64px] w-full items-center gap-3 rounded-2xl border border-teal-200 bg-teal-50 px-4 py-2 text-right text-teal-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-teal-900 dark:bg-teal-950/30 dark:text-teal-200">
                <BookOpen aria-hidden="true" className="h-5 w-5 shrink-0" />
                <span className="min-w-0"><span className="block text-sm font-extrabold">راهنمای استفاده</span><span className="block text-xs leading-6">آموزش همهٔ بخش‌ها و پاسخ سؤال‌های متداول</span></span>
              </Link>
            </div>
        </dialog>
      )}
    </>
  );
};
