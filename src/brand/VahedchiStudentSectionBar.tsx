import React,{useEffect,useRef} from 'react';
import {ArrowUp,Compass} from 'lucide-react';
import type {StudentWorkspaceId} from '../utils/student-workspace-navigation';
import {studentSectionDetail} from './workspace-cockpit-model';
import {playStudentSectionMotion} from './student-section-motion';

export function VahedchiStudentSectionBar({active,label,onReturn}:{active:StudentWorkspaceId;label:string;onReturn:()=>void}){
  const accent=useRef<HTMLSpanElement>(null);
  const previous=useRef<StudentWorkspaceId|null>(null);
  useEffect(()=>{
    const changed=previous.current!==null&&previous.current!==active;
    previous.current=active;
    if(!changed||!accent.current||typeof window.matchMedia!=='function')return;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)'),forced=window.matchMedia('(forced-colors: active)');
    const animation=playStudentSectionMotion(accent.current,reduced,forced);
    if(!animation)return;
    const cancel=()=>{if(reduced.matches||forced.matches)animation.cancel();};
    reduced.addEventListener?.('change',cancel);forced.addEventListener?.('change',cancel);
    return()=>{reduced.removeEventListener?.('change',cancel);forced.removeEventListener?.('change',cancel);animation.cancel();};
  },[active]);
  return <header className="vc-student-sectionbar" data-student-section={active}>
    <span className="vc-section-symbol" aria-hidden="true"><Compass size={23}/></span>
    <div className="vc-section-heading">
      <span className="vc-section-kicker">میز کار من <span aria-hidden="true">/</span> بخش فعلی</span>
      <h2>{label}</h2><p>{studentSectionDetail(active)}</p>
      <span ref={accent} className="vc-section-accent" aria-hidden="true"/>
    </div>
    <button type="button" className="vc-section-return" onClick={onReturn}><ArrowUp size={16} aria-hidden="true"/> بازگشت به پیشخوان</button>
  </header>;
}
