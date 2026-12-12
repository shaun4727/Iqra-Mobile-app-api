import { prisma } from '../../lib/prisma.js';
import { UserRole } from '../../generated/prisma/enums.js';
import { AppError } from '../../utils/app-error.js';
import type {
  CreateExamInput,
  PublishExamInput,
  SubmitMarksInput,
} from './exam.schema.js';

interface SubjectGradeResult {
  gradePoint: number;
  letterGrade: string;
  isPassed: boolean;
}

function calculateSubjectGrade(
  marksObtained: number,
  fullMarks: number,
  passMarks: number,
): SubjectGradeResult {
  const percentage = fullMarks > 0 ? (marksObtained / fullMarks) * 100 : 0;
  const passedByMarks = marksObtained >= passMarks && percentage >= 33;

  if (!passedByMarks) {
    return { gradePoint: 0, letterGrade: 'F', isPassed: false };
  }
  if (percentage >= 80) return { gradePoint: 5.0, letterGrade: 'A+', isPassed: true };
  if (percentage >= 70) return { gradePoint: 4.0, letterGrade: 'A', isPassed: true };
  if (percentage >= 60) return { gradePoint: 3.5, letterGrade: 'A-', isPassed: true };
  if (percentage >= 50) return { gradePoint: 3.0, letterGrade: 'B', isPassed: true };
  if (percentage >= 40) return { gradePoint: 2.0, letterGrade: 'C', isPassed: true };
  return { gradePoint: 1.0, letterGrade: 'D', isPassed: true };
}

function calculateOverallLetterGrade(gpa: number, passedAllCompulsory: boolean): string {
  if (!passedAllCompulsory || gpa <= 0) return 'F';
  if (gpa >= 5.0) return 'A+';
  if (gpa >= 4.0) return 'A';
  if (gpa >= 3.5) return 'A-';
  if (gpa >= 3.0) return 'B';
  if (gpa >= 2.0) return 'C';
  if (gpa >= 1.0) return 'D';
  return 'F';
}

export async function createExam(input: CreateExamInput, _actorUserId: string) {
  const [session, schoolClass] = await Promise.all([
    prisma.session.findUnique({ where: { id: input.sessionId } }),
    prisma.class.findUnique({ where: { id: input.classId } }),
  ]);

  if (!session) throw new AppError(404, 'Academic session not found.');
  if (!schoolClass) throw new AppError(404, 'Class not found.');

  const subjectIds = input.subjects.map((s) => s.subjectId);
  const subjects = await prisma.subject.findMany({
    where: { id: { in: subjectIds } },
  });

  if (subjects.length !== subjectIds.length) {
    throw new AppError(404, 'One or more subjects were not found.');
  }

  for (const sub of input.subjects) {
    if (sub.passMarks > sub.fullMarks) {
      throw new AppError(400, 'Pass marks cannot exceed full marks.');
    }
  }

  return prisma.$transaction(async (tx) => {
    const exam = await tx.exam.create({
      data: {
        nameEn: input.nameEn,
        nameBn: input.nameBn,
        sessionId: input.sessionId,
        classId: input.classId,
      },
    });

    for (const sub of input.subjects) {
      await tx.examSubject.create({
        data: {
          examId: exam.id,
          subjectId: sub.subjectId,
          fullMarks: sub.fullMarks,
          passMarks: sub.passMarks,
        },
      });
    }

    return tx.exam.findUnique({
      where: { id: exam.id },
      include: {
        session: true,
        class: true,
        subjects: {
          include: { subject: true },
        },
      },
    });
  });
}

