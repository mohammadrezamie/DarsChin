/** Opaque version protocol shared by student dashboard mutation paths. */
import type { ApiResponse } from '../types';

export const PLAN_VERSION_HEADER = 'X-Student-Plan-Version';
export function readPlanVersion(value: unknown): string | null {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) ? value : null;
}
export function planVersionOptions(version: string | null): Pick<RequestInit, 'headers'> {
  return version ? { headers: { [PLAN_VERSION_HEADER]: version } } : {};
}
export function planMutationOutcome(response: ApiResponse<unknown>, expected: string | null): 'accepted' | 'rejected' | 'reload' {
  if (response.code === 'PLAN_VERSION_CONFLICT' || response.code === 'PLAN_WRITE_UNCONFIRMED') return 'reload';
  if (response.success !== true) return response.success === false ? 'rejected' : 'reload';
  // Once guarded, never silently downgrade to an unversioned response.
  if ((expected !== null || response.planVersion !== undefined) && readPlanVersion(response.planVersion) === null) return 'reload';
  return 'accepted';
}
