import type {PointerEvent} from 'react';

/** Ephemeral element-local motion; never observe form inputs, global pointer
 * events, accounts, coordinates outside the element, storage or network. */
export function studentPointerPosition(x:number,y:number,width:number,height:number){
  const valid=[x,y,width,height].every(Number.isFinite)&&width>0&&height>0;
  const clamp=(n:number)=>Math.min(1,Math.max(0,n));
  const nx=valid?clamp(x/width):.5,ny=valid?clamp(y/height):.5;
  return {x:nx*100,y:ny*100,dx:(nx-.5)*8,dy:(ny-.5)*8};
}
export function clearStudentPointer<T extends HTMLElement>(event:PointerEvent<T>){
  const el=event.currentTarget;
  for(const name of ['--vc-pointer-x','--vc-pointer-y','--vc-pointer-dx','--vc-pointer-dy'])el.style.removeProperty(name);
  el.removeAttribute('data-pointer-active');
}
export function moveStudentPointer<T extends HTMLElement>(event:PointerEvent<T>){
  if(event.pointerType!=='mouse'||!window.matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)').matches){
    clearStudentPointer(event);return;
  }
  const el=event.currentTarget,rect=el.getBoundingClientRect();
  const p=studentPointerPosition(event.clientX-rect.left,event.clientY-rect.top,rect.width,rect.height);
  el.style.setProperty('--vc-pointer-x',p.x+'%');el.style.setProperty('--vc-pointer-y',p.y+'%');
  el.style.setProperty('--vc-pointer-dx',p.dx+'px');el.style.setProperty('--vc-pointer-dy',p.dy+'px');
  el.setAttribute('data-pointer-active','true');
}
export const studentPointerHandlers={onPointerMove:moveStudentPointer,onPointerLeave:clearStudentPointer,onPointerCancel:clearStudentPointer};
