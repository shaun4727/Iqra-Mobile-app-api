import { prisma } from '../../lib/prisma.js';
import { DayOfWeek, UserRole } from '../../generated/prisma/enums.js';
import { AppError } from '../../utils/app-error.js';
import type { CreateRoutineInput, UpdateRoutineInput } from './routine.schema.js';

const routineInclude = {
  session: { select: { id: true, name: true, isActive: true } },
  class: { select: { id: true, nameEn: true, nameBn: true } },
  batch: { select: { id: true, nameEn: true, nameBn: true } },
  subject: { select: { id: true, nameEn: true, nameBn: true, code: true } },
  teacher: { select: { id: true, userId: true, phone: true, role: true } },
};

export async function createRoutine(input: CreateRoutineInput) {
  const [session, schoolClass, subject, teacher] = await Promise.all([
    prisma.session.findUnique({ where: { id: input.sessionId } }),
    prisma.class.findUnique({ where: { id: input.classId } }),
    prisma.subject.findUnique({ where: { id: input.subjectId } }),
    prisma.user.findUnique({ where: { id: input.teacherId } }),
  ]);

  if (!session) throw new AppError(404, 'Academic session not found.');
  if (!schoolClass) throw new AppError(404, 'Class not found.');
  if (!subject) throw new AppError(404, 'Subject not found.');
  if (!teacher || teacher.role !== UserRole.TEACHER) {
    throw new AppError(404, 'Assigned teacher not found.');
  }

  if (input.batchId) {
    const batch = await prisma.batch.findUnique({ where: { id: input.batchId } });
    if (!batch) throw new AppError(404, 'Batch not found.');
  }

  return prisma.classRoutine.create({
    data: {
      sessionId: input.sessionId,
      classId: input.classId,
      batchId: input.batchId ?? null,
      subjectId: input.subjectId,
      teacherId: input.teacherId,
      dayOfWeek: input.dayOfWeek as DayOfWeek,
      startTime: input.startTime,
      endTime: input.endTime,
      roomNo: input.roomNo ?? null,
    },
    include: routineInclude,
  });
}

export async function listRoutinesForUser(
  actor: { id: string; role: UserRole },
  filters: {
    sessionId?: string;
    classId?: string;
    batchId?: string;
    teacherId?: string;
    dayOfWeek?: string;
  },
) {
  if (actor.role === UserRole.TEACHER) {
    return prisma.classRoutine.findMany({
      where: {
        teacherId: actor.id,
        ...(filters.sessionId ? { sessionId: filters.sessionId } : {}),
        ...(filters.classId ? { classId: filters.classId } : {}),
        ...(filters.batchId ? { batchId: filters.batchId } : {}),
        ...(filters.dayOfWeek ? { dayOfWeek: filters.dayOfWeek as DayOfWeek } : {}),
      },
      include: routineInclude,
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
  }

  if (actor.role === UserRole.STUDENT) {
    const student = await prisma.student.findUnique({
      where: { userId: actor.id },
      include: {
        enrollments: {
          orderBy: { admittedAt: 'desc' },
          take: 1,
        },
      },
    });

    const latestEnrollment = student?.enrollments[0];
    if (!latestEnrollment) {
      return [];
    }

    return prisma.classRoutine.findMany({
      where: {
        sessionId: latestEnrollment.sessionId,
        classId: latestEnrollment.classId,
        ...(latestEnrollment.batchId ? { batchId: latestEnrollment.batchId } : {}),
        ...(filters.dayOfWeek ? { dayOfWeek: filters.dayOfWeek as DayOfWeek } : {}),
      },
      include: routineInclude,
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
  }

  // ADMIN view
  return prisma.classRoutine.findMany({
    where: {
      ...(filters.sessionId ? { sessionId: filters.sessionId } : {}),
      ...(filters.classId ? { classId: filters.classId } : {}),
      ...(filters.batchId ? { batchId: filters.batchId } : {}),
      ...(filters.teacherId ? { teacherId: filters.teacherId } : {}),
      ...(filters.dayOfWeek ? { dayOfWeek: filters.dayOfWeek as DayOfWeek } : {}),
    },
    include: routineInclude,
    orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
  });
}

export async function updateRoutine(id: string, input: UpdateRoutineInput) {
  const existing = await prisma.classRoutine.findUnique({ where: { id } });
  if (!existing) throw new AppError(404, 'Routine entry not found.');

  return prisma.classRoutine.update({
    where: { id },
    data: {
      ...(input.sessionId !== undefined ? { sessionId: input.sessionId } : {}),
      ...(input.classId !== undefined ? { classId: input.classId } : {}),
      ...(input.batchId !== undefined ? { batchId: input.batchId } : {}),
      ...(input.subjectId !== undefined ? { subjectId: input.subjectId } : {}),
      ...(input.teacherId !== undefined ? { teacherId: input.teacherId } : {}),
      ...(input.dayOfWeek !== undefined ? { dayOfWeek: input.dayOfWeek as DayOfWeek } : {}),
      ...(input.startTime !== undefined ? { startTime: input.startTime } : {}),
      ...(input.endTime !== undefined ? { endTime: input.endTime } : {}),
      ...(input.roomNo !== undefined ? { roomNo: input.roomNo } : {}),
    },
    include: routineInclude,
  });
}

export async function deleteRoutine(id: string) {
  const existing = await prisma.classRoutine.findUnique({ where: { id } });
  if (!existing) throw new AppError(404, 'Routine entry not found.');

  await prisma.classRoutine.delete({ where: { id } });
  return { deleted: true, id };
}