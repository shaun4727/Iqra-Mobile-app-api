import { z } from 'zod';

export const examSubjectInputSchema = z.object({
  subjectId: z.string().trim().min(1, 'Subject ID is required'),
  fullMarks: z.number().positive('Full marks must be greater than 0').default(100),
  passMarks: z.number().min(0, 'Pass marks cannot be negative').default(33),
});

export const createExamSchema = z.object({
  nameEn: z.string().trim().min(2, 'Exam name (EN) is required'),
  nameBn: z.string().trim().min(2, 'Exam name (BN) is required'),
  sessionId: z.string().trim().min(1, 'Session ID is required'),
  classId: z.string().trim().min(1, 'Class ID is required'),
  examDate: z.string().trim().optional(),
  subjects: z.array(examSubjectInputSchema).min(1, 'At least one exam subject is required'),
});

export const submitMarksSchema = z.object({
  marks: z
    .array(
      z.object({
        studentId: z.string().trim().min(1, 'Student ID is required'),
        subjectId: z.string().trim().min(1, 'Subject ID is required'),
        marksObtained: z.number().min(0, 'Marks cannot be negative'),
      }),
    )
    .min(1, 'At least one mark entry is required'),
});

export const publishExamSchema = z.object({
  isPublished: z.boolean().default(true),
});

export const importExamSheetSchema = z.object({
  googleSheetUrl: z.string().trim().url('Valid Google Sheet URL is required').optional(),
  sheetName: z.string().trim().optional(),
  batchId: z.string().trim().optional(),
});

export type CreateExamInput = z.infer<typeof createExamSchema>;
export type SubmitMarksInput = z.infer<typeof submitMarksSchema>;
export type PublishExamInput = z.infer<typeof publishExamSchema>;
export type ImportExamSheetInput = z.infer<typeof importExamSheetSchema>;