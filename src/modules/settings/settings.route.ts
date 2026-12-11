import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/rbac.middleware.js';
import { UserRole } from '../../generated/prisma/enums.js';
import { AppError } from '../../utils/app-error.js';

const updateSettingsSchema = z.object({
  nameEn: z.string().trim().min(1).optional(),
  nameBn: z.string().trim().min(1).optional(),
  logoUrl: z.string().url().nullable().optional(),
  addressEn: z.string().trim().nullable().optional(),
  addressBn: z.string().trim().nullable().optional(),
  phone: z.string().trim().nullable().optional(),
  smsAutoAttendanceEnabled: z.boolean().optional(),
});

export const settingsRouter = Router();

settingsRouter.get('/', authenticate, async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const settings = await prisma.institutionSetting.findFirst();
    if (!settings) {
      throw new AppError(404, 'Institution settings not configured yet.');
    }
    res.status(200).json({ success: true, data: settings });
  } catch (err) {
    next(err);
  }
});

settingsRouter.patch(
  '/',
  authenticate,
  requireRole(UserRole.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateSettingsSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'Validation failed', parsed.error.flatten().fieldErrors);
      }

      const existing = await prisma.institutionSetting.findFirst();
      const updated = existing
        ? await prisma.institutionSetting.update({
            where: { id: existing.id },
            data: parsed.data,
          })
        : await prisma.institutionSetting.create({
            data: {
              nameEn: parsed.data.nameEn ?? 'Iqra Model Academy',
              nameBn: parsed.data.nameBn ?? 'ইকরা মডেল একাডেমি',
              logoUrl: parsed.data.logoUrl ?? null,
              addressEn: parsed.data.addressEn ?? null,
              addressBn: parsed.data.addressBn ?? null,
              phone: parsed.data.phone ?? null,
              smsAutoAttendanceEnabled: parsed.data.smsAutoAttendanceEnabled ?? true,
            },
          });

      res.status(200).json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  },
);