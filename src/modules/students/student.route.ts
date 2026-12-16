import { Router } from 'express';
import { UserRole } from '../../generated/prisma/enums.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/rbac.middleware.js';
import { getStudentsClassWise } from './student.controller.js';

const router = Router();

router.get(
  '/',
  authenticate,
  requireRole(UserRole.ADMIN),
  getStudentsClassWise,
);

export default router;