/** Opaque version protocol shared by student dashboard mutation paths. */
import type { ApiResponse } from '../types';

export const PLAN_VERSION_HEADER = 'X-Student-Plan-Version';
export function readPlanVersion(value: unknown): string | null {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) ? value : null;
}
export const PLAN_OPERATION_HEADER = 'X-Student-Plan-Operation';
export function createPlanOperationId(version: string | null): string | null {
  if (!version) return null;
  try {
    return Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)),
      byte => byte.toString(16).padStart(2, '0')).join('');
  } catch { return null; }
}
export function planVersionOptions(version: string | null, operationId: string | null = null): Pick<RequestInit, 'headers'> {
  if (!version) return {};
  return { headers: { [PLAN_VERSION_HEADER]: version,
    ...(operationId ? { [PLAN_OPERATION_HEADER]: operationId } : {}) } };
}
export type PendingPlanOperation = Readonly<{ userId: string; termId: string; operationId: string }>;
export function receiptObservation(value: unknown, pending: PendingPlanOperation): 'observed' | 'missing' | 'unavailable' {
  if (!value || typeof value !== 'object') return 'unavailable';
  const data = value as Record<string, unknown>;
  if (data.operationId !== pending.operationId || data.termId !== pending.termId) return 'unavailable';
  if (data.status === 'missing') return 'missing';
  return data.status === 'observed' && readPlanVersion(data.planVersion) ? 'observed' : 'unavailable';
}
export function planMutationOutcome(response: ApiResponse<unknown>, expected: string | null): 'accepted' | 'rejected' | 'reload' {
  if (response.code === 'PLAN_VERSION_CONFLICT' || response.code === 'PLAN_WRITE_UNCONFIRMED' ||
      response.code === 'PLAN_OPERATION_RECORDED' || response.code === 'PLAN_OPERATION_MISMATCH') return 'reload';
  if (response.success !== true) return response.success === false ? 'rejected' : 'reload';
  // Once guarded, never silently downgrade to an unversioned response.
  if ((expected !== null || response.planVersion !== undefined) && readPlanVersion(response.planVersion) === null) return 'reload';
  return 'accepted';
}
