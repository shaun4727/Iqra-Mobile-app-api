import crypto from 'node:crypto';
import { prisma } from '../../lib/prisma.js';
import {
  InvoiceStatus,
  InvoiceType,
  PaymentMethod,
  UserRole,
} from '../../generated/prisma/enums.js';
import { AppError } from '../../utils/app-error.js';
import type { CreatePaymentInput, ListInvoicesQuery } from './fees.schema.js';

function generateReceiptNo(): string {
  const stamp = Date.now().toString().slice(-6);
  const rand = crypto.randomInt(100, 999);
  return `RCP-${stamp}-${rand}`;
}

export async function collectFeePayment(input: CreatePaymentInput, collectorUserId: string) {
  const institution = await prisma.institutionSetting.findFirst();

  const result = await prisma.$transaction(async (tx) => {
    const invoice = await tx.feeInvoice.findUnique({
      where: { id: input.invoiceId },
      include: {
        student: {
          include: {
            user: { select: { phone: true } },
          },
        },
        enrollment: {
          include: {
            session: { select: { id: true, name: true } },
            class: { select: { id: true, nameEn: true, nameBn: true } },
            batch: { select: { id: true, nameEn: true, nameBn: true } },
          },
        },
      },
    });

    if (!invoice) {
      throw new AppError(404, 'Fee invoice not found.');
    }

    const totalAmount = Number(invoice.totalAmount);
    const currentPaid = Number(invoice.paidAmount);
    const currentDue = Number(invoice.dueAmount);
    const paymentAmount = Number(input.amountPaid);

    if (currentDue <= 0 || invoice.status === InvoiceStatus.PAID) {
      throw new AppError(400, 'This invoice is already fully paid.');
    }

    if (paymentAmount > currentDue) {
      throw new AppError(
        400,
        `Overpayment rejected. Payment amount (${paymentAmount}) exceeds remaining due (${currentDue}).`,
      );
    }

    const newPaidAmount = Number((currentPaid + paymentAmount).toFixed(2));
    const newDueAmount = Math.max(0, Number((totalAmount - newPaidAmount).toFixed(2)));
    const nextStatus =
      newDueAmount === 0 ? InvoiceStatus.PAID : InvoiceStatus.PARTIAL;

    const receiptNo = generateReceiptNo();
    const paidAt = new Date();

    const payment = await tx.feePayment.create({
      data: {
        receiptNo,
        invoiceId: invoice.id,
        studentId: invoice.studentId,
        amountPaid: paymentAmount,
        paymentMethod: input.paymentMethod as PaymentMethod,
        collectedById: collectorUserId,
        note: input.note ?? null,
        paidAt,
      },
    });

    const updatedInvoice = await tx.feeInvoice.update({
      where: { id: invoice.id },
      data: {
        paidAmount: newPaidAmount,
        dueAmount: newDueAmount,
        status: nextStatus,
      },
    });

    const institutionPayload = {
      nameEn: institution?.nameEn ?? 'Iqra Model Academy',
      nameBn: institution?.nameBn ?? 'ইকরা মডেল একাডেমি',
      addressEn: institution?.addressEn ?? null,
      addressBn: institution?.addressBn ?? null,
      phone: institution?.phone ?? null,
      logoUrl: institution?.logoUrl ?? null,
    };

    const paymentReceipt = {
      slipType: 'PAYMENT_RECEIPT' as const,
      receiptNo: payment.receiptNo,
      issuedAt: paidAt.toISOString(),
      institution: institutionPayload,
      student: {
        id: invoice.student.id,
        studentCode: invoice.student.studentCode,
        nameEn: invoice.student.nameEn,
        nameBn: invoice.student.nameBn,
        guardianNameEn: invoice.student.guardianNameEn,
        guardianNameBn: invoice.student.guardianNameBn,
        guardianPhone: invoice.student.guardianPhone,
      },
      academic: invoice.enrollment
        ? {
            session: invoice.enrollment.session.name,
            classEn: invoice.enrollment.class.nameEn,
            classBn: invoice.enrollment.class.nameBn,
            batchEn: invoice.enrollment.batch?.nameEn ?? null,
            batchBn: invoice.enrollment.batch?.nameBn ?? null,
            rollNumber: invoice.enrollment.rollNumber,
          }
        : null,
      invoice: {
        id: updatedInvoice.id,
        invoiceNo: updatedInvoice.invoiceNo,
        type: updatedInvoice.type,
        billingMonth: updatedInvoice.billingMonth,
        totalAmount: Number(updatedInvoice.totalAmount),
        paidAmount: Number(updatedInvoice.paidAmount),
        dueAmount: Number(updatedInvoice.dueAmount),
        status: updatedInvoice.status,
      },
      payment: {
        id: payment.id,
        receiptNo: payment.receiptNo,
        amountPaid: Number(payment.amountPaid),
        paymentMethod: payment.paymentMethod,
        note: payment.note,
        paidAt: payment.paidAt.toISOString(),
      },
    };

    return {
      invoice: {
        ...updatedInvoice,
        totalAmount: Number(updatedInvoice.totalAmount),
        paidAmount: Number(updatedInvoice.paidAmount),
        dueAmount: Number(updatedInvoice.dueAmount),
      },
      payment: {
        ...payment,
        amountPaid: Number(payment.amountPaid),
      },
      slip: paymentReceipt,
    };
  });

  return result;
}

