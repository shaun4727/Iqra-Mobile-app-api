import bcrypt from 'bcryptjs';
import { UserRole } from '../../generated/prisma/enums.js';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../../lib/jwt.js';
import { prisma } from '../../lib/prisma.js';
import type { ForgotPasswordInput, LoginInput } from './auth.schema.js';

export class AuthError extends Error {
  constructor(
    public statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

function normalizeBdPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('8801') && digits.length === 13) {
    return `0${digits.slice(3)}`;
  }
  if (digits.startsWith('1') && digits.length === 10) {
    return `0${digits}`;
  }
  return digits;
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

export async function resetUserPassword(input: ForgotPasswordInput) {
  // ১. userId অথবা studentCode দিয়ে ইউজার খোঁজা
  let user = await prisma.user.findFirst({
    where: {
      userId: { equals: input.identifier, mode: 'insensitive' },
    },
    include: {
      student: {
        select: {
          id: true,
          studentCode: true,
          guardianPhone: true,
        },
      },
    },
  });

  if (!user) {
    const studentRecord = await prisma.student.findFirst({
      where: {
        studentCode: { equals: input.identifier, mode: 'insensitive' },
      },
      include: {
        user: {
          include: {
            student: {
              select: {
                id: true,
                studentCode: true,
                guardianPhone: true,
              },
            },
          },
        },
      },
    });

    user = studentRecord?.user ?? null;
  }

  if (!user || !user.isActive) {
    throw new AuthError(404, 'No active account found with the provided identifier.');
  }

  // ২. ADMIN অ্যাকাউন্ট ব্লক করা
  if (user.role === UserRole.ADMIN) {
    throw new AuthError(403, 'Self-service password reset is not allowed for ADMIN accounts.');
  }

  // ৩. User.phone অথবা Student.guardianPhone যাচাই
  const normalizedInputPhone = normalizeBdPhone(input.phone);
  const candidatePhones = [user.phone, user.student?.guardianPhone]
    .filter((p): p is string => Boolean(p && p.trim()))
    .map((p) => normalizeBdPhone(p));

  if (!normalizedInputPhone || !candidatePhones.includes(normalizedInputPhone)) {
    throw new AuthError(400, 'Provided phone number does not match our records.');
  }

  // ৪. নতুন পাসওয়ার্ড হ্যাশ করে সেভ করা
  const passwordHash = await bcrypt.hash(input.newPassword, 10);

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash },
  });

  return {
    userId: user.userId,
    role: user.role,
  };
}