import { prisma } from '../../lib/prisma.js';
import {
  AttendanceStatus,
  SmsCategory,
  SmsRecipientType,
} from '../../generated/prisma/enums.js';
import { sendBulkSms } from '../../services/bulksmsbd.service.js';
import { AppError } from '../../utils/app-error.js';
import type { BulkAttendanceInput } from './attendance.schema.js';

function parseDateToUtcRange(dateStr: string) {
  const [y, m, d] = dateStr.split('-').map(Number);
  // Asia/Dhaka 00:00:00 BDT = 18:00:00 UTC previous day
  const startUtc = new Date(Date.UTC(y, m - 1, d, -6, 0, 0, 0));
  const endUtc = new Date(Date.UTC(y, m - 1, d + 1, -6, 0, 0, 0));
  const normalizedDate = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
  return { startUtc, endUtc, normalizedDate };
}

function buildAttendanceMessage(params: {
  schoolNameBn: string;
  studentNameBn: string;
  studentCode: string;
  dateStr: string;
  status: AttendanceStatus;
}) {
  if (params.status === AttendanceStatus.PRESENT) {
    return `${params.schoolNameBn}: ${params.studentNameBn} (${params.studentCode}) আজ (${params.dateStr}) শ্রেণিতে উপস্থিত আছেন।`;
  }
  if (params.status === AttendanceStatus.ABSENT) {
    return `${params.schoolNameBn}: ${params.studentNameBn} (${params.studentCode}) আজ (${params.dateStr}) শ্রেণিতে অনুপস্থিত। বিস্তারিত জানতে যোগাযোগ করুন।`;
  }
  return `${params.schoolNameBn}: ${params.studentNameBn} (${params.studentCode}) আজ (${params.dateStr}) বিলম্বে উপস্থিত হয়েছেন।`;
}

export async function submitBulkAttendance(input: BulkAttendanceInput, actorUserId: string) {
  const [session, schoolClass, institution] = await Promise.all([
    prisma.session.findUnique({ where: { id: input.sessionId } }),
    prisma.class.findUnique({ where: { id: input.classId } }),
    prisma.institutionSetting.findFirst(),
  ]);

  if (!session) throw new AppError(404, 'Academic session not found.');
  if (!schoolClass) throw new AppError(404, 'Class not found.');

  const studentIds = Array.from(new Set(input.records.map((r) => r.studentId)));
  const students = await prisma.student.findMany({
    where: { id: { in: studentIds } },
    select: {
      id: true,
      studentCode: true,
      nameEn: true,
      nameBn: true,
      guardianPhone: true,
    },
  });

  const studentMap = new Map(students.map((s) => [s.id, s]));
  for (const id of studentIds) {
    if (!studentMap.has(id)) {
      throw new AppError(404, `Student not found: ${id}`);
    }
  }

  const { startUtc, endUtc, normalizedDate } = parseDateToUtcRange(input.date);
  const autoSmsAllowed = (institution?.smsAutoAttendanceEnabled ?? true) && input.sendAutoSms;
  const schoolNameBn = institution?.nameBn ?? 'ইকরা মডেল একাডেমি';

  const savedRecords = [];
  let smsSentCount = 0;
  let smsSkippedDuplicateCount = 0;

  for (const item of input.records) {
    const statusEnum = item.status as AttendanceStatus;

    const existingAttendance = await prisma.attendance.findFirst({
      where: {
        studentId: item.studentId,
        OR: [
          { date: normalizedDate },
          { date: { gte: startUtc, lt: endUtc } },
        ],
      },
      select: { id: true, smsSent: true },
    });

    let record = existingAttendance
      ? await prisma.attendance.update({
          where: { id: existingAttendance.id },
          data: {
            sessionId: input.sessionId,
            classId: input.classId,
            batchId: input.batchId ?? null,
            status: statusEnum,
            markedById: actorUserId,
          },
        })
      : await prisma.attendance.create({
          data: {
            studentId: item.studentId,
            sessionId: input.sessionId,
            classId: input.classId,
            batchId: input.batchId ?? null,
            date: normalizedDate,
            status: statusEnum,
            markedById: actorUserId,
            smsSent: false,
          },
        });

    const shouldNotifyStatus =
      statusEnum === AttendanceStatus.PRESENT || statusEnum === AttendanceStatus.ABSENT;

    if (autoSmsAllowed && shouldNotifyStatus) {
      if (record.smsSent) {
        smsSkippedDuplicateCount++;
      } else {
        const student = studentMap.get(item.studentId)!;
        if (student.guardianPhone) {
          const message = buildAttendanceMessage({
            schoolNameBn,
            studentNameBn: student.nameBn,
            studentCode: student.studentCode,
            dateStr: input.date,
            status: statusEnum,
          });

          const smsRes = await sendBulkSms({
            recipientPhone: student.guardianPhone,
            message,
            recipientType: SmsRecipientType.GUARDIAN,
            category: SmsCategory.ATTENDANCE,
            sentById: actorUserId,
          });

          if (smsRes.sent) {
            record = await prisma.attendance.update({
              where: { id: record.id },
              data: { smsSent: true },
            });
            smsSentCount++;
          }
        }
      }
    }

    savedRecords.push(record);
  }

  return {
    date: input.date,
    totalProcessed: savedRecords.length,
    smsSummary: {
      autoSmsEnabled: autoSmsAllowed,
      sentCount: smsSentCount,
      skippedDuplicateCount: smsSkippedDuplicateCount,
    },
    records: savedRecords,
  };
}