export async function listFeeInvoices(
  query: ListInvoicesQuery,
  requester: { id: string; role: UserRole },
) {
  let enforcedStudentId = query.studentId;

  if (requester.role === UserRole.STUDENT) {
    const studentProfile = await prisma.student.findUnique({
      where: { userId: requester.id },
      select: { id: true },
    });

    if (!studentProfile) {
      throw new AppError(404, 'Student profile not found.');
    }
    enforcedStudentId = studentProfile.id;
  }

  const invoices = await prisma.feeInvoice.findMany({
    where: {
      ...(query.status ? { status: query.status as InvoiceStatus } : {}),
      ...(enforcedStudentId ? { studentId: enforcedStudentId } : {}),
      ...(query.enrollmentId ? { enrollmentId: query.enrollmentId } : {}),
      ...(query.billingMonth ? { billingMonth: query.billingMonth } : {}),
      ...(query.type ? { type: query.type as InvoiceType } : {}),
    },
    orderBy: [{ createdAt: 'desc' }],
    include: {
      student: {
        select: {
          id: true,
          studentCode: true,
          nameEn: true,
          nameBn: true,
          guardianPhone: true,
        },
      },
      enrollment: {
        select: {
          id: true,
          rollNumber: true,
          session: { select: { id: true, name: true } },
          class: { select: { id: true, nameEn: true, nameBn: true } },
          batch: { select: { id: true, nameEn: true, nameBn: true } },
        },
      },
      payments: {
        orderBy: { paidAt: 'desc' },
        select: {
          id: true,
          receiptNo: true,
          amountPaid: true,
          paymentMethod: true,
          note: true,
          paidAt: true,
        },
      },
    },
  });

  const formattedInvoices = invoices.map((inv) => ({
    ...inv,
    totalAmount: Number(inv.totalAmount),
    paidAmount: Number(inv.paidAmount),
    dueAmount: Number(inv.dueAmount),
    payments: inv.payments.map((p) => ({
      ...p,
      amountPaid: Number(p.amountPaid),
    })),
  }));

  const summary = formattedInvoices.reduce(
    (acc, inv) => {
      acc.totalInvoiced += inv.totalAmount;
      acc.totalPaid += inv.paidAmount;
      acc.totalDue += inv.dueAmount;
      return acc;
    },
    { totalInvoiced: 0, totalPaid: 0, totalDue: 0 },
  );

  return {
    summary: {
      count: formattedInvoices.length,
      totalInvoiced: Number(summary.totalInvoiced.toFixed(2)),
      totalPaid: Number(summary.totalPaid.toFixed(2)),
      totalDue: Number(summary.totalDue.toFixed(2)),
    },
    invoices: formattedInvoices,
  };
}