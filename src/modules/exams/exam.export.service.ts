import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/app-error.js';
import {
    buildExamResultExcelBuffer,
    type ExportStudentRow,
    type ExportSubjectMeta,
} from './exam.export.excel.js';
import {
    buildExamResultPdfBuffer,
    type PdfTemplateType,
} from './exam.export.pdf.js';

async function loadExamExportDataset(examId: string, batchId?: string, studentId?: string) {
  const [exam, institution] = await Promise.all([
    prisma.exam.findUnique({
      where: { id: examId },
      include: {
        session: { select: { id: true, name: true } },
        class: { select: { id: true, nameEn: true, nameBn: true } },
        subjects: {
          include: {
            subject: { select: { id: true, nameEn: true, nameBn: true } },
          },
        },
        resultSummaries: {
          include: {
            student: {
              select: { id: true, studentCode: true, nameEn: true, nameBn: true },
            },
          },
          orderBy: [{ isPassed: 'desc' }, { gpa: 'desc' }, { totalMarks: 'desc' }],
        },
      },
    }),
    prisma.institutionSetting.findFirst(),
  ]);

  if (!exam) {
    throw new AppError(404, 'Exam not found.');
  }

  const enrollments = await prisma.enrollment.findMany({
    where: {
      sessionId: exam.sessionId,
      classId: exam.classId,
      ...(batchId ? { batchId } : {}),
    },
    select: { studentId: true, rollNumber: true },
  });

  const rollByStudentId = new Map<string, number>();
  for (const enr of enrollments) {
    rollByStudentId.set(enr.studentId, enr.rollNumber);
  }

  const examSubjectIds = exam.subjects.map((es) => es.id);
  const rawMarks =
    examSubjectIds.length > 0
      ? await prisma.examMark.findMany({
          where: {
            examSubjectId: { in: examSubjectIds },
            ...(studentId ? { studentId } : {}),
          },
        })
      : [];

  const subjectIdByExamSubjectId = new Map(
    exam.subjects.map((es) => [es.id, es.subjectId]),
  );

  const marksByStudentAndSubject = new Map<
    string,
    Record<
      string,
      {
        marksObtained: number;
        letterGrade: string;
        gradePoint: number;
        isPassed: boolean;
      }
    >
  >();

  for (const m of rawMarks) {
    const subId = subjectIdByExamSubjectId.get(m.examSubjectId);
    if (!subId) continue;

    const existingMap = marksByStudentAndSubject.get(m.studentId) ?? {};
    existingMap[subId] = {
      marksObtained: Number(m.marksObtained),
      letterGrade: m.letterGrade,
      gradePoint: Number(m.gradePoint),
      isPassed: m.isPassed,
    };
    marksByStudentAndSubject.set(m.studentId, existingMap);
  }

  const subjects: ExportSubjectMeta[] = exam.subjects.map((es) => ({
    subjectId: es.subjectId,
    nameBn: es.subject.nameBn,
    nameEn: es.subject.nameEn,
    fullMarks: Number(es.fullMarks),
    passMarks: Number(es.passMarks),
  }));

  const filteredSummaries = exam.resultSummaries.filter((sum) => {
    if (studentId && sum.studentId !== studentId) return false;
    if (batchId && !rollByStudentId.has(sum.studentId)) return false;
    return true;
  });

  const rows: ExportStudentRow[] = filteredSummaries.map((sum) => ({
    studentId: sum.studentId,
    studentCode: sum.student.studentCode,
    rollNumber: rollByStudentId.get(sum.studentId) ?? null,
    nameBn: sum.student.nameBn,
    nameEn: sum.student.nameEn,
    marksBySubjectId: marksByStudentAndSubject.get(sum.studentId) ?? {},
    totalMarks: Number(sum.totalMarks),
    gpa: Number(sum.gpa),
    letterGrade: sum.letterGrade,
    isPassed: sum.isPassed,
    meritRank: sum.meritRank,
  }));

  return {
    institutionNameBn: institution?.nameBn ?? 'ইকরা মডেল একাডেমি',
    institutionAddressBn: institution?.addressBn ?? null,
    examNameBn: exam.nameBn,
    sessionName: exam.session.name,
    classNameBn: exam.class.nameBn,
    subjects,
    rows,
  };
}

export async function exportExamResultExcel(examId: string, batchId?: string): Promise<Buffer> {
  const dataset = await loadExamExportDataset(examId, batchId);
  return buildExamResultExcelBuffer(dataset);
}

export async function exportExamResultPdf(
  examId: string,
  options: { template: PdfTemplateType; batchId?: string; studentId?: string },
): Promise<Buffer> {
  const dataset = await loadExamExportDataset(examId, options.batchId, options.studentId);
  return buildExamResultPdfBuffer({
    template: options.template,
    ...dataset,
  });
}