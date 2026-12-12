import { Router, type Request, type Response, type NextFunction } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/rbac.middleware.js';
import { UserRole } from '../../generated/prisma/enums.js';
import { getAdminDashboardSummary } from './dashboard.service.js';

export const dashboardRouter = Router();

dashboardRouter.get(
  '/summary',
  authenticate,
  requireRole(UserRole.ADMIN),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await getAdminDashboardSummary();
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);