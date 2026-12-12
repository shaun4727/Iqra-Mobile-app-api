import { z } from 'zod';

export const attendanceRecordItemSchema = z.object({
  studentId: z.string().trim().min(1, 'Student ID is required'),
  status: z.enum(['PRESENT', 'ABSENT', 'LATE']),
  remark: z.string().trim().max(200).nullable().optional(),
});

export const bulkAttendanceSchema = z.object({
  date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'),
  sessionId: z.string().trim().min(1, 'Session ID is required'),
  classId: z.string().trim().min(1, 'Class ID is required'),
  batchId: z.string().trim().nullable().optional(),
  sendAutoSms: z.boolean().default(true),
  records: z.array(attendanceRecordItemSchema).min(1, 'At least one attendance record is required'),
});

export type BulkAttendanceInput = z.infer<typeof bulkAttendanceSchema>;