import { Router, type Request, type Response, type NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../../lib/prisma.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/rbac.middleware.js';
import { UserRole } from '../../generated/prisma/enums.js';
import { AppError } from '../../utils/app-error.js';
import {
  createTeacherSchema,
  updateTeacherPermissionsSchema,
  updateTeacherSchema,
} from './teachers.schema.js';

export const teachersRouter = Router();

teachersRouter.use(authenticate, requireRole(UserRole.ADMIN));

teachersRouter.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const teachers = await prisma.user.findMany({
      where: { role: UserRole.TEACHER },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        userId: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
        teacherPermission: {
          select: {
            canCollectFee: true,
            canTakeAttendance: true,
            canManageResults: true,
            canSendSms: true,
          },
        },
      },
    });

    res.status(200).json({ success: true, data: teachers });
  } catch (err) {
    next(err);
  }
});

teachersRouter.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = createTeacherSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
    }

    const { userId, phone, password, permissions } = parsed.data;
    const passwordHash = await bcrypt.hash(password, 10);

    const teacher = await prisma.user.create({
      data: {
        userId,
        phone: phone ?? null,
        passwordHash,
        role: UserRole.TEACHER,
        isActive: true,
        teacherPermission: {
          create: {
            canCollectFee: permissions?.canCollectFee ?? false,
            canTakeAttendance: permissions?.canTakeAttendance ?? false,
            canManageResults: permissions?.canManageResults ?? false,
            canSendSms: permissions?.canSendSms ?? false,
          },
        },
      },
      select: {
        id: true,
        userId: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
        teacherPermission: {
          select: {
            canCollectFee: true,
            canTakeAttendance: true,
            canManageResults: true,
            canSendSms: true,
          },
        },
      },
    });

    res.status(201).json({ success: true, data: teacher });
  } catch (err) {
    next(err);
  }
});

teachersRouter.patch('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = req.params.id as string;
    const parsed = updateTeacherSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
    }

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing || existing.role !== UserRole.TEACHER) {
      throw new AppError(404, 'Teacher account not found.');
    }

    const data: { phone?: string | null; isActive?: boolean; passwordHash?: string } = {};
    if (parsed.data.phone !== undefined) data.phone = parsed.data.phone;
    if (parsed.data.isActive !== undefined) data.isActive = parsed.data.isActive;
    if (parsed.data.password) {
      data.passwordHash = await bcrypt.hash(parsed.data.password, 10);
    }

    const updated = await prisma.user.update({
      where: { id },
      data,
      select: {
        id: true,
        userId: true,
        phone: true,
        role: true,
        isActive: true,
        teacherPermission: {
          select: {
            canCollectFee: true,
            canTakeAttendance: true,
            canManageResults: true,
            canSendSms: true,
          },
        },
      },
    });

    res.status(200).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

teachersRouter.patch(
  '/:id/permissions',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = req.params.id as string;
      const parsed = updateTeacherPermissionsSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
      }

      const existing = await prisma.user.findUnique({ where: { id } });
      if (!existing || existing.role !== UserRole.TEACHER) {
        throw new AppError(404, 'Teacher account not found.');
      }

      const permission = await prisma.teacherPermission.upsert({
        where: { userId: id },
        update: parsed.data,
        create: {
          userId: id,
          canCollectFee: parsed.data.canCollectFee ?? false,
          canTakeAttendance: parsed.data.canTakeAttendance ?? false,
          canManageResults: parsed.data.canManageResults ?? false,
          canSendSms: parsed.data.canSendSms ?? false,
        },
        select: {
          canCollectFee: true,
          canTakeAttendance: true,
          canManageResults: true,
          canSendSms: true,
        },
      });

      res.status(200).json({ success: true, data: permission });
    } catch (err) {
      next(err);
    }
  },
);