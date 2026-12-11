import bcrypt from 'bcryptjs';
import { prisma } from '../../lib/prisma.js';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../../lib/jwt.js';
import { UserRole } from '../../generated/prisma/enums.js';
import type { LoginInput } from './auth.schema.js';

export class AuthError extends Error {
  constructor(
    public statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

export async function loginUser(input: LoginInput) {
  const user = await prisma.user.findFirst({
    where: {
      OR: [{ userId: input.identifier }, { phone: input.identifier }],
    },
    include: {
      teacherPermission: {
        select: {
          canCollectFee: true,
          canTakeAttendance: true,
          canManageResults: true,
          canSendSms: true,
        },
      },
      student: {
        select: {
          id: true,
          studentCode: true,
          nameEn: true,
          nameBn: true,
        },
      },
    },
  });

  if (!user) {
    throw new AuthError(401, 'Invalid credentials.');
  }

  if (!user.isActive) {
    throw new AuthError(403, 'Account is deactivated. Contact administration.');
  }

  const isPasswordValid = await bcrypt.compare(input.password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AuthError(401, 'Invalid credentials.');
  }

  const payload = {
    sub: user.id,
    userId: user.userId,
    role: user.role,
  };

  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken(payload);

  return {
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      userId: user.userId,
      phone: user.phone,
      role: user.role,
      permissions: user.role === UserRole.TEACHER ? user.teacherPermission : null,
      student: user.role === UserRole.STUDENT ? user.student : null,
    },
  };
}

export async function refreshAccessToken(token: string) {
  try {
    const decoded = verifyRefreshToken(token);

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        userId: true,
        role: true,
        isActive: true,
      },
    });

    if (!user || !user.isActive) {
      throw new AuthError(401, 'User account not found or deactivated.');
    }

    const accessToken = signAccessToken({
      sub: user.id,
      userId: user.userId,
      role: user.role,
    });

    return { accessToken };
  } catch (err) {
    if (err instanceof AuthError) throw err;
    throw new AuthError(401, 'Invalid or expired refresh token.');
  }
}

export async function getCurrentUserProfile(userIdPrimaryKey: string) {
  const user = await prisma.user.findUnique({
    where: { id: userIdPrimaryKey },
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
      student: {
        select: {
          id: true,
          studentCode: true,
          nameEn: true,
          nameBn: true,
          guardianPhone: true,
        },
      },
    },
  });

  if (!user || !user.isActive) {
    throw new AuthError(401, 'User account not found or deactivated.');
  }

  return user;
}