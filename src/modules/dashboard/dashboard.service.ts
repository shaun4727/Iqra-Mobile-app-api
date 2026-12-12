import { prisma } from '../../lib/prisma.js';
import { AttendanceStatus, InvoiceStatus } from '../../generated/prisma/enums.js';

function getDhakaDateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = Number(parts.find((p) => p.type === 'year')?.value ?? date.getUTCFullYear());
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? date.getUTCMonth() + 1);
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? date.getUTCDate());

  return { year, month, day };
}

function dhakaStartOfDayUtc(year: number, month: number, day: number): Date {
  // Asia/Dhaka is UTC+06:00 (00:00 BDT = previous day 18:00 UTC)
  return new Date(Date.UTC(year, month - 1, day, -6, 0, 0, 0));
}

function formatYearMonth(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export async function getAdminDashboardSummary() {
  const now = new Date();
  const { year, month, day } = getDhakaDateParts(now);

  const todayStart = dhakaStartOfDayUtc(year, month, day);
  const tomorrowStart = dhakaStartOfDayUtc(year, month, day + 1);
  const last30DaysStart = dhakaStartOfDayUtc(year, month, day - 29);
  const currentMonthStart = dhakaStartOfDayUtc(year, month, 1);
  const sixMonthsAgoStart = dhakaStartOfDayUtc(year, month - 5, 1);

  const [
    todayAgg,
    last30DaysAgg,
    currentMonthAgg,
    last6MonthsPayments,
    duesAgg,
    activeStudentsCount,
    activeSessionEnrollmentsCount,
    todayAttendanceGroups,
  ] = await Promise.all([
    prisma.feePayment.aggregate({
      where: { paidAt: { gte: todayStart, lt: tomorrowStart } },
      _sum: { amountPaid: true },
      _count: { id: true },
    }),
    prisma.feePayment.aggregate({
      where: { paidAt: { gte: last30DaysStart, lt: tomorrowStart } },
      _sum: { amountPaid: true },
      _count: { id: true },
    }),
    prisma.feePayment.aggregate({
      where: { paidAt: { gte: currentMonthStart, lt: tomorrowStart } },
      _sum: { amountPaid: true },
      _count: { id: true },
    }),
    prisma.feePayment.findMany({
      where: { paidAt: { gte: sixMonthsAgoStart, lt: tomorrowStart } },
      select: { amountPaid: true, paidAt: true },
    }),
    prisma.feeInvoice.aggregate({
      where: {
        status: { in: [InvoiceStatus.UNPAID, InvoiceStatus.PARTIAL] },
      },
      _sum: { dueAmount: true },
      _count: { id: true },
    }),
    prisma.student.count({
      where: { isActive: true },
    }),
    prisma.enrollment.count({
      where: {
        session: { isActive: true },
        student: { isActive: true },
      },
    }),
    prisma.attendance.groupBy({
      by: ['status'],
      where: {
        date: { gte: todayStart, lt: tomorrowStart },
      },
      _count: { id: true },
    }),
  ]);

  // বিগত ৬ মাসের মাসভিত্তিক ম্যাপ তৈরি (০ সহ সব মাস দেখানোর জন্য)
  const monthlyBuckets = new Map<string, { month: string; totalCollected: number; count: number }>();
  for (let offset = 5; offset >= 0; offset--) {
    const d = new Date(Date.UTC(year, month - 1 - offset, 1));
    const key = formatYearMonth(d.getUTCFullYear(), d.getUTCMonth() + 1);
    monthlyBuckets.set(key, { month: key, totalCollected: 0, count: 0 });
  }

  let last6MonthsTotal = 0;
  for (const payment of last6MonthsPayments) {
    const amt = Number(payment.amountPaid);
    last6MonthsTotal += amt;

    const pParts = getDhakaDateParts(payment.paidAt);
    const key = formatYearMonth(pParts.year, pParts.month);
    const bucket = monthlyBuckets.get(key);
    if (bucket) {
      bucket.totalCollected = Number((bucket.totalCollected + amt).toFixed(2));
      bucket.count += 1;
    }
  }

  const attendanceMap: Record<AttendanceStatus, number> = {
    [AttendanceStatus.PRESENT]: 0,
    [AttendanceStatus.ABSENT]: 0,
    [AttendanceStatus.LATE]: 0,
  };

  for (const row of todayAttendanceGroups) {
    attendanceMap[row.status] = row._count.id;
  }

  const totalMarkedToday =
    attendanceMap[AttendanceStatus.PRESENT] +
    attendanceMap[AttendanceStatus.ABSENT] +
    attendanceMap[AttendanceStatus.LATE];

  return {
    generatedAt: now.toISOString(),
    timezone: 'Asia/Dhaka',
    collections: {
      today: {
        amount: Number(todayAgg._sum.amountPaid ?? 0),
        transactions: todayAgg._count.id,
      },
      last30Days: {
        amount: Number(last30DaysAgg._sum.amountPaid ?? 0),
        transactions: last30DaysAgg._count.id,
      },
      currentMonth: {
        month: formatYearMonth(year, month),
        amount: Number(currentMonthAgg._sum.amountPaid ?? 0),
        transactions: currentMonthAgg._count.id,
      },
      last6Months: {
        totalAmount: Number(last6MonthsTotal.toFixed(2)),
        transactions: last6MonthsPayments.length,
        monthlyBreakdown: Array.from(monthlyBuckets.values()),
      },
    },
    dues: {
      totalDueAmount: Number(duesAgg._sum.dueAmount ?? 0),
      pendingInvoicesCount: duesAgg._count.id,
    },
    students: {
      activeStudents: activeStudentsCount,
      activeSessionEnrollments: activeSessionEnrollmentsCount,
    },
    attendanceToday: {
      date: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      totalMarked: totalMarkedToday,
      present: attendanceMap[AttendanceStatus.PRESENT],
      absent: attendanceMap[AttendanceStatus.ABSENT],
      late: attendanceMap[AttendanceStatus.LATE],
    },
  };
}