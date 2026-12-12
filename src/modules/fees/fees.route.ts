import { Router, type Request, type Response, type NextFunction } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireTeacherPermission } from '../../middlewares/rbac.middleware.js';
import { createPaymentSchema, listInvoicesQuerySchema } from './fees.schema.js';
import { collectFeePayment, listFeeInvoices } from './fees.service.js';
import { AppError } from '../../utils/app-error.js';
import { z } from 'zod';
import { requireRole } from '../../middlewares/rbac.middleware.js';
import { UserRole } from '../../generated/prisma/enums.js';
import { generateMonthlyDuesForMonth } from './monthly-dues.service.js';

export const feesRouter = Router();

feesRouter.get('/invoices', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = listInvoicesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError(400, 'Invalid query parameters', parsed.error.flatten().fieldErrors);
    }

    const data = await listFeeInvoices(parsed.data, {
      id: req.user!.id,
      role: req.user!.role,
    });

    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

feesRouter.post(
  '/payments',
  authenticate,
  requireTeacherPermission('canCollectFee'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createPaymentSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
      }

      const data = await collectFeePayment(parsed.data, req.user!.id);
      res.status(201).json({
        success: true,
        message: 'Fee payment recorded successfully.',
        data,
      });
    } catch (err) {
      next(err);
    }
  },
);



const generateMonthlySchema = z.object({
  billingMonth: z
    .string()
    .trim()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Billing month must be in YYYY-MM format')
    .optional(),
});

feesRouter.post(
  '/invoices/generate-monthly',
  authenticate,
  requireRole(UserRole.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = generateMonthlySchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
      }

      const result = await generateMonthlyDuesForMonth(parsed.data.billingMonth);
      res.status(200).json({
        success: true,
        message: 'Monthly dues generation completed.',
        data: result,
      });
    } catch (err) {
      next(err);
    }
  },
);