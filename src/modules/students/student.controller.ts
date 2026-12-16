import type { Request, Response } from 'express';
import { prisma } from '../../lib/prisma.js';

export async function getStudentsClassWise(req: Request, res: Response) {
  try {
    const classId =
      typeof req.query.classId === 'string' ? req.query.classId.trim() : '';
    const sessionId =
      typeof req.query.sessionId === 'string' ? req.query.sessionId.trim() : '';
    const batchId =
      typeof req.query.batchId === 'string' ? req.query.batchId.trim() : '';
    const search =
      typeof req.query.search === 'string' ? req.query.search.trim() : '';

    if (!classId) {
      res.status(400).json({
        success: false,
        message: 'classId query parameter is required.',
      });
      return;
    }

    const enrollments = await prisma.enrollment.findMany({
      where: {
        classId,
        ...(sessionId ? { sessionId } : {}),
        ...(batchId ? { batchId } : {}),
        student: {
          isActive: true,
          ...(search
            ? {
                OR: [
                  { studentCode: { contains: search, mode: 'insensitive' } },
                  { nameEn: { contains: search, mode: 'insensitive' } },
                  { nameBn: { contains: search, mode: 'insensitive' } },
                  { guardianPhone: { contains: search } },
                  {
                    user: {
                      is: {
                        userId: { contains: search, mode: 'insensitive' },
                      },
                    },
                  },
                ],
              }
            : {}),
        },
      },
      orderBy: [{ rollNumber: 'asc' }, { admittedAt: 'asc' }],
      include: {
        student: {
          include: {
            user: {
              select: {
                id: true,
                userId: true,
                phone: true,
                role: true,
                isActive: true,
                createdAt: true,
              },
            },
          },
        },
        session: {
          select: {
            id: true,
            name: true,
            isActive: true,
          },
        },
        class: {
          select: {
            id: true,
            nameEn: true,
            nameBn: true,
          },
        },
        batch: {
          select: {
            id: true,
            nameEn: true,
            nameBn: true,
            scheduleSummary: true,
          },
        },
      },
    });

    const students = enrollments.map((enrollment) => ({
      id: enrollment.student.id,
      studentCode: enrollment.student.studentCode,
      nameEn: enrollment.student.nameEn,
      nameBn: enrollment.student.nameBn,
      dob: enrollment.student.dob,
      bloodGroup: enrollment.student.bloodGroup,
      guardianNameEn: enrollment.student.guardianNameEn,
      guardianNameBn: enrollment.student.guardianNameBn,
      guardianPhone: enrollment.student.guardianPhone,
      guardianRelation: enrollment.student.guardianRelation,
      addressBn: enrollment.student.addressBn,
      addressEn: enrollment.student.addressEn,
      isActive: enrollment.student.isActive,
      enrollment: {
        id: enrollment.id,
        rollNumber: enrollment.rollNumber,
        admittedAt: enrollment.admittedAt,
        session: enrollment.session,
        class: enrollment.class,
        batch: enrollment.batch,
      },
      credentials: {
        userId: enrollment.student.user?.userId ?? null,
        loginIdentifier: enrollment.student.studentCode,
        phone:
          enrollment.student.user?.phone ?? enrollment.student.guardianPhone,
        accountActive: enrollment.student.user?.isActive ?? true,
      },
    }));

    res.status(200).json({
      success: true,
      data: {
        classId,
        sessionId: sessionId || null,
        batchId: batchId || null,
        search: search || null,
        count: students.length,
        students,
      },
    });
  } catch (error) {
    console.error('Error in getStudentsClassWise:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch class-wise students.',
    });
  }
}