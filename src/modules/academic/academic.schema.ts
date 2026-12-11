import { z } from 'zod';

export const createSessionSchema = z.object({
  name: z.string().trim().min(2, 'Session name (e.g., 2026) is required'),
  isActive: z.boolean().default(true),
});

export const updateSessionSchema = z.object({
  name: z.string().trim().min(2).optional(),
  isActive: z.boolean().optional(),
});

export const createClassSchema = z.object({
  nameEn: z.string().trim().min(1, 'English class name is required'),
  nameBn: z.string().trim().min(1, 'Bangla class name is required'),
  admissionFee: z.coerce.number().min(0, 'Admission fee cannot be negative'),
  monthlyFee: z.coerce.number().min(0, 'Monthly fee cannot be negative'),
  orderIndex: z.coerce.number().int().default(0),
});

export const updateClassSchema = createClassSchema.partial();

export const createBatchSchema = z.object({
  classId: z.string().trim().min(1),
  sessionId: z.string().trim().min(1),
  nameEn: z.string().trim().min(1, 'English batch name is required'),
  nameBn: z.string().trim().min(1, 'Bangla batch name is required'),
  scheduleSummary: z.string().trim().nullable().optional(),
});

export const updateBatchSchema = createBatchSchema.partial();

export const createSubjectSchema = z.object({
  classId: z.string().trim().min(1),
  nameEn: z.string().trim().min(1, 'English subject name is required'),
  nameBn: z.string().trim().min(1, 'Bangla subject name is required'),
  code: z.string().trim().nullable().optional(),
  isCompulsory: z.boolean().default(true),
});

export const updateSubjectSchema = createSubjectSchema.partial();