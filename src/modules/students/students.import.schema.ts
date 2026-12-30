import { z } from 'zod';

export const importStudentsCsvSchema = z.object({
  sessionId: z.string().trim().optional(),
  classId: z.string().trim().optional(),
  batchId: z.string().trim().optional(),
});

export type ImportStudentsCsvInput = z.infer<typeof importStudentsCsvSchema>;