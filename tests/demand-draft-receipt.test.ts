import { describe, expect, it } from 'vitest';
import { matchesDemandDraftFields, matchesNewStandaloneDraft, observeDemandDraftEdit, type StandaloneDemandDraft } from '../src/domain/demand-draft-receipt';
import type { DemandSurvey } from '../src/types';

const expected: StandaloneDemandDraft = {
  title:'Example survey',description:'Example description',targetTermId:'term-A',
  universityId:'university-A',campusId:'campus-A',degreeLevelId:'degree-A',majorId:'major-A',
  curriculumId:'chart-A',entryYearIds:['entry-A'],trackIds:[],courseIds:['course-A','course-B'],
  recommendedMinimumByCourse:{'course-A':7,'course-B':0},questions:[],
};
const receipt: DemandSurvey = {
  ...expected,id:'draft-A',status:'DRAFT',createdBy:'manager-A',
  createdAt:'2026-12-08T09:00:00Z',updatedAt:'2026-12-08T09:00:00Z',
};

describe('standalone demand creation receipt',()=>{
  it('accepts a complete standalone draft that was not in the previous list',()=>{
    expect(matchesNewStandaloneDraft(receipt,expected,new Set(['draft-before']))).toBe(true);
    expect(matchesNewStandaloneDraft(receipt,expected,new Set(['draft-A']))).toBe(false);
  });

  it('rejects confirmed shapes that carry different scope, state or fields',()=>{
    for(const mistaken of [
      {...receipt,campusId:'campus-B'}, {...receipt,entryYearIds:['entry-B']},
      {...receipt,trackIds:['track-A']}, {...receipt,multiCohortGroupId:'group-A'},
      {...receipt,status:'OPEN' as const}, {...receipt,courseIds:['course-B','course-A']},
      {...receipt,recommendedMinimumByCourse:{'course-A':7}},
      {...receipt,questions:undefined}, {...receipt,startsAt:'2026-12-08T12:00:00Z'},
    ]) expect(matchesNewStandaloneDraft(mistaken,expected,new Set())).toBe(false);
  });

  it('matches draft edits without trusting new identity or scope fields',()=>{
    expect(matchesDemandDraftFields({...receipt,universityId:'not-used'},expected)).toBe(true);
    expect(matchesDemandDraftFields({...receipt,curriculumId:'chart-B'},expected)).toBe(false);
    expect(matchesDemandDraftFields({...receipt,updatedAt:'not-a-date'},expected)).toBe(false);
  });
});


describe('observed manager draft edit',()=>{
  const edited={...expected,description:'Edited instructions',startsAt:'2026-12-10T12:05:12Z'};
  const saved={...receipt,...edited,updatedAt:'2026-12-08T09:00:02Z'};

  it('distinguishes an exact current draft from the exact previous revision',()=>{
    expect(observeDemandDraftEdit([saved],receipt,edited)).toEqual({kind:'saved',row:saved});
    expect(observeDemandDraftEdit([receipt],receipt,edited)).toEqual({kind:'unchanged'});
    expect(observeDemandDraftEdit([null,saved],receipt,edited)).toEqual({kind:'saved',row:saved});
    expect(observeDemandDraftEdit([{...receipt,questions:undefined}],
      {...receipt,questions:undefined},edited)).toEqual({kind:'unchanged'});
  });

  it.each([
    null, {}, [], [saved,saved], [{...saved,id:'another'}],
    [{...saved,campusId:'wrong'}], [{...saved,entryYearIds:['wrong']}],
    [{...saved,trackIds:['wrong']}], [{...saved,multiCohortGroupId:'group'}],
    [{...saved,createdBy:'another'}], [{...saved,createdAt:'another'}],
    [{...saved,updatedAt:'2026-12-08T08:00:00Z'}],
    [{...saved,description:'Competing update'}], [{...saved,startsAt:'2026-12-10T12:05:00Z'}],
    [{...receipt,updatedAt:saved.updatedAt}], [{...saved,status:'OPEN'}],
    [{...saved,recommendedMinimumByCourse:{'course-A':7}}],
  ].map(rows=>({rows})))('does not confirm inconsistent, stale, or ambiguous observations: $rows',({rows})=>{
    expect(observeDemandDraftEdit(rows,receipt,edited)).toEqual({kind:'unconfirmed'});
  });
});
