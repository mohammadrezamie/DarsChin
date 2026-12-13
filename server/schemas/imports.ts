import { z } from 'zod';
import {isImportOperationId} from '../../src/domain/import-operation';

export const processImportSchema = z.object({
  // Extension sends a structured JSON object; manual CSV/TSV is a string.
  // Both must be accepted and validated before attempting reconciliation.
  payload: z.union([
    // Trimming is only a blank-input check. A leading tab can be an
    // empty course-code cell, not whitespace surrounding the document.
    z.string().max(1_900_000).refine(raw => raw.trim().length > 0),
    z.array(z.unknown()).min(1).max(2000),
    z.record(z.string(), z.unknown()),
  ]),
  termId: z.string().optional(),
  campusId: z.string().optional(),
  requestId: z.string().refine(isImportOperationId).optional(),
});

export const reviewImportRecordSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('CONFIRM_MATCH'),
    courseId: z.string().min(1).max(128),
    reason: z.string().trim().min(10).max(500),
  }).strict(),
  z.object({
    action: z.literal('REJECT_MATCH'),
    reason: z.string().trim().min(10).max(500),
  }).strict(),
]);
