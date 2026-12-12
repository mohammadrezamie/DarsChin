import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type SyntheticEvent } from 'react';

/** Native modal for responsive workspace navigation, not an authorization boundary. */
export function useResponsiveWorkspaceDialog(desktopWidth: number, desktopTarget: string, enabled = true) {
  const [open,setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const searchOnOpen = useRef(false);

  const close = () => {
    if (dialogRef.current?.open) dialogRef.current.close();
    setOpen(false);
  };
  const dismiss = () => {
    close();
    triggerRef.current?.focus({preventScroll:true});
  };
  const show = (focusSearch = false) => {
    if (!enabled || window.matchMedia(`(min-width: ${desktopWidth}px)`).matches) return;
    if (dialogRef.current?.open) {
      if (focusSearch) dialogRef.current.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
      return;
    }
    // Never stack navigation over another active modal or a modal form.
    if (document.querySelector('dialog:modal, [role="dialog"][aria-modal="true"]:not([hidden]), [role="alertdialog"][aria-modal="true"]:not([hidden])')) return;
    searchOnOpen.current = focusSearch;
    setOpen(true);
  };
  useEffect(() => {
    if (!open || !enabled) { if (!enabled) setOpen(false); return; }
    const dialog = dialogRef.current;
    if (!dialog) return;
    const desktop = window.matchMedia(`(min-width: ${desktopWidth}px)`);
    const focusDesktop = () => {
      const nav = document.querySelector<HTMLElement>(desktopTarget);
      const target = nav?.querySelector<HTMLElement>('[aria-current="page"]')
        ?? nav?.querySelector<HTMLElement>('button:not([disabled]), a[href], input:not([disabled])');
      target?.focus({preventScroll:true});
    };
    if (desktop.matches) {setOpen(false);focusDesktop();return;}
    const oldOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    const initial = searchOnOpen.current ? dialog.querySelector<HTMLInputElement>('input[type="search"]') : null;
    (initial ?? closeRef.current)?.focus();
    const onDesktop = () => {
      if (!desktop.matches) return;
      if (dialog.open) dialog.close();
      setOpen(false);
      focusDesktop();
    };
    desktop.addEventListener('change',onDesktop);
    return () => {
      desktop.removeEventListener('change',onDesktop);
      if (dialog.open) dialog.close();
      document.body.style.overflow = oldOverflow;
    };
  },[open,enabled,desktopWidth,desktopTarget]);

  const onCancel = (event:SyntheticEvent<HTMLDialogElement>) => {event.preventDefault();dismiss();};
  const onClick = (event:MouseEvent<HTMLDialogElement>) => {if(event.target===event.currentTarget)dismiss();};
  const onKeyDown = (event:KeyboardEvent<HTMLDialogElement>) => {
    if(event.key!=='Tab')return;
    const controls=Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])'))
      .filter(el=>el.tabIndex>=0&&el.getClientRects().length>0);
    if(!controls.length)return;
    const first=controls[0],last=controls[controls.length-1];
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  };
  return {open,show,close,dismiss,dialogRef,triggerRef,closeRef,onCancel,onClick,onKeyDown};
}
