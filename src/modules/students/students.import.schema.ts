// src/modules/students/students.import.schema.ts
import { z } from 'zod';

export const importStudentsCsvSchema = z.object({
  sessionId: z.string().trim().min(1, 'Session ID is required'),
  classId: z.string().trim().min(1, 'Class ID is required'),
  batchId: z.string().trim().optional(),
});

export type ImportStudentsCsvInput = z.infer<typeof importStudentsCsvSchema>;