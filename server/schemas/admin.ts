import { z } from 'zod';

export const updateRoleSchema = z.object({
  role: z.enum(['student', 'admin']),
});

export const updateAcademicSettingsSchema = z.object({
  normalMinUnits: z.union([z.string(), z.number()]).optional(),
  normalMaxUnits: z.union([z.string(), z.number()]).optional(),
  gpaBonusThreshold: z.union([z.string(), z.number()]).optional(),
  gpaBonusMaxUnits: z.union([z.string(), z.number()]).optional(),
  summerMinUnits: z.union([z.string(), z.number()]).optional(),
  summerMaxUnits: z.union([z.string(), z.number()]).optional(),
  finalSemesterMaxUnits: z.union([z.string(), z.number()]).optional(),
  finalSemesterThresholdUnits: z.union([z.string(), z.number()]).optional(),
  finalSemesterRuleEnabled: z.boolean().optional(),
});

export const overrideFinalSemesterSchema = z.object({
  isFinalSemesterOverride: z.boolean(),
  finalSemesterNotes: z.string().optional(),
});

const scopeCorrectionBase=z.object({
  targetCurriculumId:z.string().trim().min(1).max(150),
  reason:z.enum(['INITIAL_SCOPE_ERROR','VERIFIED_AFFILIATION_CORRECTION']),
});
export const correctStudentScopeSchema=z.discriminatedUnion('mode',[
  scopeCorrectionBase.extend({mode:z.literal('preview')}).strict(),
  scopeCorrectionBase.extend({mode:z.literal('apply'),expectedPlan:z.string().regex(/^[a-f0-9]{64}$/)}).strict(),
]);

export const courseEquivalenceReviewSchema=z.object({
  targetCurriculumId:z.string().trim().min(1).max(150),
  proposals:z.array(z.object({
    sourceAttemptId:z.string().trim().min(1).max(150),
    targetCourseId:z.string().trim().min(1).max(150),
  }).strict()).max(200),
}).strict();

export const recordEquivalenceReviewSchema=courseEquivalenceReviewSchema.extend({
  expectedPlan:z.string().regex(/^[a-f0-9]{64}$/),
  disposition:z.enum(['REFER_FOR_ACADEMIC_REVIEW','DECLINE_PROPOSAL']),
}).strict();

// Audit data may predate the current application; never expose raw details.
export const equivalenceAuditDetailsSchema=recordEquivalenceReviewSchema.omit({expectedPlan:true}).extend({
  sourceCurriculumId:z.string().min(1).max(150),
  sourceVersion:z.string().min(1).max(150),
  targetVersion:z.string().min(1).max(150),
  plan:z.string().regex(/^[a-f0-9]{64}$/),
  creditsGranted:z.literal(0),
}).strict();
