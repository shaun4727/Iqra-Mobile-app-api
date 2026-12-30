import { Router } from 'express';
import { UserRole } from '../../generated/prisma/enums.js';
import { prisma } from '../../lib/prisma.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/rbac.middleware.js';
import { getStudentsClassWise } from './student.controller.js';

const router = Router();

function getParamId(param: string | string[] | undefined): string | null {
  if (typeof param === 'string') {
    const trimmed = param.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (Array.isArray(param) && typeof param[0] === 'string') {
    const trimmed = param[0].trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

router.get('/', authenticate, requireRole(UserRole.ADMIN), getStudentsClassWise);

router.patch('/:id/archive', authenticate, requireRole(UserRole.ADMIN), async (req, res, next) => {
  try {
    const id = getParamId(req.params.id);
    if (!id) {
      res.status(400).json({ success: false, message: 'Invalid student id.' });
      return;
    }

    const student = await prisma.student.update({
      where: { id },
      data: { isActive: false },
    });
    res.json({ success: true, data: student });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', authenticate, requireRole(UserRole.ADMIN), async (req, res, next) => {
  try {
    const id = getParamId(req.params.id);
    if (!id) {
      res.status(400).json({ success: false, message: 'Invalid student id.' });
      return;
    }

    let deleted = false;
    await prisma.$transaction(async (tx) => {
      const existing = await tx.student.findUnique({ where: { id }, select: { userId: true } });
      if (!existing) return;

      await tx.examMark.deleteMany({ where: { studentId: id } });
      await tx.examResultSummary.deleteMany({ where: { studentId: id } });
      await tx.enrollment.deleteMany({ where: { studentId: id } });
      await tx.student.delete({ where: { id } });
      await tx.user.delete({ where: { id: existing.userId } });
      deleted = true;
    });

    if (!deleted) {
      res.status(404).json({ success: false, message: 'শিক্ষার্থী পাওয়া যায়নি।' });
      return;
    }

    res.json({ success: true, message: 'শিক্ষার্থী মুছে ফেলা হয়েছে।' });
  } catch (err) {
    next(err);
  }
});

export default router;