import crypto from 'node:crypto';
import { prisma } from '../../lib/prisma.js';
import { InvoiceStatus, InvoiceType } from '../../generated/prisma/enums.js';

function generateInvoiceNo(): string {
  const stamp = Date.now().toString().slice(-6);
  const rand = crypto.randomInt(100, 999);
  return `INV-MON-${stamp}-${rand}`;
}

export function getDhakaCurrentYearMonth(referenceDate = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(referenceDate);

  const year = parts.find((p) => p.type === 'year')?.value ?? String(referenceDate.getFullYear());
  const month =
    parts.find((p) => p.type === 'month')?.value ??
    String(referenceDate.getMonth() + 1).padStart(2, '0');

  return `${year}-${month}`;
}

export async function generateMonthlyDuesForMonth(billingMonth?: string) {
  const targetMonth = billingMonth ?? getDhakaCurrentYearMonth();

    const activeEnrollments = await prisma.enrollment.findMany({
    where: {
      session: { isActive: true },
      student: { isActive: true },
    },
    include: {
      student: { select: { id: true, studentCode: true, nameEn: true } },
      class: { select: { id: true, nameEn: true, monthlyFee: true } },
    },
  });

  if (activeEnrollments.length === 0) {
    return {
      billingMonth: targetMonth,
      totalActiveEnrollments: 0,
      createdCount: 0,
      skippedExistingCount: 0,
      skippedZeroFeeCount: 0,
    };
  }

  const existingInvoices = await prisma.feeInvoice.findMany({
    where: {
      type: InvoiceType.MONTHLY,
      billingMonth: targetMonth,
      enrollmentId: { in: activeEnrollments.map((e) => e.id) },
    },
    select: { enrollmentId: true },
  });

  const existingEnrollmentIds = new Set(existingInvoices.map((inv) => inv.enrollmentId));

  const [yearStr, monthStr] = targetMonth.split('-');
  const dueDate = new Date(Date.UTC(Number(yearStr), Number(monthStr) - 1, 10, 17, 59, 59));

  let createdCount = 0;
  let skippedExistingCount = 0;
  let skippedZeroFeeCount = 0;

  for (const enrollment of activeEnrollments) {
    if (existingEnrollmentIds.has(enrollment.id)) {
      skippedExistingCount++;
      continue;
    }

    const monthlyFee = Number(enrollment.class.monthlyFee);
    if (monthlyFee <= 0) {
      skippedZeroFeeCount++;
      continue;
    }

    await prisma.feeInvoice.create({
      data: {
        invoiceNo: generateInvoiceNo(),
        studentId: enrollment.student.id,
        enrollmentId: enrollment.id,
        type: InvoiceType.MONTHLY,
        billingMonth: targetMonth,
        totalAmount: monthlyFee,
        paidAmount: 0,
        dueAmount: monthlyFee,
        status: InvoiceStatus.UNPAID,
        dueDate,
      },
    });

    existingEnrollmentIds.add(enrollment.id);
    createdCount++;
  }

  return {
    billingMonth: targetMonth,
    totalActiveEnrollments: activeEnrollments.length,
    createdCount,
    skippedExistingCount,
    skippedZeroFeeCount,
  };
}