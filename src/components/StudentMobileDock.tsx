import {workspaceTone} from '../domain/workspace-tone';
import {vahedchiLandingPreview,vahedchiProduct} from '../brand/vahedchi-preview';
import React, { useLayoutEffect, useRef, useState } from 'react';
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
  const sheetRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const releaseScrollRef = useRef<(() => void) | null>(null);
  const closeReason=useRef<'dismiss'|'navigate'|'desktop'>('dismiss');
  const {primary,secondary}=studentDockItems(vahedchiProduct);
  const secondaryItem=secondary.find(item=>item.id===active);
  const activeSecondary = Boolean(secondaryItem);

  function releaseScroll() {
    const restore = releaseScrollRef.current;
    releaseScrollRef.current = null;
    restore?.();
  }

  function closeSheet(reason: 'dismiss' | 'navigate' | 'desktop') {
    closeReason.current = reason;
    // A native close becomes observable before React commits the unmount.
    // Restore the page's scroll state before the sheet leaves the top layer.
    releaseScroll();
    // Unblock the destination before navigation tries to focus it.
    if (sheetRef.current?.open) sheetRef.current.close();
    setExpanded(false);
  }

  useLayoutEffect(() => {
    if (!expanded) return;
    const sheet = sheetRef.current;
    const desktop = window.matchMedia('(min-width: 768px)');
    if (!sheet) return;
    if (desktop.matches) { closeSheet('desktop'); return; }
    const oldOverflow = document.body.style.overflow;
    sheet.showModal();
    document.body.style.overflow = 'hidden';
    releaseScrollRef.current = () => { document.body.style.overflow = oldOverflow; };
    closeRef.current?.focus({ preventScroll: true });
    const onResize = () => {
      if (desktop.matches || window.innerWidth >= 768) closeSheet('desktop');
    };
    desktop.addEventListener('change', onResize);
    window.addEventListener('resize', onResize);
    return () => {
      releaseScroll();
      if (sheet.open) sheet.close();
      desktop.removeEventListener('change', onResize);
      window.removeEventListener('resize', onResize);
      if (closeReason.current === 'desktop') {
        const nav = document.querySelector<HTMLElement>('.dc-workspace-nav[aria-label="بخش‌های میز کار دانشجو"]');
        const selected = nav?.querySelector<HTMLButtonElement>('button[aria-current="page"]:not([disabled])') ??
          nav?.querySelector<HTMLButtonElement>('button:not([disabled])');
        selected?.focus({ preventScroll: true });
      } else if (closeReason.current === 'dismiss' && previousFocusRef.current?.isConnected) {
        previousFocusRef.current.focus({ preventScroll: true });
      }
    };
  }, [expanded]);

  const navigate = (destination: StudentDestination) => {
    if (expanded) closeSheet('navigate');
    onSelect(destination);
  };

  function wrapTab(event: React.KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== 'Tab') return;
    const stops = event.currentTarget.querySelectorAll<HTMLElement>(
      'button:not([disabled]):not([tabindex="-1"]), a[href]:not([tabindex="-1"])',
    );
    if (!stops.length) return;
    const first = stops[0], last = stops[stops.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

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
          <button type="button"
            aria-label="بخش‌های بیشتر میز کار"
            aria-current={(vahedchiLandingPreview||vahedchiProduct)&&activeSecondary?'page':undefined}
            aria-haspopup="dialog" aria-expanded={expanded}
            onClick={event => { previousFocusRef.current = event.currentTarget; closeReason.current = 'dismiss'; setExpanded(true); }}
            className={`dc-dock-more flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-bold leading-5 transition-colors focus-visible:ring-2 focus-visible:ring-teal-600 ${activeSecondary ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/65 dark:text-teal-200' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
            <MoreHorizontal aria-hidden="true" className="h-[19px] w-[19px]" />
            <span>{(vahedchiLandingPreview||vahedchiProduct)&&secondaryItem?<span className="vc-dock-current">{secondaryItem.dockLabel}</span>:'بیشتر'}</span>
          </button>
        </div>
      </nav>

      {expanded && (
        <dialog ref={sheetRef} aria-modal="true" aria-label="سایر بخش‌های میز کار دانشجو"
          className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent p-0 md:hidden print:hidden" dir="rtl"
          onKeyDown={wrapTab} onCancel={event => { event.preventDefault(); closeSheet('dismiss'); }}>
          <div aria-hidden="true" className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px]"
            onClick={() => closeSheet('dismiss')} />
          <div
            className={"absolute inset-x-0 bottom-0 mx-auto flex max-h-[min(85dvh,560px)] max-w-lg flex-col overflow-y-auto rounded-t-[1.65rem] border border-slate-200 bg-white px-4 pt-3 shadow-2xl dark:border-slate-700 dark:bg-slate-900"+(vahedchiProduct?" vh-student-dock-sheet":"")}
            style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}>
            <div className="mx-auto mb-3 h-1 w-12 rounded-full bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">بخش‌های میز کار</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">دسترسی سریع، بدون جابه‌جایی در صفحه‌های بلند</p>
              </div>
              <button ref={closeRef} type="button" aria-label="بستن فهرست بخش‌ها"
                onClick={() => closeSheet('dismiss')}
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
              <Link to="/help" onClick={() => closeSheet('navigate')}
                className="flex min-h-[64px] w-full items-center gap-3 rounded-2xl border border-teal-200 bg-teal-50 px-4 py-2 text-right text-teal-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-teal-900 dark:bg-teal-950/30 dark:text-teal-200">
                <BookOpen aria-hidden="true" className="h-5 w-5 shrink-0" />
                <span className="min-w-0"><span className="block text-sm font-extrabold">راهنمای استفاده</span><span className="block text-xs leading-6">آموزش همهٔ بخش‌ها و پاسخ سؤال‌های متداول</span></span>
              </Link>
            </div>
          </div>
        </dialog>
      )}
    </>
  );
};
