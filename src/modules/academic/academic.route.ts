import { Router, type Request, type Response, type NextFunction } from 'express';
import { prisma } from '../../lib/prisma.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/rbac.middleware.js';
import { UserRole } from '../../generated/prisma/enums.js';
import { AppError } from '../../utils/app-error.js';
import {
  createBatchSchema,
  createClassSchema,
  createSessionSchema,
  createSubjectSchema,
  updateBatchSchema,
  updateClassSchema,
  updateSessionSchema,
  updateSubjectSchema,
} from './academic.schema.js';

export const academicRouter = Router();

academicRouter.use(authenticate);

// ==================== SESSIONS ====================
academicRouter.get('/sessions', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const sessions = await prisma.session.findMany({ orderBy: { name: 'desc' } });
    res.status(200).json({ success: true, data: sessions });
  } catch (err) {
    next(err);
  }
});

academicRouter.post(
  '/sessions',
  requireRole(UserRole.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createSessionSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
      }

      const session = await prisma.$transaction(async (tx) => {
        if (parsed.data.isActive) {
          await tx.session.updateMany({ data: { isActive: false } });
        }
        return tx.session.create({ data: parsed.data });
      });

      res.status(201).json({ success: true, data: session });
    } catch (err) {
      next(err);
    }
  },
);

academicRouter.patch(
  '/sessions/:id',
  requireRole(UserRole.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = req.params.id as string;
      const parsed = updateSessionSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
      }

      const session = await prisma.$transaction(async (tx) => {
        if (parsed.data.isActive) {
          await tx.session.updateMany({ where: { id: { not: id } }, data: { isActive: false } });
        }
        return tx.session.update({ where: { id }, data: parsed.data });
      });

      res.status(200).json({ success: true, data: session });
    } catch (err) {
      next(err);
    }
  },
);

// ==================== CLASSES ====================
academicRouter.get('/classes', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const classes = await prisma.class.findMany({
      orderBy: [{ orderIndex: 'asc' }, { nameEn: 'asc' }],
      include: {
        _count: { select: { batches: true, subjects: true, enrollments: true } },
      },
    });
    res.status(200).json({ success: true, data: classes });
  } catch (err) {
    next(err);
  }
});

academicRouter.post(
  '/classes',
  requireRole(UserRole.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createClassSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
      }

      const created = await prisma.class.create({ data: parsed.data });
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  },
);

academicRouter.patch(
  '/classes/:id',
  requireRole(UserRole.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = req.params.id as string;
      const parsed = updateClassSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
      }

      const updated = await prisma.class.update({ where: { id }, data: parsed.data });
      res.status(200).json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  },
);

academicRouter.delete(
  '/classes/:id',
  requireRole(UserRole.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = req.params.id as string;
      await prisma.class.delete({ where: { id } });
      res.status(200).json({ success: true, message: 'Class deleted.' });
    } catch (err) {
      next(err);
    }
  },
);

// ==================== BATCHES ====================
academicRouter.get('/batches', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const classId = typeof req.query.classId === 'string' ? req.query.classId : undefined;
    const sessionId = typeof req.query.sessionId === 'string' ? req.query.sessionId : undefined;

    const batches = await prisma.batch.findMany({
      where: {
        ...(classId ? { classId } : {}),
        ...(sessionId ? { sessionId } : {}),
      },
      include: {
        class: { select: { id: true, nameEn: true, nameBn: true } },
        session: { select: { id: true, name: true, isActive: true } },
        _count: { select: { enrollments: true } },
      },
      orderBy: { nameEn: 'asc' },
    });

    res.status(200).json({ success: true, data: batches });
  } catch (err) {
    next(err);
  }
});

academicRouter.post(
  '/batches',
  requireRole(UserRole.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createBatchSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
      }

      const created = await prisma.batch.create({
        data: {
          ...parsed.data,
          scheduleSummary: parsed.data.scheduleSummary ?? null,
        },
        include: {
          class: { select: { id: true, nameEn: true, nameBn: true } },
          session: { select: { id: true, name: true } },
        },
      });

      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  },
);

academicRouter.patch(
  '/batches/:id',
  requireRole(UserRole.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = req.params.id as string;
      const parsed = updateBatchSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
      }

      const updated = await prisma.batch.update({ where: { id }, data: parsed.data });
      res.status(200).json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  },
);

academicRouter.delete(
  '/batches/:id',
  requireRole(UserRole.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = req.params.id as string;
      await prisma.batch.delete({ where: { id } });
      res.status(200).json({ success: true, message: 'Batch deleted.' });
    } catch (err) {
      next(err);
    }
  },
);

// ==================== SUBJECTS ====================
academicRouter.get('/subjects', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const classId = typeof req.query.classId === 'string' ? req.query.classId : undefined;

    const subjects = await prisma.subject.findMany({
      where: classId ? { classId } : undefined,
      include: {
        class: { select: { id: true, nameEn: true, nameBn: true } },
      },
      orderBy: [{ isCompulsory: 'desc' }, { nameEn: 'asc' }],
    });

    res.status(200).json({ success: true, data: subjects });
  } catch (err) {
    next(err);
  }
});

academicRouter.post(
  '/subjects',
  requireRole(UserRole.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createSubjectSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
      }

      const created = await prisma.subject.create({
        data: {
          ...parsed.data,
          code: parsed.data.code ?? null,
        },
        include: {
          class: { select: { id: true, nameEn: true, nameBn: true } },
        },
      });

      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  },
);

academicRouter.patch(
  '/subjects/:id',
  requireRole(UserRole.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = req.params.id as string;
      const parsed = updateSubjectSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
      }

      const updated = await prisma.subject.update({ where: { id }, data: parsed.data });
      res.status(200).json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  },
);

academicRouter.delete(
  '/subjects/:id',
  requireRole(UserRole.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = req.params.id as string;
      await prisma.subject.delete({ where: { id } });
      res.status(200).json({ success: true, message: 'Subject deleted.' });
    } catch (err) {
      next(err);
    }
  },
);