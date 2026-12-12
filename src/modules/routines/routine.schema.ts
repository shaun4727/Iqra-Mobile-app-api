import { z } from 'zod';

const DAY_ALIAS_MAP: Record<string, 'SAT' | 'SUN' | 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI'> = {
  SAT: 'SAT',
  SATURDAY: 'SAT',
  SUN: 'SUN',
  SUNDAY: 'SUN',
  MON: 'MON',
  MONDAY: 'MON',
  TUE: 'TUE',
  TUESDAY: 'TUE',
  WED: 'WED',
  WEDNESDAY: 'WED',
  THU: 'THU',
  THURSDAY: 'THU',
  FRI: 'FRI',
  FRIDAY: 'FRI',
};

export const dayOfWeekEnum = z
  .string()
  .trim()
  .transform((val) => DAY_ALIAS_MAP[val.toUpperCase()])
  .refine((val): val is 'SAT' | 'SUN' | 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' => Boolean(val), {
    message: 'Invalid dayOfWeek. Use SAT, SUN, MON, TUE, WED, THU, or FRI.',
  });

export const createRoutineSchema = z.object({
  sessionId: z.string().trim().min(1, 'Session ID is required'),
  classId: z.string().trim().min(1, 'Class ID is required'),
  batchId: z.string().trim().nullable().optional(),
  subjectId: z.string().trim().min(1, 'Subject ID is required'),
  teacherId: z.string().trim().min(1, 'Teacher ID is required'),
  dayOfWeek: dayOfWeekEnum,
  startTime: z.string().trim().min(2, 'Start time is required'),
  endTime: z.string().trim().min(2, 'End time is required'),
  roomNo: z.string().trim().max(40).nullable().optional(),
});

export const updateRoutineSchema = createRoutineSchema.partial();

export type CreateRoutineInput = z.infer<typeof createRoutineSchema>;
export type UpdateRoutineInput = z.infer<typeof updateRoutineSchema>;