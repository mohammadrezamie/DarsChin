import { describe, expect, it } from 'vitest';
import { demandSurveyIdFromSearch, demandSurveyPath, demandSurveyPathAfterLogin } from '../src/utils/demand-survey-link';

describe('student demand invitation routing', () => {
  const id='demand-79ecbdad-7b6f-4dc9-8573-80934087cf16';

  it('round-trips only the bounded survey ID on the demand tab', () => {
    const path=demandSurveyPath(id);
    expect(path).toBe('/dashboard?tab=demand&survey='+id);
    expect(demandSurveyIdFromSearch(path!.split('?')[1])).toBe(id);
    expect(demandSurveyPathAfterLogin({demandSurveyId:id})).toBe(path);
  });

  it('ignores malformed and ambiguous invitations', () => {
    for(const search of ['','?tab=planner&survey=x','?tab=demand','?tab=demand&survey=x&survey=y',
      '?tab=demand&tab=planner&survey=x','?tab=demand&survey=%2F%2Fexample.invalid','?tab=demand&survey=x%26tab%3Dadmin']) {
      expect(demandSurveyIdFromSearch(search)).toBeNull();
    }
  });

  it('never follows arbitrary history-state paths', () => {
    for(const state of [null,{redirect:'/admin'},{demandSurveyId:{id}},{demandSurveyId:'/admin'},
      {demandSurveyId:'https://example.invalid'},{demandSurveyId:'a'.repeat(121)}]) {
      expect(demandSurveyPathAfterLogin(state)).toBeNull();
    }
  });
});
