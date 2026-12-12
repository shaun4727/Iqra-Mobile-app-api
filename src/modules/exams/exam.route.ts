import { Router, type Request, type Response, type NextFunction } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireTeacherPermission } from '../../middlewares/rbac.middleware.js';
import {
  createExamSchema,
  publishExamSchema,
  submitMarksSchema,
} from './exam.schema.js';
import {
  createExam,
  getExamResults,
  publishExam,
  submitExamMarks,
} from './exam.service.js';
import { AppError } from '../../utils/app-error.js';

export const examRouter = Router();

examRouter.post(
  '/',
  authenticate,
  requireTeacherPermission('canManageResults'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createExamSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
      }

      const data = await createExam(parsed.data, req.user!.id);
      res.status(201).json({ success: true, message: 'Exam created.', data });
    } catch (err) {
      next(err);
    }
  },
);

examRouter.post(
  '/:id/marks',
  authenticate,
  requireTeacherPermission('canManageResults'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = submitMarksSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
      }

      const examId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const data = await submitExamMarks(examId, parsed.data, req.user!.id);
      res.status(200).json({ success: true, message: 'Marks saved and results updated.', data });
    } catch (err) {
      next(err);
    }
  },
);

examRouter.patch(
  '/:id/publish',
  authenticate,
  requireTeacherPermission('canManageResults'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = publishExamSchema.safeParse(req.body ?? { isPublished: true });
      if (!parsed.success) {
        throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
      }

      const examId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const data = await publishExam(examId, parsed.data);
      res.status(200).json({
        success: true,
        message: parsed.data.isPublished ? 'Exam results published.' : 'Exam results unpublished.',
        data,
      });
    } catch (err) {
      next(err);
    }
  },
);

examRouter.get(
  '/:id/results',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const examId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const data = await getExamResults(examId, { id: req.user!.id, role: req.user!.role });
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);