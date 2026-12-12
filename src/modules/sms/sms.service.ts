import { prisma } from '../../lib/prisma.js';
import {
  SmsCategory,
  SmsRecipientType,
  SmsStatus,
  UserRole,
} from '../../generated/prisma/enums.js';
import { sendBulkSms } from '../../services/bulksmsbd.service.js';
import { AppError } from '../../utils/app-error.js';
import type { SendTargetedSmsInput } from './sms.schema.js';

interface RecipientTarget {
  phone: string;
  recipientType: SmsRecipientType;
}

function cleanPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 ? digits : null;
}

export async function sendTargetedSms(input: SendTargetedSmsInput, actorUserId: string) {
  const targetsByPhone = new Map<string, RecipientTarget>();

  const addTarget = (rawPhone: string | null | undefined, recipientType: SmsRecipientType) => {
    const cleaned = cleanPhone(rawPhone);
    if (!cleaned) return;
    if (!targetsByPhone.has(cleaned)) {
      targetsByPhone.set(cleaned, { phone: cleaned, recipientType });
    }
  };

  // ১. Individual students
  if (input.studentIds.length > 0) {
    const students = await prisma.student.findMany({
      where: { id: { in: input.studentIds } },
      select: { guardianPhone: true },
    });
    for (const st of students) {
      addTarget(st.guardianPhone, SmsRecipientType.GUARDIAN);
    }
  }

  // ২. Class / Batch / Session enrollments
  if (input.classId || input.batchId || input.sessionId) {
    const enrollments = await prisma.enrollment.findMany({
      where: {
        ...(input.sessionId ? { sessionId: input.sessionId } : {}),
        ...(input.classId ? { classId: input.classId } : {}),
        ...(input.batchId ? { batchId: input.batchId } : {}),
      },
      include: {
        student: { select: { guardianPhone: true } },
      },
    });
    for (const enr of enrollments) {
      addTarget(enr.student.guardianPhone, SmsRecipientType.GUARDIAN);
    }
  }

  // ৩. Teachers / Staff
  if (input.includeTeachers || input.teacherIds.length > 0) {
    const teachers = await prisma.user.findMany({
      where: {
        role: UserRole.TEACHER,
        ...(input.teacherIds.length > 0 ? { id: { in: input.teacherIds } } : {}),
      },
      select: { phone: true },
    });
    for (const tch of teachers) {
      addTarget(tch.phone, SmsRecipientType.TEACHER);
    }
  }


      // ৪. Custom / Promotional phone numbers
  const categoryEnum = input.category as SmsCategory;
  const customRecipientType =
    categoryEnum === SmsCategory.PROMOTIONAL
      ? SmsRecipientType.PROMOTIONAL
      : SmsRecipientType.GUARDIAN;

  for (const raw of input.customPhones) {
    addTarget(raw, customRecipientType);
  }

  const uniqueTargets = Array.from(targetsByPhone.values());
  if (uniqueTargets.length === 0) {
    throw new AppError(400, 'No valid recipient phone numbers found for the selected targets.');
  }

  let sentCount = 0;
  let failedCount = 0;
  const logs = [];

  for (const target of uniqueTargets) {
    const result = await sendBulkSms({
      recipientPhone: target.phone,
      message: input.message,
      recipientType: target.recipientType,
      category: categoryEnum,
      sentById: actorUserId,
    });

    if (result.sent) sentCount++;
    else failedCount++;

    logs.push(result.log);
  }

  return {
    totalRecipients: uniqueTargets.length,
    sentCount,
    failedCount,
    logs,
  };
}

export async function listSmsLogs(filters: {
  status?: string;
  category?: string;
  phone?: string;
  limit?: number;
}) {
  const take = Math.min(Math.max(filters.limit ?? 50, 1), 200);

  return prisma.smsLog.findMany({
    where: {
      ...(filters.status ? { status: filters.status as SmsStatus } : {}),
      ...(filters.category ? { category: filters.category as SmsCategory } : {}),
      ...(filters.phone ? { recipientPhone: { contains: filters.phone.replace(/\D/g, '') } } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take,
  });
}