export async function recalculateExamResults(examId: string) {
  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    include: {
      subjects: {
        include: { subject: true },
      },
    },
  });

  if (!exam) throw new AppError(404, 'Exam not found.');

  const examSubjectById = new Map(exam.subjects.map((es) => [es.id, es]));
  const examSubjectIds = exam.subjects.map((es) => es.id);

  const currentMarks =
    examSubjectIds.length > 0
      ? await prisma.examMark.findMany({
          where: { examSubjectId: { in: examSubjectIds } },
        })
      : [];

  // প্রতিটি Mark-এর গ্রেড, GPA ও isPassed হালনাগাদ করা
  for (const mark of currentMarks) {
    const es = examSubjectById.get(mark.examSubjectId);
    if (!es) continue;

    const gradeInfo = calculateSubjectGrade(
      Number(mark.marksObtained),
      Number(es.fullMarks),
      Number(es.passMarks),
    );

    await prisma.examMark.update({
      where: { id: mark.id },
      data: {
        gradePoint: gradeInfo.gradePoint,
        letterGrade: gradeInfo.letterGrade,
        isPassed: gradeInfo.isPassed,
      },
    });
  }

  const updatedMarks =
    examSubjectIds.length > 0
      ? await prisma.examMark.findMany({
          where: { examSubjectId: { in: examSubjectIds } },
        })
      : [];

  const byStudent = new Map<string, typeof updatedMarks>();
  for (const m of updatedMarks) {
    const list = byStudent.get(m.studentId) ?? [];
    list.push(m);
    byStudent.set(m.studentId, list);
  }

  interface StudentSummaryCalc {
    studentId: string;
    totalMarks: number;
    gpa: number;
    letterGrade: string;
    isPassed: boolean;
  }

  const summaries: StudentSummaryCalc[] = [];

  for (const [studentId, studentMarks] of byStudent.entries()) {
    let totalMarks = 0;
    let totalGradePoints = 0;
    let subjectCount = 0;
    let failedCompulsory = false;
    let anySubjectFailed = false;

    for (const m of studentMarks) {
      const es = examSubjectById.get(m.examSubjectId);
      if (!es) continue;

      const obtained = Number(m.marksObtained);
      totalMarks += obtained;

      const gradeInfo = calculateSubjectGrade(
        obtained,
        Number(es.fullMarks),
        Number(es.passMarks),
      );

      totalGradePoints += gradeInfo.gradePoint;
      subjectCount += 1;

      if (!gradeInfo.isPassed) {
        anySubjectFailed = true;
        if (es.subject.isCompulsory) {
          failedCompulsory = true;
        }
      }
    }

    const passedAll = !failedCompulsory && !anySubjectFailed && subjectCount > 0;
    const rawGpa =
      passedAll && subjectCount > 0
        ? Number((totalGradePoints / subjectCount).toFixed(2))
        : 0;
    const finalGpa = failedCompulsory ? 0 : rawGpa;
    const letterGrade = calculateOverallLetterGrade(finalGpa, passedAll);

    summaries.push({
      studentId,
      totalMarks: Number(totalMarks.toFixed(2)),
      gpa: finalGpa,
      letterGrade,
      isPassed: passedAll,
    });
  }

  // পাস করা শিক্ষার্থীদের GPA ও Total Marks অনুযায়ী Merit Rank নির্ধারণ
  const passedList = summaries
    .filter((s) => s.isPassed)
    .sort((a, b) => {
      if (b.gpa !== a.gpa) return b.gpa - a.gpa;
      return b.totalMarks - a.totalMarks;
    });

  const rankMap = new Map<string, number>();
  passedList.forEach((item, index) => {
    rankMap.set(item.studentId, index + 1);
  });

  for (const s of summaries) {
    const meritRank = s.isPassed ? (rankMap.get(s.studentId) ?? null) : null;

    await prisma.examResultSummary.upsert({
      where: {
        examId_studentId: {
          examId,
          studentId: s.studentId,
        },
      },
      update: {
        totalMarks: s.totalMarks,
        gpa: s.gpa,
        letterGrade: s.letterGrade,
        isPassed: s.isPassed,
        meritRank,
      },
      create: {
        examId,
        studentId: s.studentId,
        totalMarks: s.totalMarks,
        gpa: s.gpa,
        letterGrade: s.letterGrade,
        isPassed: s.isPassed,
        meritRank,
      },
    });
  }

  return prisma.examResultSummary.findMany({
    where: { examId },
    include: {
      student: {
        select: { id: true, studentCode: true, nameEn: true, nameBn: true },
      },
    },
    orderBy: [{ isPassed: 'desc' }, { gpa: 'desc' }, { totalMarks: 'desc' }],
  });
}

