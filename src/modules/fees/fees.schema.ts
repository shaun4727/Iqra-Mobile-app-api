import { z } from 'zod';

export const createPaymentSchema = z.object({
  invoiceId: z.string().trim().min(1, 'Invoice ID is required'),
  amountPaid: z.coerce.number().positive('Payment amount must be greater than 0'),
  paymentMethod: z.enum(['CASH', 'BKASH', 'NAGAD', 'BANK', 'OTHER']).default('CASH'),
  note: z.string().trim().max(250).nullable().optional(),
});

export const listInvoicesQuerySchema = z.object({
  status: z.enum(['UNPAID', 'PARTIAL', 'PAID']).optional(),
  studentId: z.string().trim().optional(),
  enrollmentId: z.string().trim().optional(),
  billingMonth: z
    .string()
    .trim()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
  type: z.enum(['ADMISSION', 'MONTHLY', 'EXAM', 'OTHER']).optional(),
});

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
export type ListInvoicesQuery = z.infer<typeof listInvoicesQuerySchema>;