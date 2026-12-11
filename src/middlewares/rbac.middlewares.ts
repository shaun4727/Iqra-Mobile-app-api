import type { Request, Response, NextFunction } from 'express';
import { UserRole } from '../generated/prisma/enums.js';

export type TeacherPermissionKey =
  | 'canCollectFee'
  | 'canTakeAttendance'
  | 'canManageResults'
  | 'canSendSms';

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required.',
      });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        message: 'Access denied. Insufficient role permissions.',
      });
      return;
    }

    next();
  };
}

export function requireTeacherPermission(permission: TeacherPermissionKey) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required.',
      });
      return;
    }

    if (req.user.role === UserRole.ADMIN) {
      next();
      return;
    }

    if (req.user.role !== UserRole.TEACHER) {
      res.status(403).json({
        success: false,
        message: 'Access denied. Only authorized staff can perform this action.',
      });
      return;
    }

    const hasPermission = Boolean(req.user.teacherPermission?.[permission]);
    if (!hasPermission) {
      res.status(403).json({
        success: false,
        message: `Access denied. Missing required permission: ${permission}.`,
      });
      return;
    }

    next();
  };
}