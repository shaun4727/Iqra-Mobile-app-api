import { Router, type Request, type Response, type NextFunction } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireTeacherPermission } from '../../middlewares/rbac.middleware.js';
import { sendTargetedSmsSchema } from './sms.schema.js';
import { listSmsLogs, sendTargetedSms } from './sms.service.js';
import { AppError } from '../../utils/app-error.js';

export const smsRouter = Router();

smsRouter.post(
  '/send',
  authenticate,
  requireTeacherPermission('canSendSms'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = sendTargetedSmsSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
      }

      const data = await sendTargetedSms(parsed.data, req.user!.id);
      res.status(200).json({
        success: true,
        message: 'Targeted SMS batch processed.',
        data,
      });
    } catch (err) {
      next(err);
    }
  },
);

smsRouter.get(
  '/logs',
  authenticate,
  requireTeacherPermission('canSendSms'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const limitNum =
        typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : undefined;

      const data = await listSmsLogs({
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        phone: typeof req.query.phone === 'string' ? req.query.phone : undefined,
        limit: Number.isFinite(limitNum) ? limitNum : undefined,
      });

      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);