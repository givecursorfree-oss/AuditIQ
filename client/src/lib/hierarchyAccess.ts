/**
 * MKD hierarchy codes → allowed nav path prefixes.
 * Restricted tracks (HR / Accounts / Office). Audit Managers get denied-path gates.
 */
import { AUDIT_MANAGER_DENIED_PATHS } from './gradeCapabilities';
import type { User } from '@/types';

const HIERARCHY_ALLOWED_PATHS: Record<string, string[]> = {
  HR_MANAGER: ['/', '/attendance', '/leave-stipend', '/messages', '/employees', '/timesheets', '/time-tracker', '/clients', '/engagements'],
  ACCOUNTS_MANAGER: ['/', '/billing', '/time-tracker', '/attendance', '/messages', '/claims'],
  SENIOR_OFFICE_ADMIN: ['/', '/documents', '/messages', '/clients', '/attendance'],
  OFFICE_EXECUTIVE: ['/', '/documents', '/messages', '/attendance'],
};

/** Office staff can record attendance but have no audit tasks, stopwatch or staff status API. */
export function isOfficeTrack(user: User | null | undefined): boolean {
  const code = user?.hierarchyLevel?.code;
  return user?.role !== 'Partner' && user?.role !== 'Admin' &&
    (code === 'SENIOR_OFFICE_ADMIN' || code === 'OFFICE_EXECUTIVE');
}

function normalizePath(pathname: string): string {
  const path = pathname.replace(/\/$/, '') || '/';
  if (path.startsWith('/engagements/')) return '/engagements';
  if (path.startsWith('/requests/')) return '/requests';
  if (path.startsWith('/client/')) return path.split('/').slice(0, 3).join('/') || '/client/dashboard';
  return path;
}

function deniedByAuditManagerGrade(user: User, path: string): boolean {
  if (user.hierarchyLevel?.code !== 'AUDIT_MANAGER') return false;
  return AUDIT_MANAGER_DENIED_PATHS.some(
    (prefix) => path === prefix || path.startsWith(prefix + '/')
  );
}

/** Returns false when hierarchy scope blocks this route. */
export function passesHierarchyRouteGate(
  user: User | null | undefined,
  pathname: string,
  search = ''
): boolean {
  if (!user || user.role === 'Client') return true;
  const path = normalizePath(pathname);
  if (deniedByAuditManagerGrade(user, path)) return false;

  if (!user.hierarchyLevel?.code) return true;
  const allowed = HIERARCHY_ALLOWED_PATHS[user.hierarchyLevel.code];
  if (!allowed) return true;

  const tab = new URLSearchParams(search).get('tab');

  if (path === '/leave-stipend') {
    if (user.hierarchyLevel.code === 'HR_MANAGER') return true;
    return false;
  }

  void tab;
  return allowed.some((prefix) => path === prefix || path.startsWith(prefix + '/'));
}

export function passesHierarchyNavGate(user: User | null | undefined, itemPath: string): boolean {
  if (!user || user.role === 'Client') return true;
  const path = itemPath.replace(/\/$/, '') || '/';
  if (deniedByAuditManagerGrade(user, path)) return false;

  if (!user.hierarchyLevel?.code) return true;
  const allowed = HIERARCHY_ALLOWED_PATHS[user.hierarchyLevel.code];
  if (!allowed) return true;
  return allowed.some((prefix) => path === prefix || path.startsWith(prefix + '/'));
}
