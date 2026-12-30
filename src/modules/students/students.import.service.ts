import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { UserRole } from '../../generated/prisma/enums.js';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/app-error.js';
import {
  normalizeLabel,
  parseStudentsCsvBuffer,
  validateAndMapCsvRow,
  type ParsedStudentCsvRow,
} from './students.csv.js';
import type { ImportStudentsCsvInput } from './students.import.schema.js';

export interface ImportedStudentResult {
  rowNumber: number;
  sessionId: string;
  classId: string;
  className: string;
  rollNumber: number;
  studentId: string;
  studentCode: string;
  nameBn: string;
  nameEn: string;
  guardianPhone: string;
  initialPassword: string;
}

export interface ImportRowError {
  rowNumber: number;
  reason: string;
}

function generateInitialPassword(): string {
  const pin = crypto.randomInt(1000, 9999);
  return `Iqra@${pin}`;
}

async function generateUniqueStudentCode(
  sessionName: string,
  reservedCodes: Set<string>,
  baseCount: number,
): Promise<string> {
  const cleanYear =
    sessionName.replace(/\D/g, '').slice(0, 4) || String(new Date().getFullYear());

  for (let offset = 1; offset <= 5000; offset++) {
    const seq = String(baseCount + offset).padStart(4, '0');
    const candidate = `STD-${cleanYear}-${seq}`;
    if (reservedCodes.has(candidate)) continue;

    const exists = await prisma.student.findUnique({
      where: { studentCode: candidate },
      select: { id: true },
    });
    if (!exists) {
      reservedCodes.add(candidate);
      return candidate;
    }
  }

  const fallback = `STD-${cleanYear}-${crypto.randomInt(10000, 99999)}`;
  reservedCodes.add(fallback);
  return fallback;
}

