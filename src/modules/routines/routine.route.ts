import { Router, type Request, type Response, type NextFunction } from 'express';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/rbac.middleware.js';
import { UserRole } from '../../generated/prisma/enums.js';
import { createRoutineSchema, updateRoutineSchema } from './routine.schema.js';
import {
  createRoutine,
  deleteRoutine,
  listRoutinesForUser,
  updateRoutine,
} from './routine.service.js';
import { AppError } from '../../utils/app-error.js';

export const routineRouter = Router();

routineRouter.get(
  '/',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filters = {
        sessionId: typeof req.query.sessionId === 'string' ? req.query.sessionId : undefined,
        classId: typeof req.query.classId === 'string' ? req.query.classId : undefined,
        batchId: typeof req.query.batchId === 'string' ? req.query.batchId : undefined,
        teacherId: typeof req.query.teacherId === 'string' ? req.query.teacherId : undefined,
        dayOfWeek: typeof req.query.dayOfWeek === 'string' ? req.query.dayOfWeek : undefined,
      };

      const data = await listRoutinesForUser(
        { id: req.user!.id, role: req.user!.role },
        filters,
      );
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

routineRouter.post(
  '/',
  authenticate,
  requireRole(UserRole.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createRoutineSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
      }

      const data = await createRoutine(parsed.data);
      res.status(201).json({ success: true, message: 'Routine created.', data });
    } catch (err) {
      next(err);
    }
  },
);

routineRouter.patch(
  '/:id',
  authenticate,
  requireRole(UserRole.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateRoutineSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
      }

      const routineId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const data = await updateRoutine(routineId, parsed.data);
      res.status(200).json({ success: true, message: 'Routine updated.', data });
    } catch (err) {
      next(err);
    }
  },
);

routineRouter.delete(
  '/:id',
  authenticate,
  requireRole(UserRole.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const routineId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const data = await deleteRoutine(routineId);
      res.status(200).json({ success: true, message: 'Routine deleted.', data });
    } catch (err) {
      next(err);
    }
  },
);