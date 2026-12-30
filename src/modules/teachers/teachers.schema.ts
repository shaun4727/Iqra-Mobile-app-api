import { z } from 'zod';

const optionalHttpUrlSchema = z.preprocess((val) => {
  if (typeof val === 'string' && val.trim() === '') return null;
  return val;
}, z.string().trim().url('Must be a valid URL').refine((val) => /^https?:\/\//i.test(val), 'Only http/https URLs are allowed').nullable().optional());

const permissionsShape = z.object({
  canCollectFee: z.boolean().default(false),
  canTakeAttendance: z.boolean().default(false),
  canManageResults: z.boolean().default(false),
  canSendSms: z.boolean().default(false),
});

export const teacherProfileCreateSchema = z.object({
  nameEn: z.string().trim().min(1, 'English name is required'),
  nameBn: z.string().trim().min(1, 'Bangla name is required'),
  designationEn: z.string().trim().min(1).default('Assistant Teacher'),
  designationBn: z.string().trim().min(1).default('সহকারী শিক্ষক'),
  qualification: z.string().trim().nullable().optional(),
  department: z.string().trim().nullable().optional(),
  institution: z.string().trim().nullable().optional(),
  photoUrl: optionalHttpUrlSchema,
  portfolioUrl: optionalHttpUrlSchema,
  orderIndex: z.number().int().min(0).optional(),
  isPublic: z.boolean().default(true),
});

export const teacherProfileUpdateSchema = z.object({
  nameEn: z.string().trim().min(1).optional(),
  nameBn: z.string().trim().min(1).optional(),
  designationEn: z.string().trim().min(1).optional(),
  designationBn: z.string().trim().min(1).optional(),
  qualification: z.string().trim().nullable().optional(),
  department: z.string().trim().nullable().optional(),
  institution: z.string().trim().nullable().optional(),
  photoUrl: optionalHttpUrlSchema,
  portfolioUrl: optionalHttpUrlSchema,
  orderIndex: z.number().int().min(0).optional(),
  isPublic: z.boolean().optional(),
});

export const createTeacherSchema = z.object({
  userId: z.string().trim().min(2, 'Teacher ID (e.g., TCH-001) is required'),
  phone: z.string().trim().min(11, 'Valid phone number is required').optional(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  permissions: permissionsShape.optional(),
  profile: teacherProfileCreateSchema.optional(),
});

export const updateTeacherSchema = z.object({
  phone: z.string().trim().min(11).nullable().optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(6).optional(),
  profile: teacherProfileUpdateSchema.optional(),
});

export const updateTeacherPermissionsSchema = z.object({
  canCollectFee: z.boolean().optional(),
  canTakeAttendance: z.boolean().optional(),
  canManageResults: z.boolean().optional(),
  canSendSms: z.boolean().optional(),
});