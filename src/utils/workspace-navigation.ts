/** Shared presentation model; server and route guards remain authoritative. */
export type WorkspaceNavItem = {
  id: 'student' | 'admin' | 'help';
  path: '/dashboard' | '/admin' | '/help';
  label: string;
};

const student: WorkspaceNavItem = { id: 'student', path: '/dashboard', label: 'میز کار دانشجو' };
const admin: WorkspaceNavItem = { id: 'admin', path: '/admin', label: 'پنل مدیریت' };
const help: WorkspaceNavItem = { id: 'help', path: '/help', label: 'راهنمای استفاده' };

export function workspaceNavigation(canManage: boolean): WorkspaceNavItem[] {
  return canManage ? [student, admin, help] : [student, help];
}

export function workspaceRouteIsCurrent(pathname: string, item: WorkspaceNavItem): boolean {
  return pathname === item.path || pathname === item.path + '/';
}
