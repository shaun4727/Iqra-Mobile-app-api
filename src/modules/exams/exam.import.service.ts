import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/app-error.js';
import { recalculateExamResults } from './exam.service.js';
import {
  fetchPublicGoogleSheetBuffer,
  normalizeDigitsToEnglish,
  parseMarkOrZero,
  readMatrixFromWorkbookBuffer,
} from './exam.sheet.js';

interface MatchedSubjectColumn {
  colIndex: number;
  subjectId: string;
  fullMarks: number;
}

function normalizeLabel(value: unknown): string {
  return normalizeDigitsToEnglish(String(value ?? ''))
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function detectHeaderAndSubjectColumns(
  matrix: unknown[][],
  examSubjects: Array<{
    subjectId: string;
    fullMarks: number;
    subject: { nameEn: string; nameBn: string; code: string | null };
  }>,
): {
  rollColIndex: number;
  dataStartRowIndex: number;
  matchedColumns: MatchedSubjectColumn[];
} {
  let rollColIndex = -1;
  let headerRowIndex = -1;

  for (let r = 0; r < Math.min(matrix.length, 6); r++) {
    const row = matrix[r] ?? [];
    for (let c = 0; c < row.length; c++) {
      const cell = normalizeLabel(row[c]);
      if (
        cell === 'roll' ||
        cell === 'roll no' ||
        cell === 'roll number' ||
        cell === 'রোল' ||
        cell === 'রোল নং'
      ) {
        rollColIndex = c;
        headerRowIndex = r;
        break;
      }
    }
    if (headerRowIndex !== -1) break;
  }

  if (rollColIndex === -1 || headerRowIndex === -1) {
    throw new AppError(
      400,
      'Could not find a "roll" / "রোল" header column in the sheet.',
    );
  }

  const headerRow = matrix[headerRowIndex] ?? [];
  const fullMarksRow = headerRowIndex > 0 ? (matrix[headerRowIndex - 1] ?? []) : [];

  const matchedColumns: MatchedSubjectColumn[] = [];
  const usedSubjectIds = new Set<string>();

  for (let c = 0; c < headerRow.length; c++) {
    if (c === rollColIndex) continue;
    const colLabel = normalizeLabel(headerRow[c]);
    if (!colLabel) continue;

    const matchedExamSub = examSubjects.find((es) => {
      if (usedSubjectIds.has(es.subjectId)) return false;
      const candidates = [
        normalizeLabel(es.subject.nameBn),
        normalizeLabel(es.subject.nameEn),
        es.subject.code ? normalizeLabel(es.subject.code) : '',
      ].filter(Boolean);
      return candidates.includes(colLabel);
    });

    if (matchedExamSub) {
      usedSubjectIds.add(matchedExamSub.subjectId);
      const parsedFullMarks = Number(fullMarksRow[c]);
      const effectiveFullMarks =
        Number.isFinite(parsedFullMarks) && parsedFullMarks > 0
          ? parsedFullMarks
          : matchedExamSub.fullMarks;

      matchedColumns.push({
        colIndex: c,
        subjectId: matchedExamSub.subjectId,
        fullMarks: effectiveFullMarks,
      });
    }
  }

  if (matchedColumns.length === 0) {
    throw new AppError(
      400,
      'No exam subject columns matched the sheet headers.',
    );
  }

  return {
    rollColIndex,
    dataStartRowIndex: headerRowIndex + 1,
    matchedColumns,
  };
}

export async function importExamMarksFromSource(
  examId: string,
  options: {
    fileBuffer?: Buffer;
    googleSheetUrl?: string;
    sheetName?: string;
    batchId?: string;
  },
) {
  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    include: {
      subjects: {
        include: {
          subject: {
            select: { id: true, nameEn: true, nameBn: true, code: true },
          },
        },
      },
    },
  });

  if (!exam) {
    throw new AppError(404, 'Exam not found.');
  }

  const sourceBuffer = options.fileBuffer
    ? options.fileBuffer
    : options.googleSheetUrl
      ? await fetchPublicGoogleSheetBuffer(options.googleSheetUrl, options.sheetName)
      : null;

  if (!sourceBuffer) {
    throw new AppError(400, 'Provide an uploaded file or a public Google Sheet URL.');
  }

  const matrix = readMatrixFromWorkbookBuffer(sourceBuffer, options.sheetName);
