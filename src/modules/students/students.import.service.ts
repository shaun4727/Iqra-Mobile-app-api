// src/modules/students/students.import.service.ts
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { UserRole } from '../../generated/prisma/enums.js';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/app-error.js';
import {
    parseStudentsCsvBuffer,
    validateAndMapCsvRow,
    type ParsedStudentCsvRow,
} from './students.csv.js';
import type { ImportStudentsCsvInput } from './students.import.schema.js';

export interface ImportedStudentResult {
  rowNumber: number;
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
  const [session, schoolClass] = await Promise.all([
    prisma.session.findUnique({ where: { id: input.sessionId } }),
    prisma.class.findUnique({ where: { id: input.classId } }),
  ]);

  if (!session) throw new AppError(404, 'Selected academic session not found.');
  if (!schoolClass) throw new AppError(404, 'Selected class not found.');

  let targetBatch = input.batchId
    ? await prisma.batch.findUnique({ where: { id: input.batchId } })
    : await prisma.batch.findFirst({
        where: { classId: schoolClass.id, sessionId: session.id },
        orderBy: { id: 'asc' },
      });

  if (!targetBatch) {
    throw new AppError(
      404,
      'No batch found for the selected session and class. Please create a batch first.',
    );
  }

  if (targetBatch.classId !== schoolClass.id || targetBatch.sessionId !== session.id) {
    throw new AppError(400, 'Selected batch does not belong to the chosen class and session.');
  }

  const { rawRows } = parseStudentsCsvBuffer(fileBuffer);

  const existingEnrollments = await prisma.enrollment.findMany({
    where: {
      sessionId: session.id,
      classId: schoolClass.id,
      batchId: targetBatch.id,
    },
    select: { rollNumber: true },
  });

  const usedRolls = new Set<number>(existingEnrollments.map((e) => e.rollNumber));
  const validRows: ParsedStudentCsvRow[] = [];
  const errors: ImportRowError[] = [];

  for (const raw of rawRows) {
    const mapped = validateAndMapCsvRow(raw.rowNumber, raw.values);
    if (!mapped.ok) {
      errors.push({ rowNumber: raw.rowNumber, reason: mapped.error });
      continue;
    }

    if (usedRolls.has(mapped.data.rollNumber)) {
      errors.push({
        rowNumber: raw.rowNumber,
        reason: `Row ${raw.rowNumber}: Duplicate rollNumber (${mapped.data.rollNumber}) in this session, class, and batch.`,
      });
      continue;
    }

    usedRolls.add(mapped.data.rollNumber);
    validRows.push(mapped.data);
  }

  const reservedCodes = new Set<string>();
  const baseStudentCount = await prisma.student.count();
  const createdStudents: ImportedStudentResult[] = [];

  for (const item of validRows) {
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
            addressEn: item.addressEn,
            addressBn: item.addressBn,
          },
        });

        await tx.enrollment.create({
          data: {
            studentId: student.id,
            sessionId: session.id,
            classId: schoolClass.id,
            batchId: targetBatch!.id,
            rollNumber: item.rollNumber,
          },
        });

        return student;
      });

      createdStudents.push({
        rowNumber: item.rowNumber,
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
    session: { id: session.id, name: session.name },
    class: { id: schoolClass.id, nameEn: schoolClass.nameEn, nameBn: schoolClass.nameBn },
    batch: { id: targetBatch.id, nameEn: targetBatch.nameEn, nameBn: targetBatch.nameBn },
    totalRows: rawRows.length,
    importedCount: createdStudents.length,
    failedCount: errors.length,
    imported: createdStudents,
    errors,
  };
}