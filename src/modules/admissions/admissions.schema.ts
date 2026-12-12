import { z } from 'zod';

export const initialPaymentSchema = z.object({
  amount: z.coerce.number().positive('Initial payment amount must be greater than 0'),
  method: z.enum(['CASH', 'BKASH', 'NAGAD', 'BANK', 'OTHER']).default('CASH'),
  note: z.string().trim().max(250).optional(),
});

export const createAdmissionSchema = z.object({
  nameEn: z.string().trim().min(1, 'Student English name is required'),
  nameBn: z.string().trim().min(1, 'Student Bangla name is required'),
  phone: z.string().trim().min(6).nullable().optional(),
  guardianNameEn: z.string().trim().min(1, 'Guardian English name is required'),
  guardianNameBn: z.string().trim().min(1, 'Guardian Bangla name is required'),
  guardianPhone: z.string().trim().min(11, 'Guardian phone number is required'),
  addressEn: z.string().trim().nullable().optional(),
  addressBn: z.string().trim().nullable().optional(),
  photoUrl: z.string().url().nullable().optional(),

  sessionId: z.string().trim().min(1, 'Session ID is required'),
  classId: z.string().trim().min(1, 'Class ID is required'),
  batchId: z.string().trim().min(1, 'Batch ID is required'),
  rollNumber: z.coerce.number().int().positive().optional(),

  includeAdmissionFee: z.boolean().default(true),
  includeMonthlyFee: z.boolean().default(true),
  billingMonth: z
    .string()
    .trim()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Billing month must be in YYYY-MM format')
    .optional(),
  initialPayment: initialPaymentSchema.optional(),
});

export type CreateAdmissionInput = z.infer<typeof createAdmissionSchema>;