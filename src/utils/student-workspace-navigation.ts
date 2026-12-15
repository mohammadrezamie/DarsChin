/**
 * Student destinations are shareable deep links, not hidden local tab state.
 * Keep the parser strict: invalid parameters must never reveal an admin route.
 */
export const STUDENT_WORKSPACE_IDS = [
  'offerings', 'schedule', 'registration', 'recommendations', 'wishlist', 'passed', 'demand', 'support',
] as const;

export type StudentWorkspaceId = typeof STUDENT_WORKSPACE_IDS[number];
export type StudentRegistrationView = 'week' | 'confirmed-week' | 'courses';

export function studentRegistrationViewFromSearch(params: URLSearchParams): StudentRegistrationView | null {
  if (params.get('tab') !== 'registration') return null;
  const review = params.get('review');
  if (review === 'week' || review === 'confirmed-week') return review;
  return params.get('edit') === 'courses' ? 'courses' : null;
}

export function studentWorkspaceFromSearch(search: string): StudentWorkspaceId {
  const requested = new URLSearchParams(search).get('tab');
  return STUDENT_WORKSPACE_IDS.find(id => id === requested) ?? 'offerings';
}

export function studentWorkspaceSearch(tab: StudentWorkspaceId, currentSearch = ''): string {
  const params = new URLSearchParams(currentSearch);
  params.set('tab', tab);
  return '?' + params.toString();
}


type StudentGuideState = {
  source: 'demo' | 'workspace';
  tab: StudentWorkspaceId;
  view: StudentRegistrationView | null;
};

export function studentGuideState(pathname: string, search: string): StudentGuideState | null {
  const source = pathname === '/demo/student' ? 'demo' : pathname === '/dashboard' ? 'workspace' : null;
  if (!source) return null;
  return { source, tab: studentWorkspaceFromSearch(search), view: studentRegistrationViewFromSearch(new URLSearchParams(search)) };
}

/** History state is only a shortcut. Build a known destination, never trust a returned URL. */
export function studentGuideReturn(state: unknown, access: { demo: boolean; workspace: boolean }) {
  if (typeof state !== 'object' || state === null) return null;
  const { source, tab: requested, view } = state as Partial<StudentGuideState>;
  const pathname = source === 'demo' && access.demo ? '/demo/student'
    : source === 'workspace' && access.workspace ? '/dashboard' : null;
  const tab = STUDENT_WORKSPACE_IDS.find(id => id === requested);
  if (!pathname || !tab) return null;
  const params = new URLSearchParams({ tab });
  if (tab === 'registration') {
    if (view === 'week' || view === 'confirmed-week') params.set('review', view);
    else if (view === 'courses') params.set('edit', view);
  }
  return { tab, to: pathname + '?' + params.toString() };
}
