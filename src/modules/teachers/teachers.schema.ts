import { z } from 'zod';

const permissionsShape = z.object({
  canCollectFee: z.boolean().default(false),
  canTakeAttendance: z.boolean().default(false),
  canManageResults: z.boolean().default(false),
  canSendSms: z.boolean().default(false),
});

export const createTeacherSchema = z.object({
  userId: z.string().trim().min(2, 'Teacher ID (e.g., TCH-001) is required'),
  phone: z.string().trim().min(11, 'Valid phone number is required').optional(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  permissions: permissionsShape.optional(),
});

export const updateTeacherSchema = z.object({
  phone: z.string().trim().min(11).nullable().optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(6).optional(),
});

export const updateTeacherPermissionsSchema = z.object({
  canCollectFee: z.boolean().optional(),
  canTakeAttendance: z.boolean().optional(),
  canManageResults: z.boolean().optional(),
  canSendSms: z.boolean().optional(),
});