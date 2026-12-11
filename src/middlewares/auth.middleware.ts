import type { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../lib/jwt.js';
import { prisma } from '../lib/prisma.js';
import { UserRole } from '../generated/prisma/enums.js';

export async function authenticate(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      success: false,
      message: 'Authentication required. Missing Bearer token.',
    });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({
      success: false,
      message: 'Authentication required. Empty token.',
    });
    return;
  }

  try {
    const decoded = verifyAccessToken(token);

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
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

    if (!user || !user.isActive) {
      res.status(401).json({
        success: false,
        message: 'User account not found or deactivated.',
      });
      return;
    }

    req.user = {
      id: user.id,
      userId: user.userId,
      phone: user.phone,
      role: user.role,
      teacherPermission: user.role === UserRole.TEACHER ? user.teacherPermission : null,
    };

    next();
  } catch {
    res.status(401).json({
      success: false,
      message: 'Invalid or expired access token.',
    });
  }
}