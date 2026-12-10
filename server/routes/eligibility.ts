// ============================================================================
// DARSCHYN (درس‌چین) - Course Eligibility Evaluation & Recommendations Routes
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/database';
import { authenticate, AuthenticatedRequest } from '../middleware/auth';
import { buildStudentEvaluation } from '../utils/student-evaluation';

export const eligibilityRouter = Router();

// Academic profiles and student evaluations are private, never cache them.
eligibilityRouter.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

const evaluateInputSchema = z.object({
  // Keep the current optional payload shape for existing mobile/web clients.
  plannedCourseIds: z.array(z.string().trim().min(1).max(120)).max(100).optional(),
});

// Evaluate student eligibility for current offerings
eligibilityRouter.post('/evaluate', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const input = evaluateInputSchema.safeParse(req.body);
    if (!input.success) {
      return res.status(400).json({ success: false, error: 'درخواست ارزیابی دروس معتبر نیست.' });
    }
    const userId = req.user!.id;
    const plannedCourseIds = input.data.plannedCourseIds ?? [];

    const evaluation=buildStudentEvaluation(userId,plannedCourseIds,db);
    if(evaluation.status==='missing-profile')return res.status(400).json({
      success:false,error:'پروفایل تحصیلی دانشجو هنوز تکمیل نشده است. لطفاً ابتدا اطلاعات تحصیلی خود را ثبت نمایید.',
    });
    if(evaluation.status==='ambiguous-chart'||evaluation.status==='missing-chart')return res.status(evaluation.status==='ambiguous-chart'?409:400).json({
      success:false,error:evaluation.status==='ambiguous-chart'
        ?'برای پروندهٔ شما چند چارت فعال تعریف شده است؛ ابتدا مدیر باید نسخهٔ معتبر را مشخص کند.'
        :'برای ترکیب واحد، مقطع، رشته و سال ورود شما چارت فعال و تأییدشده‌ای وجود ندارد.',
    });
    if(evaluation.status==='missing-term')return res.status(400).json({
      success:false,error:'نیمسال فعال برای پروندهٔ شما ثبت نشده است.',
    });
    if(evaluation.status!=='ready')throw Error('Unknown evaluation state');
    return res.json({success:true,data:evaluation.data});
  } catch {
    // Never return engine stack, academic record values or filesystem details.
    return res.status(500).json({ success: false, error: 'ارزیابی دروس با خطای داخلی مواجه شد.' });
  }
});