export async function importStudentsFromCsv(
  fileBuffer: Buffer,
  input: ImportStudentsCsvInput,
) {
  const [sessions, classes, batches, existingEnrollments] = await Promise.all([
    prisma.session.findMany(),
    prisma.class.findMany(),
    prisma.batch.findMany(),
    prisma.enrollment.findMany({
      select: { sessionId: true, classId: true, batchId: true, rollNumber: true },
    }),
  ]);

  const sessionById = new Map(sessions.map((s) => [s.id, s]));
  const sessionByName = new Map(sessions.map((s) => [normalizeLabel(s.name), s]));

  const classById = new Map(classes.map((c) => [c.id, c]));
  const classByName = new Map<string, (typeof classes)[number]>();
  for (const cls of classes) {
    if (cls.nameEn) classByName.set(normalizeLabel(cls.nameEn), cls);
    if (cls.nameBn) classByName.set(normalizeLabel(cls.nameBn), cls);
  }

  const defaultSession =
    (input.sessionId ? sessionById.get(input.sessionId) : undefined) ??
    sessions.find((s) => s.isActive) ??
    sessions[0];

  const defaultClass = input.classId ? classById.get(input.classId) : undefined;

  if (!defaultSession && sessions.length === 0) {
    throw new AppError(404, 'No academic session found in database.');
  }

  const { rawRows } = parseStudentsCsvBuffer(fileBuffer);

  const usedEnrollmentKeys = new Set<string>(
    existingEnrollments.map(
      (e) => `${e.sessionId}::${e.classId}::${e.batchId ?? 'null'}::${e.rollNumber}`,
    ),
  );

  interface ResolvedRow {
    item: ParsedStudentCsvRow;
    session: (typeof sessions)[number];
    schoolClass: (typeof classes)[number];
    batchId: string | null;
  }

  const validRows: ResolvedRow[] = [];
  const errors: ImportRowError[] = [];

  for (const raw of rawRows) {
    const mapped = validateAndMapCsvRow(raw.rowNumber, raw.values);
    if (!mapped.ok) {
      errors.push({ rowNumber: raw.rowNumber, reason: mapped.error });
      continue;
    }

    const rowSession =
      (mapped.data.sessionName
        ? sessionById.get(mapped.data.sessionName) ??
          sessionByName.get(normalizeLabel(mapped.data.sessionName))
        : undefined) ?? defaultSession;

    if (!rowSession) {
      errors.push({
        rowNumber: raw.rowNumber,
        reason: `Row ${raw.rowNumber}: Session not found ("${mapped.data.sessionName ?? ''}").`,
      });
      continue;
    }

    const rowClass =
      (mapped.data.className
        ? classByName.get(normalizeLabel(mapped.data.className))
        : undefined) ?? defaultClass;

    if (!rowClass) {
      errors.push({
        rowNumber: raw.rowNumber,
        reason: `Row ${raw.rowNumber}: Class not found ("${mapped.data.className ?? ''}").`,
      });
      continue;
    }

    const resolvedBatchId =
      input.batchId ??
      batches.find((b) => b.classId === rowClass.id && b.sessionId === rowSession.id)?.id ??
      null;

    const enrollKey = `${rowSession.id}::${rowClass.id}::${resolvedBatchId ?? 'null'}::${mapped.data.rollNumber}`;
    if (usedEnrollmentKeys.has(enrollKey)) {
      errors.push({
        rowNumber: raw.rowNumber,
        reason: `Row ${raw.rowNumber}: Duplicate rollNumber (${mapped.data.rollNumber}) in ${rowClass.nameEn} (${rowSession.name}).`,
      });
      continue;
    }

    usedEnrollmentKeys.add(enrollKey);
    validRows.push({
      item: mapped.data,
      session: rowSession,
      schoolClass: rowClass,
      batchId: resolvedBatchId,
    });
  }

  const reservedCodes = new Set<string>();
  const baseStudentCount = await prisma.student.count();
  const createdStudents: ImportedStudentResult[] = [];

  for (const entry of validRows) {
    const { item, session, schoolClass, batchId } = entry;
    const studentCode = await generateUniqueStudentCode(
      session.name,
      reservedCodes,
      baseStudentCount + createdStudents.length,
    );
    const plainPassword = generateInitialPassword();
    const passwordHash = await bcrypt.hash(plainPassword, 10);

    try {
      const created = await prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            userId: studentCode,
            phone: item.phone,
            passwordHash,
            role: UserRole.STUDENT,
            isActive: true,
          },
        });

        const student = await tx.student.create({
          data: {
            userId: user.id,
            studentCode,
            nameEn: item.nameEn,
            nameBn: item.nameBn,
            dob: item.dob,
            birthRegNo: item.birthRegNo,
            bloodGroup: item.bloodGroup,
            guardianNameEn: item.guardianNameEn,
            guardianNameBn: item.guardianNameBn,
            guardianPhone: item.guardianPhone,
            guardianRelation: item.guardianRelation,
            addressEn: item.addressEn,
            addressBn: item.addressBn,
          },
        });

        await tx.enrollment.create({
          data: {
            studentId: student.id,
            sessionId: session.id,
            classId: schoolClass.id,
            batchId,
            rollNumber: item.rollNumber,
          },
        });

        return student;
      });

      createdStudents.push({
        rowNumber: item.rowNumber,
        sessionId: session.id,
        classId: schoolClass.id,
        className: schoolClass.nameBn || schoolClass.nameEn,
        rollNumber: item.rollNumber,
        studentId: created.id,
        studentCode: created.studentCode,
        nameBn: created.nameBn,
        nameEn: created.nameEn,
        guardianPhone: created.guardianPhone,
        initialPassword: plainPassword,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Database insert failed.';
      errors.push({
        rowNumber: item.rowNumber,
        reason: `Row ${item.rowNumber} (roll ${item.rollNumber}): ${message}`,
      });
    }
  }

  return {
    totalRows: rawRows.length,
    importedCount: createdStudents.length,
    failedCount: errors.length,
    imported: createdStudents,
    errors,
  };
}