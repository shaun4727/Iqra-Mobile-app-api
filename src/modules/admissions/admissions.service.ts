import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../../lib/prisma.js';
import {
  InvoiceStatus,
  InvoiceType,
  PaymentMethod,
  UserRole,
} from '../../generated/prisma/enums.js';
import { AppError } from '../../utils/app-error.js';
import type { CreateAdmissionInput } from './admissions.schema.js';

function generateInitialPassword(): string {
  const pin = crypto.randomInt(1000, 9999);
  return `Iqra@${pin}`;
}

function getCurrentYearMonth(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function generateInvoiceNo(prefix: string): string {
  const stamp = Date.now().toString().slice(-6);
  const rand = crypto.randomInt(100, 999);
  return `${prefix}-${stamp}-${rand}`;
}

function generateReceiptNo(): string {
  const stamp = Date.now().toString().slice(-6);
  const rand = crypto.randomInt(100, 999);
  return `RCP-${stamp}-${rand}`;
}

async function generateUniqueStudentCode(sessionName: string): Promise<string> {
  const cleanYear = sessionName.replace(/\D/g, '').slice(0, 4) || String(new Date().getFullYear());
  const totalStudents = await prisma.student.count();

  for (let offset = 1; offset <= 1000; offset++) {
    const seq = String(totalStudents + offset).padStart(4, '0');
    const candidate = `STD-${cleanYear}-${seq}`;
    const exists = await prisma.student.findUnique({
      where: { studentCode: candidate },
      select: { id: true },
    });
    if (!exists) {
      return candidate;
    }
  }

  return `STD-${cleanYear}-${crypto.randomInt(10000, 99999)}`;
}

async function resolveRollNumber(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  params: {
    sessionId: string;
    classId: string;
    batchId: string;
    requestedRoll?: number;
  },
): Promise<number> {
  if (params.requestedRoll !== undefined) {
    const duplicate = await tx.enrollment.findFirst({
      where: {
        sessionId: params.sessionId,
        classId: params.classId,
        batchId: params.batchId,
        rollNumber: params.requestedRoll,
      },
      select: { id: true },
    });

    if (duplicate) {
      throw new AppError(
        409,
        `Roll number ${params.requestedRoll} is already assigned in this session, class, and batch.`,
      );
    }
    return params.requestedRoll;
  }

  const lastEnrollment = await tx.enrollment.findFirst({
    where: {
      sessionId: params.sessionId,
      classId: params.classId,
      batchId: params.batchId,
    },
    orderBy: { rollNumber: 'desc' },
    select: { rollNumber: true },
  });

  return (lastEnrollment?.rollNumber ?? 0) + 1;
}

export async function createDigitalAdmission(input: CreateAdmissionInput, actorUserId: string) {
  const [session, schoolClass, batch, institution] = await Promise.all([
    prisma.session.findUnique({ where: { id: input.sessionId } }),
    prisma.class.findUnique({ where: { id: input.classId } }),
    prisma.batch.findUnique({ where: { id: input.batchId } }),
    prisma.institutionSetting.findFirst(),
  ]);

  if (!session) {
    throw new AppError(404, 'Selected academic session not found.');
  }
  if (!schoolClass) {
    throw new AppError(404, 'Selected class not found.');
  }
  if (!batch) {
    throw new AppError(404, 'Selected batch not found.');
  }
  if (batch.classId !== schoolClass.id || batch.sessionId !== session.id) {
    throw new AppError(400, 'Selected batch does not belong to the chosen class and session.');
  }

  const studentCode = await generateUniqueStudentCode(session.name);
  const plainPassword = generateInitialPassword();
  const passwordHash = await bcrypt.hash(plainPassword, 10);
  const billingMonth = input.billingMonth ?? getCurrentYearMonth();

  const admissionFeeAmount = input.includeAdmissionFee ? Number(schoolClass.admissionFee) : 0;
  const monthlyFeeAmount = input.includeMonthlyFee ? Number(schoolClass.monthlyFee) : 0;
  const totalInvoiceAmount = admissionFeeAmount + monthlyFeeAmount;

  const initialPayAmount = input.initialPayment ? Number(input.initialPayment.amount) : 0;
  if (initialPayAmount > totalInvoiceAmount) {
    throw new AppError(
      400,
      `Initial payment (${initialPayAmount}) cannot exceed total invoiced amount (${totalInvoiceAmount}).`,
    );
  }

  const result = await prisma.$transaction(async (tx) => {
    const rollNumber = await resolveRollNumber(tx, {
      sessionId: session.id,
      classId: schoolClass.id,
      batchId: batch.id,
      requestedRoll: input.rollNumber,
    });

    const admissionTimestamp = new Date();
    const defaultDueDate = new Date(admissionTimestamp.getTime() + 10 * 24 * 60 * 60 * 1000);

    const user = await tx.user.create({
      data: {
        userId: studentCode,
        phone: input.phone ?? null,
        passwordHash,
        role: UserRole.STUDENT,
        isActive: true,
      },
    });

    const student = await tx.student.create({
      data: {
        userId: user.id,
        studentCode,
        nameEn: input.nameEn,
        nameBn: input.nameBn,
        guardianNameEn: input.guardianNameEn,
        guardianNameBn: input.guardianNameBn,
        guardianPhone: input.guardianPhone,
        addressEn: input.addressEn ?? null,
        addressBn: input.addressBn ?? null,
        photoUrl: input.photoUrl ?? null,
      },
    });

    const enrollment = await tx.enrollment.create({
      data: {
        studentId: student.id,
        sessionId: session.id,
        classId: schoolClass.id,
        batchId: batch.id,
        rollNumber,
      },
    });

    const createdInvoices: Array<{
      id: string;
      invoiceNo: string;
      type: InvoiceType;
      billingMonth: string | null;
      totalAmount: number;
      paidAmount: number;
      dueAmount: number;
      status: InvoiceStatus;
      dueDate: Date;
    }> = [];

    const invoiceSpecs: Array<{
      invoiceNo: string;
      type: InvoiceType;
      amount: number;
      month: string | null;
    }> = [];

    if (input.includeAdmissionFee && admissionFeeAmount > 0) {
      invoiceSpecs.push({
        invoiceNo: generateInvoiceNo('INV-ADM'),
        type: InvoiceType.ADMISSION,
        amount: admissionFeeAmount,
        month: billingMonth,
      });
    }

    if (input.includeMonthlyFee && monthlyFeeAmount > 0) {
      invoiceSpecs.push({
        invoiceNo: generateInvoiceNo('INV-MON'),
        type: InvoiceType.MONTHLY,
        amount: monthlyFeeAmount,
        month: billingMonth,
      });
    }

    let remainingPayment = initialPayAmount;
    const paymentRecords: Array<{
      id: string;
      receiptNo: string;
      invoiceId: string;
      amountPaid: number;
      paymentMethod: PaymentMethod;
      paidAt: Date;
    }> = [];

    const receiptNo = generateReceiptNo();

    for (const spec of invoiceSpecs) {
      const allocated = Math.min(remainingPayment, spec.amount);
      remainingPayment -= allocated;

      const dueAmount = Math.max(0, spec.amount - allocated);
      const status =
        allocated >= spec.amount
          ? InvoiceStatus.PAID
          : allocated > 0
            ? InvoiceStatus.PARTIAL
            : InvoiceStatus.UNPAID;

      const inv = await tx.feeInvoice.create({
        data: {
          invoiceNo: spec.invoiceNo,
          studentId: student.id,
          enrollmentId: enrollment.id,
          type: spec.type,
          billingMonth: spec.month,
          totalAmount: spec.amount,
          paidAmount: allocated,
          dueAmount,
          status,
          dueDate: defaultDueDate,
        },
      });

      if (allocated > 0 && input.initialPayment) {
        const payment = await tx.feePayment.create({
          data: {
            receiptNo,
            invoiceId: inv.id,
            studentId: student.id,
            amountPaid: allocated,
            paymentMethod: input.initialPayment.method as PaymentMethod,
            collectedById: actorUserId,
            note: input.initialPayment.note ?? null,
            paidAt: admissionTimestamp,
          },
        });

        paymentRecords.push({
          id: payment.id,
          receiptNo: payment.receiptNo,
          invoiceId: inv.id,
          amountPaid: Number(payment.amountPaid),
          paymentMethod: payment.paymentMethod,
          paidAt: payment.paidAt,
        });
      }

      createdInvoices.push({
        id: inv.id,
        invoiceNo: inv.invoiceNo,
        type: inv.type,
        billingMonth: inv.billingMonth,
        totalAmount: Number(inv.totalAmount),
        paidAmount: Number(inv.paidAmount),
        dueAmount: Number(inv.dueAmount),
        status: inv.status,
        dueDate: inv.dueDate,
      });
    }

    const totalPaid = createdInvoices.reduce((acc, item) => acc + item.paidAmount, 0);
    const totalDue = createdInvoices.reduce((acc, item) => acc + item.dueAmount, 0);

    const institutionPayload = {
      nameEn: institution?.nameEn ?? 'Iqra Model Academy',
      nameBn: institution?.nameBn ?? 'ইকরা মডেল একাডেমি',
      addressEn: institution?.addressEn ?? null,
      addressBn: institution?.addressBn ?? null,
      phone: institution?.phone ?? null,
      logoUrl: institution?.logoUrl ?? null,
    };

    const admissionFormSlip = {
      slipType: 'ADMISSION_FORM' as const,
      institution: institutionPayload,
      admissionDate: admissionTimestamp.toISOString(),
      student: {
        id: student.id,
        studentCode: student.studentCode,
        nameEn: student.nameEn,
        nameBn: student.nameBn,
        phone: user.phone,
        guardianNameEn: student.guardianNameEn,
        guardianNameBn: student.guardianNameBn,
        guardianPhone: student.guardianPhone,
        addressEn: student.addressEn,
        addressBn: student.addressBn,
      },
      academic: {
        session: { id: session.id, name: session.name },
        class: { id: schoolClass.id, nameEn: schoolClass.nameEn, nameBn: schoolClass.nameBn },
        batch: { id: batch.id, nameEn: batch.nameEn, nameBn: batch.nameBn },
        rollNumber: enrollment.rollNumber,
      },
    };

    const paymentReceiptSlip = {
      slipType: 'PAYMENT_RECEIPT' as const,
      institution: institutionPayload,
      receiptNo: initialPayAmount > 0 ? receiptNo : null,
      issuedAt: admissionTimestamp.toISOString(),
      student: {
        studentCode: student.studentCode,
        nameEn: student.nameEn,
        nameBn: student.nameBn,
        guardianPhone: student.guardianPhone,
      },
      academic: {
        session: session.name,
        classEn: schoolClass.nameEn,
        classBn: schoolClass.nameBn,
        batchEn: batch.nameEn,
        batchBn: batch.nameBn,
        rollNumber: enrollment.rollNumber,
      },
      invoices: createdInvoices,
      payments: paymentRecords,
      summary: {
        totalInvoiced: totalInvoiceAmount,
        totalPaid,
        totalDue,
        paymentMethod: initialPayAmount > 0 ? input.initialPayment?.method ?? null : null,
      },
    };

    const loginCredentialsSlip = {
      slipType: 'LOGIN_CREDENTIALS' as const,
      institution: institutionPayload,
      student: {
        studentCode: student.studentCode,
        nameEn: student.nameEn,
        nameBn: student.nameBn,
        rollNumber: enrollment.rollNumber,
      },
      credentials: {
        userId: student.studentCode,
        role: UserRole.STUDENT,
        initialPassword: plainPassword,
      },
      securityNote: 'Please change your password after your first login.',
    };

    return {
      student,
      enrollment,
      invoices: createdInvoices,
      payments: paymentRecords,
      slips: {
        paymentReceipt: paymentReceiptSlip,
        admissionForm: admissionFormSlip,
        loginCredentials: loginCredentialsSlip,
      },
    };
  });

  return result;
}