console.log('MATRIX_HEAD:', matrix.slice(0, 5))
  const enrollmentWhere: {
    sessionId: string;
    classId: string;
    batchId?: string;
  } = {
    sessionId: exam.sessionId,
    classId: exam.classId,
  };
  if (options.batchId) {
    enrollmentWhere.batchId = options.batchId;
  }

  const enrollments = await prisma.enrollment.findMany({
    where: enrollmentWhere,
    select: { studentId: true, rollNumber: true },
  });

  const studentByRoll = new Map<number, string>();
  for (const enr of enrollments) {
    studentByRoll.set(enr.rollNumber, enr.studentId);
  }

  const examSubjectBySubjectId = new Map(
    exam.subjects.map((es) => [es.subjectId, es]),
  );

  const { rollColIndex, dataStartRowIndex, matchedColumns } =
    detectHeaderAndSubjectColumns(
      matrix,
      exam.subjects.map((es) => ({
        subjectId: es.subjectId,
        fullMarks: Number(es.fullMarks),
        subject: es.subject,
      })),
    );

  // শীটে থাকা পূর্ণমান যদি ExamSubject.fullMarks-এর চেয়ে ভিন্ন ও বৈধ হয়, আপডেট করা
  for (const col of matchedColumns) {
    const es = examSubjectBySubjectId.get(col.subjectId);
    if (es && Number(es.fullMarks) !== col.fullMarks) {
      await prisma.examSubject.update({
        where: { id: es.id },
        data: { fullMarks: col.fullMarks },
      });
    }
  }

  let processedStudents = 0;
  let savedMarkEntries = 0;
  const unmatchedRolls: Array<{ rowNumber: number; rollRaw: string }> = [];

  for (let r = dataStartRowIndex; r < matrix.length; r++) {
    const row = matrix[r] ?? [];
    const rollRaw = normalizeDigitsToEnglish(String(row[rollColIndex] ?? ''));
    if (!rollRaw) continue;

    const rollNumber = Number.parseInt(rollRaw, 10);
    if (!Number.isInteger(rollNumber) || rollNumber <= 0) {
      unmatchedRolls.push({ rowNumber: r + 1, rollRaw: String(row[rollColIndex] ?? '') });
      continue;
    }

    const studentId = studentByRoll.get(rollNumber);
    if (!studentId) {
      unmatchedRolls.push({ rowNumber: r + 1, rollRaw: String(rollNumber) });
      continue;
    }

    processedStudents += 1;

    for (const col of matchedColumns) {
      const examSubject = examSubjectBySubjectId.get(col.subjectId);
      if (!examSubject) continue;

      const marksObtained = parseMarkOrZero(row[col.colIndex]);

      const existing = await prisma.examMark.findFirst({
        where: {
          examSubjectId: examSubject.id,
          studentId,
        },
        select: { id: true },
      });

      if (existing) {
        await prisma.examMark.update({
          where: { id: existing.id },
          data: { marksObtained },
        });
      } else {
        await prisma.examMark.create({
          data: {
            examSubjectId: examSubject.id,
            studentId,
            marksObtained,
            gradePoint: 0,
            letterGrade: 'F',
            isPassed: false,
          },
        });
      }
      savedMarkEntries += 1;
    }
  }

  const results = await recalculateExamResults(examId);

  return {
    examId,
    matchedSubjectsCount: matchedColumns.length,
    processedStudents,
    savedMarkEntries,
    unmatchedRolls,
    results,
  };
}