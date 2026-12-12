import { Router, type Request, type Response, type NextFunction } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireTeacherPermission } from '../../middlewares/rbac.middleware.js';
import { bulkAttendanceSchema } from './attendance.schema.js';
import { submitBulkAttendance } from './attendance.service.js';
import { AppError } from '../../utils/app-error.js';

export const attendanceRouter = Router();

attendanceRouter.post(
  '/bulk',
  authenticate,
  requireTeacherPermission('canTakeAttendance'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = bulkAttendanceSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
      }

      const data = await submitBulkAttendance(parsed.data, req.user!.id);
      res.status(200).json({
        success: true,
        message: 'Attendance processed successfully.',
        data,
      });
    } catch (err) {
      next(err);
    }
  },
);