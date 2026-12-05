import React from 'react';
import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {StudentScopeCorrectionPanel,correctionTargets,validCorrectionPreview} from '../src/components/StudentScopeCorrectionPanel';
import type {Curriculum,StudentAcademicProfile} from '../src/types';
const source:Curriculum={id:'old',universityId:'u',campusId:'c',degreeLevelId:'d',majorId:'m',entryYearId:'y',
  name:'Old',version:'v1',status:'archived',createdAt:'2026-01-01'};
const target:Curriculum={...source,id:'new',entryYearId:'y2',version:'v2',status:'active'};
const profile:StudentAcademicProfile={userId:'synthetic',universityId:'u',campusId:'c',degreeLevelId:'d',majorId:'m',entryYearId:'y',
  curriculumId:'old',isTrackSelected:false,desiredTrackIds:[],updatedAt:'2026-01-01'};
const preview={from:{...profile},to:{...target,curriculumId:target.id},blockers:{courseAttempts:0,plans:0,demandResponses:0,studentNumber:false},
  allowed:true,plan:'a'.repeat(64),clearsTrackAndPolicy:true};
describe('Reviewed scope correction UI safety',()=>{
  it('only offers unique active destinations outside the original scope',()=>{
    expect(correctionTargets(profile,[source,target,{...target,id:'same',entryYearId:'y'},{...target,id:'draft',status:'draft'}])).toEqual([target]);
    expect(correctionTargets(profile,[target,{...target,id:'ambiguous'}])).toEqual([]);
  });
  it('validates both ends of a preview and rejects contradictory or malformed blockers',()=>{
    expect(validCorrectionPreview(preview,profile,target)).toBe(true);
    for(const value of [null,{...preview,from:{...profile,curriculumId:'other'}},{...preview,to:{...preview.to,entryYearId:'wrong'}},
      {...preview,to:{...preview.to,version:'wrong'}},{...preview,allowed:false},{...preview,plan:'invalid'},
      {...preview,blockers:{...preview.blockers,plans:1}},{...preview,blockers:{...preview.blockers,courseAttempts:-1}}]){
      expect(validCorrectionPreview(value,profile,target)).toBe(false);
    }
    expect(validCorrectionPreview({...preview,allowed:false,blockers:{...preview.blockers,plans:1}},profile,target)).toBe(true);
  });
  it('does not expose final confirmation before a review or any mutation in demo',()=>{
    const render=(demo:boolean)=>renderToStaticMarkup(<StudentScopeCorrectionPanel profile={profile} studentName="Synthetic"
      onClose={()=>{}} onCorrected={()=>{}} demo={demo}/>);
    expect(render(false)).toContain('دریافت پیش‌نمایش اصلاح');
    expect(render(false)).not.toContain('تأیید نهایی اصلاح پرونده');
    expect(render(true)).not.toContain('دریافت پیش‌نمایش اصلاح');
    expect(render(true)).toContain('اصلاح پرونده در دمو انجام نمی‌شود');
  });
});
