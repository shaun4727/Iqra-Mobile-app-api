import bcrypt from 'bcryptjs';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { UserRole } from '../../generated/prisma/enums.js';
import { prisma } from '../../lib/prisma.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/rbac.middleware.js';
import { AppError } from '../../utils/app-error.js';
import {
  createTeacherSchema,
  updateTeacherPermissionsSchema,
  updateTeacherSchema,
} from './teachers.schema.js';

const teacherProfileSelect = {
  id: true,
  nameEn: true,
  nameBn: true,
  designationEn: true,
  designationBn: true,
  qualification: true,
  department: true,
  institution: true,
  photoUrl: true,
  portfolioUrl: true,
  orderIndex: true,
  isPublic: true,
} as const;

const adminTeacherSelect = {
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
  teacherProfile: {
    select: teacherProfileSelect,
  },
} as const;

// Mount at /api/teachers/directory (authenticated for ADMIN, TEACHER, STUDENT)
export const teachersDirectoryRouter = Router();

teachersDirectoryRouter.use(authenticate);

teachersDirectoryRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const department =
      typeof req.query.department === 'string' ? req.query.department.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const profiles = await prisma.teacherProfile.findMany({
      where: {
        isPublic: true,
        user: { isActive: true, role: UserRole.TEACHER },
        ...(department && department.toLowerCase() !== 'all'
          ? { department: { equals: department, mode: 'insensitive' } }
          : {}),
        ...(search
          ? {
              OR: [
                { nameEn: { contains: search, mode: 'insensitive' } },
                { nameBn: { contains: search, mode: 'insensitive' } },
                { designationEn: { contains: search, mode: 'insensitive' } },
                { designationBn: { contains: search, mode: 'insensitive' } },
                { department: { contains: search, mode: 'insensitive' } },
                { institution: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ orderIndex: 'asc' }, { createdAt: 'asc' }],
      select: teacherProfileSelect,
    });

    res.status(200).json({
      success: true,
      meta: { total: profiles.length },
      data: profiles,
    });
  } catch (err) {
    next(err);
  }
});

// Mount at /api/teachers (ADMIN only)
export const teachersRouter = Router();

teachersRouter.use(authenticate, requireRole(UserRole.ADMIN,UserRole.STUDENT,UserRole.TEACHER));

teachersRouter.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const teachers = await prisma.user.findMany({
      where: { role: UserRole.TEACHER },
      orderBy: [
        { teacherProfile: { orderIndex: 'asc' } },
        { createdAt: 'desc' },
      ],
      select: adminTeacherSelect,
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

    const { userId, phone, password, permissions, profile } = parsed.data;
    const passwordHash = await bcrypt.hash(password, 10);

    const teacher = await prisma.$transaction(async (tx) => {
      const maxOrder = await tx.teacherProfile.aggregate({
        _max: { orderIndex: true },
      });
      const nextOrder = profile?.orderIndex ?? (maxOrder._max.orderIndex ?? 0) + 1;

      return tx.user.create({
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
          ...(profile
            ? {
                teacherProfile: {
                  create: {
                    nameEn: profile.nameEn,
                    nameBn: profile.nameBn,
                    designationEn: profile.designationEn,
                    designationBn: profile.designationBn,
                    qualification: profile.qualification ?? null,
                    department: profile.department ?? null,
                    institution: profile.institution ?? null,
                    photoUrl: profile.photoUrl ?? null,
                    portfolioUrl: profile.portfolioUrl ?? null,
                    orderIndex: nextOrder,
                    isPublic: profile.isPublic,
                  },
                },
              }
            : {}),
        },
        select: adminTeacherSelect,
      });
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

    const userData: { phone?: string | null; isActive?: boolean; passwordHash?: string } = {};
    if (parsed.data.phone !== undefined) userData.phone = parsed.data.phone;
    if (parsed.data.isActive !== undefined) userData.isActive = parsed.data.isActive;
    if (parsed.data.password) {
      userData.passwordHash = await bcrypt.hash(parsed.data.password, 10);
    }

    const profileInput = parsed.data.profile;

    const updated = await prisma.$transaction(async (tx) => {
      if (profileInput) {
        const existingProfile = await tx.teacherProfile.findUnique({ where: { userId: id } });
        if (existingProfile) {
          await tx.teacherProfile.update({
            where: { userId: id },
            data: profileInput,
          });
        } else {
          const maxOrder = await tx.teacherProfile.aggregate({
            _max: { orderIndex: true },
          });
          await tx.teacherProfile.create({
            data: {
              userId: id,
              nameEn: profileInput.nameEn ?? existing.userId,
              nameBn: profileInput.nameBn ?? existing.userId,
              designationEn: profileInput.designationEn ?? 'Assistant Teacher',
              designationBn: profileInput.designationBn ?? 'সহকারী শিক্ষক',
              qualification: profileInput.qualification ?? null,
              department: profileInput.department ?? null,
              institution: profileInput.institution ?? null,
              photoUrl: profileInput.photoUrl ?? null,
              portfolioUrl: profileInput.portfolioUrl ?? null,
              orderIndex: profileInput.orderIndex ?? (maxOrder._max.orderIndex ?? 0) + 1,
              isPublic: profileInput.isPublic ?? true,
            },
          });
        }
      }

      return tx.user.update({
        where: { id },
        data: userData,
        select: adminTeacherSelect,
      });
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