export async function submitExamMarks(
  examId: string,
  input: SubmitMarksInput,
  _actorUserId: string,
) {
  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    include: { subjects: true },
  });
  if (!exam) throw new AppError(404, 'Exam not found.');

  const examSubjectBySubjectId = new Map(exam.subjects.map((es) => [es.subjectId, es]));

  for (const entry of input.marks) {
    const examSubject = examSubjectBySubjectId.get(entry.subjectId);
    if (!examSubject) {
      throw new AppError(400, `Subject ${entry.subjectId} is not assigned to this exam.`);
    }

    const gradeInfo = calculateSubjectGrade(
      entry.marksObtained,
      Number(examSubject.fullMarks),
      Number(examSubject.passMarks),
    );

    const existing = await prisma.examMark.findFirst({
      where: {
        examSubjectId: examSubject.id,
        studentId: entry.studentId,
      },
      select: { id: true },
    });

    if (existing) {
      await prisma.examMark.update({
        where: { id: existing.id },
        data: {
          marksObtained: entry.marksObtained,
          gradePoint: gradeInfo.gradePoint,
          letterGrade: gradeInfo.letterGrade,
          isPassed: gradeInfo.isPassed,
        },
      });
    } else {
      await prisma.examMark.create({
        data: {
          examSubjectId: examSubject.id,
          studentId: entry.studentId,
          marksObtained: entry.marksObtained,
          gradePoint: gradeInfo.gradePoint,
          letterGrade: gradeInfo.letterGrade,
          isPassed: gradeInfo.isPassed,
        },
      });
    }
  }

  const results = await recalculateExamResults(examId);
  return { examId, results };
}

export async function publishExam(examId: string, input: PublishExamInput) {
  const exam = await prisma.exam.findUnique({ where: { id: examId } });
  if (!exam) throw new AppError(404, 'Exam not found.');

  const results = await recalculateExamResults(examId);
  const updatedExam = await prisma.exam.update({
    where: { id: examId },
    data: { isPublished: input.isPublished },
  });

  return { exam: updatedExam, results };
}

export async function getExamResults(examId: string, actor: { id: string; role: UserRole }) {
  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    include: {
      session: { select: { id: true, name: true } },
      class: { select: { id: true, nameEn: true, nameBn: true } },
      subjects: {
        include: {
          subject: { select: { id: true, nameEn: true, nameBn: true, code: true } },
        },
      },
    },
  });
  if (!exam) throw new AppError(404, 'Exam not found.');

  const examSubjectIds = exam.subjects.map((es) => es.id);
  const examSubjectMap = new Map(exam.subjects.map((es) => [es.id, es]));

  if (actor.role === UserRole.STUDENT) {
    if (!exam.isPublished) {
      throw new AppError(403, 'Exam results have not been published yet.');
    }

    const student = await prisma.student.findUnique({
      where: { userId: actor.id },
      select: { id: true },
    });
    if (!student) throw new AppError(404, 'Student profile not found.');

    const [rawMarks, summary] = await Promise.all([
      examSubjectIds.length > 0
        ? prisma.examMark.findMany({
            where: { examSubjectId: { in: examSubjectIds }, studentId: student.id },
          })
        : Promise.resolve([]),
      prisma.examResultSummary.findFirst({
        where: { examId, studentId: student.id },
      }),
    ]);

    const marks = rawMarks.map((m) => ({
      ...m,
      subject: examSubjectMap.get(m.examSubjectId)?.subject ?? null,
    }));

    return { exam, summary, marks };
  }

  const [summaries, rawMarks] = await Promise.all([
    prisma.examResultSummary.findMany({
      where: { examId },
      include: {
        student: {
          select: { id: true, studentCode: true, nameEn: true, nameBn: true },
        },
      },
      orderBy: [{ isPassed: 'desc' }, { gpa: 'desc' }, { totalMarks: 'desc' }],
    }),
    examSubjectIds.length > 0
      ? prisma.examMark.findMany({
          where: { examSubjectId: { in: examSubjectIds } },
          include: {
            student: { select: { id: true, studentCode: true, nameEn: true, nameBn: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  const marks = rawMarks.map((m) => ({
    ...m,
    subject: examSubjectMap.get(m.examSubjectId)?.subject ?? null,
  }));

  return { exam, summaries, marks };
}