import React from 'react';
import {semesterStages,studentTools} from './public-student-journey';
import './public-journey.css';

/** A product map, not a fictional student record, and not a second planner. */
export function SemesterJourneyBoard(){
 return <figure className="vh-term-board" data-semester-journey="workflow">
  <figcaption className="vh-term-board-title">از چارت تا انتخاب واحد</figcaption>
  <ol className="vh-term-sequence" role="list">
   {semesterStages.map(({id,title,icon:Icon},i)=><li className="vh-term-sheet" key={id} data-semester-stage={id}>
    <span className="vh-term-symbol"><Icon size={24} aria-hidden="true"/></span>
    <span className="vh-term-sheet-copy"><strong>{title}</strong><small>{studentTools.filter(tool=>tool.stage===id).map(tool=>tool.title).join(' · ')}</small></span>
    <b aria-hidden="true">{(i+1).toLocaleString('fa-IR')}</b>
   </li>)}
  </ol>
  <p className="vh-term-board-note">مسیر برنامه‌ریزی؛ بدون نمایش اطلاعات یا نتیجهٔ واقعی دانشجو.</p>
 </figure>;
}
