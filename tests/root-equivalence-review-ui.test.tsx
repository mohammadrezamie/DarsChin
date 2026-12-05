import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {StudentEquivalencePanel,validReviewPreview,canRecordReview} from '../src/components/StudentEquivalencePanel';
const proposals=[{sourceAttemptId:'attempt-a',targetCourseId:'course-b'}];
const preview={sourceCurriculumId:'old',targetCurriculumId:'new',rows:[{...proposals[0],status:'REVIEWABLE',issues:[]}],
  unmappedAttemptIds:[],reviewableCount:1,plan:'a'.repeat(64),creditsGranted:0,requiresHumanApproval:true};
describe('Equivalence workspace review guards',()=>{
  it('binds the preview to the exact source, target and explicit mappings',()=>{
    expect(validReviewPreview(preview,'old','new',proposals)).toBe(true);
    for(const value of [null,{...preview,sourceCurriculumId:'wrong'},{...preview,targetCurriculumId:'wrong'},
      {...preview,plan:'wrong'},{...preview,creditsGranted:3},{...preview,requiresHumanApproval:false},
      {...preview,rows:[{...preview.rows[0],targetCourseId:'wrong'}]},{...preview,reviewableCount:0},
      {...preview,rows:[{...preview.rows[0],issues:['DUPLICATE_TARGET']}]}]){
      expect(validReviewPreview(value,'old','new',proposals)).toBe(false);
    }
  });
  it('permits recording only after every explicit proposal is reviewable',()=>{
    if(!validReviewPreview(preview,'old','new',proposals))throw Error('Invalid synthetic fixture');
    expect(canRecordReview(preview)).toBe(true);
    expect(canRecordReview(null)).toBe(false);
    const blocked={...preview,rows:[{...proposals[0],status:'NEEDS_REVIEW' as const,issues:['DUPLICATE_TARGET' as const]}],reviewableCount:0};
    expect(validReviewPreview(blocked,'old','new',proposals)).toBe(true);
    expect(canRecordReview(blocked)).toBe(false);
    expect(canRecordReview({...preview,rows:[],reviewableCount:0})).toBe(false);
  });
  it('hides review recording until inspection and disables operations in demo',()=>{
    const render=(demo:boolean)=>renderToStaticMarkup(<StudentEquivalencePanel userId="synthetic" sourceId="old" studentName="Synthetic" onClose={()=>{}} demo={demo}/>);
    expect(render(false)).toContain('تازه‌سازی سوابق و تاریخچه');
    expect(render(false)).not.toContain('ثبت نتیجه بررسی');
    expect(render(true)).toContain('بررسی واقعی معادل‌سازی در دمو غیرفعال است');
    expect(render(true)).not.toContain('تازه‌سازی سوابق و تاریخچه');
  });
});
