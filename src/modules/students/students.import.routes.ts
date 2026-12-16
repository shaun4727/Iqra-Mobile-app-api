// src/modules/students/students.import.routes.ts
import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireTeacherPermission } from '../../middlewares/rbac.middleware.js';
import { AppError } from '../../utils/app-error.js';
import { importStudentsCsvSchema } from './students.import.schema.js';
import { importStudentsFromCsv } from './students.import.service.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

export const studentImportRouter = Router();

studentImportRouter.post(
  '/import-csv',
  authenticate,
  requireTeacherPermission('canCollectFee'),
  upload.single('file'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file) {
        throw new AppError(400, 'CSV file is required under field name "file".');
      }

      const parsed = importStudentsCsvSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
      }

      const data = await importStudentsFromCsv(req.file.buffer, parsed.data);
      res.status(201).json({
        success: true,
        message: `Imported ${data.importedCount} of ${data.totalRows} student row(s).`,
        data,
      });
    } catch (err) {
      next(err);
    }
  },
);