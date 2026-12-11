import type { UserRole } from '../generated/prisma/enums.js';

export interface AuthUser {
  id: string;
  userId: string;
  phone: string | null;
  role: UserRole;
  teacherPermission?: {
    canCollectFee: boolean;
    canTakeAttendance: boolean;
    canManageResults: boolean;
    canSendSms: boolean;
  } | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}