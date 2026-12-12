import { z } from 'zod';

export const smsCategoryEnum = z.enum([
  'ATTENDANCE',
  'FEE_REMINDER',
  'EXAM_RESULT',
  'NOTICE',
  'PROMOTIONAL',
  'GENERAL',
]);

export const sendTargetedSmsSchema = z
  .object({
    message: z.string().trim().min(1, 'SMS message is required').max(1000, 'Message is too long'),
    category: smsCategoryEnum.default('NOTICE'),
    studentIds: z.array(z.string().trim().min(1)).optional().default([]),
    sessionId: z.string().trim().min(1).optional(),
    classId: z.string().trim().min(1).optional(),
    batchId: z.string().trim().min(1).optional(),
    includeTeachers: z.boolean().optional().default(false),
    teacherIds: z.array(z.string().trim().min(1)).optional().default([]),
    customPhones: z.array(z.string().trim().min(6)).optional().default([]),
  })
  .refine(
    (data) =>
      data.studentIds.length > 0 ||
      Boolean(data.classId) ||
      Boolean(data.batchId) ||
      data.includeTeachers ||
      data.teacherIds.length > 0 ||
      data.customPhones.length > 0,
    {
      message:
        'Provide at least one target: studentIds, classId, batchId, includeTeachers, teacherIds, or customPhones.',
    },
  );

export type SendTargetedSmsInput = z.infer<typeof sendTargetedSmsSchema>;