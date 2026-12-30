import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { prisma } from '../../lib/prisma.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireTeacherPermission } from '../../middlewares/rbac.middleware.js';
import { AppError } from '../../utils/app-error.js';
import type { PdfTemplateType } from './exam.export.pdf.js';
import { exportExamResultExcel, exportExamResultPdf } from './exam.export.service.js';
import { importExamMarksFromSource } from './exam.import.service.js';
import {
  createExamSchema,
  importExamSheetSchema,
  publishExamSchema,
  submitMarksSchema,
} from './exam.schema.js';
import {
  createExam,
  getExamResults,
  publishExam,
  submitExamMarks,
} from './exam.service.js';


export const examRouter = Router();

const sheetUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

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

examRouter.post(
  '/:id/import-sheet',
  authenticate,
  requireTeacherPermission('canManageResults'),
  sheetUpload.single('file'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const examId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const hasFile = Boolean(req.file);

      let parsedBody: { googleSheetUrl?: string; sheetName?: string; batchId?: string } = {};
      if (!hasFile) {
        const parsed = importExamSheetSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
        }
        if (!parsed.data.googleSheetUrl) {
          throw new AppError(400, 'Either an uploaded .xlsx/.csv file or googleSheetUrl is required.');
        }
        parsedBody = parsed.data;
      } else {
        parsedBody = {
          sheetName:
            typeof req.body?.sheetName === 'string' && req.body.sheetName.trim()
              ? req.body.sheetName.trim()
              : undefined,
          batchId:
            typeof req.body?.batchId === 'string' && req.body.batchId.trim()
              ? req.body.batchId.trim()
              : undefined,
        };
      }

      const data = await importExamMarksFromSource(examId, {
        fileBuffer: req.file?.buffer,
        googleSheetUrl: parsedBody.googleSheetUrl,
        sheetName: parsedBody.sheetName,
        batchId: parsedBody.batchId,
      });

      res.status(200).json({
        success: true,
        message: 'Exam marks imported and results recalculated.',
        data,
      });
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

examRouter.get(
  '/:id/export/excel',
  authenticate,
  requireTeacherPermission('canManageResults'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const examId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const batchId = typeof req.query.batchId === 'string' ? req.query.batchId : undefined;
      const buffer = await exportExamResultExcel(examId, batchId);

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="exam-result-${examId}.xlsx"`,
      );
      res.status(200).send(buffer);
    } catch (err) {
      next(err);
    }
  },
);

examRouter.get(
  '/:id/export/pdf',
  authenticate,
  requireTeacherPermission('canManageResults'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const examId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const rawTemplate = req.query.template === 'marksheet' ? 'marksheet' : 'tabulation';
      const template: PdfTemplateType = rawTemplate;
      const batchId = typeof req.query.batchId === 'string' ? req.query.batchId : undefined;
      const studentId =
        typeof req.query.studentId === 'string' ? req.query.studentId : undefined;

      const buffer = await exportExamResultPdf(examId, { template, batchId, studentId });

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="exam-${template}-${examId}.pdf"`,
      );
      res.status(200).send(buffer);
    } catch (err) {
      next(err);
    }
  },
);


examRouter.get(
  '/',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const classId = typeof req.query.classId === 'string' ? req.query.classId : undefined;
      const sessionId = typeof req.query.sessionId === 'string' ? req.query.sessionId : undefined;

      const exams = await prisma.exam.findMany({
        where: {
          ...(classId ? { classId } : {}),
          ...(sessionId ? { sessionId } : {}),
        },
        include: {
          class: { select: { id: true, nameBn: true, nameEn: true } },
          session: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.status(200).json({ success: true, data: exams });
    } catch (err) {
      next(err);
    }
  },
);