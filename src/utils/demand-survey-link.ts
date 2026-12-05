const surveyIdPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/;

export function demandSurveyPath(id: unknown): string | null {
  if (typeof id !== 'string' || !surveyIdPattern.test(id)) return null;
  return '/dashboard?' + new URLSearchParams({ tab:'demand', survey:id });
}

export function demandSurveyIdFromSearch(search: string): string | null {
  const params = new URLSearchParams(search);
  const tabs = params.getAll('tab');
  const ids = params.getAll('survey');
  return tabs.length === 1 && tabs[0] === 'demand' && ids.length === 1 && demandSurveyPath(ids[0])
    ? ids[0] : null;
}

export function demandSurveyPathAfterLogin(state: unknown): string | null {
  if (!state || typeof state !== 'object') return null;
  return demandSurveyPath((state as { demandSurveyId?: unknown }).demandSurveyId);
}
