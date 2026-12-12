import { Router, type Request, type Response, type NextFunction } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireTeacherPermission } from '../../middlewares/rbac.middleware.js';
import { createAdmissionSchema } from './admissions.schema.js';
import { createDigitalAdmission } from './admissions.service.js';
import { AppError } from '../../utils/app-error.js';

export const admissionsRouter = Router();

admissionsRouter.post(
  '/',
  authenticate,
  requireTeacherPermission('canCollectFee'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createAdmissionSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
      }

      const data = await createDigitalAdmission(parsed.data, req.user!.id);
      res.status(201).json({
        success: true,
        message: 'Student admitted successfully.',
        data,
      });
    } catch (err) {
      next(err);
    }
  },
);