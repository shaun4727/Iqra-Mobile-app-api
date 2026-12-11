# Database Schema & API Contract — Iqra School & Coaching Manager

## 1. Core Database Models (Prisma / PostgreSQL)

### 1.1 Auth, Users & Granular RBAC
- **`User`**: `id`, `userId` (unique, e.g., `ADM-001`, `TCH-001`, `STD-2026-001`), `phone` (unique, nullable for young students if guardian phone is primary), `passwordHash`, `role` (`ADMIN` | `TEACHER` | `STUDENT`), `isActive`, `createdAt`, `updatedAt`.
- **`TeacherPermission`**: `id`, `userId` (unique FK -> User), `canCollectFee` (Boolean, default false), `canTakeAttendance` (Boolean, default false), `canManageResults` (Boolean, default false), `canSendSms` (Boolean, default false).
- **`InstitutionSetting`**: `id`, `nameEn`, `nameBn`, `logoUrl`, `addressEn`, `addressBn`, `phone`, `smsAutoAttendanceEnabled` (Boolean, default true).

### 1.2 Academic Structure
- **`Session`**: `id`, `name` (e.g., "2026"), `isActive` (Boolean).
- **`Class`**: `id`, `nameEn`, `nameBn`, `admissionFee` (Decimal), `monthlyFee` (Decimal), `orderIndex` (Int).
- **`Batch`**: `id`, `classId` (FK), `sessionId` (FK), `nameEn`, `nameBn`, `scheduleSummary`.
- **`Subject`**: `id`, `classId` (FK), `nameEn`, `nameBn`, `code`, `isCompulsory` (Boolean, default true).

### 1.3 Students, Guardians & Admission
- **`Student`**: `id`, `userId` (unique FK -> User), `studentCode` (unique, e.g., `202601001`), `nameEn`, `nameBn`, `dob`, `birthRegNo`, `bloodGroup`, `photoUrl`, `guardianNameEn`, `guardianNameBn`, `guardianPhone`, `guardianRelation`, `addressEn`, `addressBn`, `isActive` (Boolean, default true).
- **`Enrollment`**: `id`, `studentId` (FK), `sessionId` (FK), `classId` (FK), `batchId` (FK, nullable), `rollNumber` (Int), `admittedAt` (DateTime). *(Unique constraint: `[sessionId, classId, batchId, rollNumber]`)*

### 1.4 Fees, Automated Monthly Dues & Partial Payments
- **`FeeInvoice`**: `id`, `invoiceNo` (unique), `studentId` (FK), `enrollmentId` (FK), `type` (`ADMISSION` | `MONTHLY` | `EXAM` | `OTHER`), `billingMonth` (String, e.g., `"2026-12"`, nullable for admission), `totalAmount` (Decimal), `paidAmount` (Decimal, default 0), `dueAmount` (Decimal), `status` (`UNPAID` | `PARTIAL` | `PAID`), `dueDate` (DateTime), `createdAt`. *(Unique guard for monthly dues: `[studentId, type, billingMonth]` so cron never duplicates.)*
- **`FeePayment`**: `id`, `receiptNo` (unique), `invoiceId` (FK), `studentId` (FK), `amountPaid` (Decimal), `paymentMethod` (`CASH` | `BKASH` | `NAGAD` | `BANK`), `note`, `collectedById` (FK -> User), `paidAt` (DateTime).

### 1.5 Daily Operations (Attendance, Routine, Exams & Results)
- **`Attendance`**: `id`, `sessionId` (FK), `classId` (FK), `batchId` (FK, nullable), `studentId` (FK), `date` (Date, normalized YYYY-MM-DD), `status` (`PRESENT` | `ABSENT` | `LATE`), `smsSent` (Boolean, default false), `markedById` (FK -> User). *(Unique constraint: `[studentId, date]`)*
- **`ClassRoutine`**: `id`, `sessionId` (FK), `classId` (FK), `batchId` (FK, nullable), `subjectId` (FK), `teacherId` (FK -> User), `dayOfWeek` (`SAT` | `SUN` | `MON` | `TUE` | `WED` | `THU` | `FRI`), `startTime` (String, e.g., `"09:00"`), `endTime` (String, e.g., `"09:45"`), `roomNo` (String, nullable).
- **`Exam`**: `id`, `sessionId` (FK), `classId` (FK), `batchId` (FK, nullable), `nameEn`, `nameBn`, `isPublished` (Boolean, default false), `createdAt`.
- **`ExamSubject`**: `id`, `examId` (FK), `subjectId` (FK), `fullMarks` (Float), `passMarks` (Float).
- **`ExamMark`**: `id`, `examSubjectId` (FK), `studentId` (FK), `marksObtained` (Float), `gradePoint` (Float), `letterGrade` (String), `isPassed` (Boolean). *(Unique constraint: `[examSubjectId, studentId]`)*
- **`ExamResultSummary`**: `id`, `examId` (FK), `studentId` (FK), `totalMarks` (Float), `gpa` (Float), `letterGrade` (String), `isPassed` (Boolean), `meritRank` (Int, nullable). *(Unique constraint: `[examId, studentId]`)*

### 1.6 SMS Logs (BulkSMSBD)
- **`SmsLog`**: `id`, `recipientPhone`, `recipientType` (`GUARDIAN` | `TEACHER` | `PROMOTIONAL`), `category` (`ATTENDANCE` | `ADMISSION` | `NOTICE` | `PROMOTIONAL`), `language` (`BN` | `EN`), `messageBody`, `gatewayResponse`, `status` (`SENT` | `FAILED`), `sentById` (FK -> User, nullable for cron/auto), `createdAt`.

---

## 2. REST API Endpoints Overview (`/api/v1`)

- **Auth & Profile:**
  - `POST /auth/login` (Body: `{ identifier, password }` where `identifier` = `userId` OR `phone`)
  - `POST /auth/refresh`, `GET /auth/me`, `PATCH /auth/change-password`
- **Institution & RBAC:**
  - `GET /settings`, `PATCH /settings` (Admin)
  - `POST /teachers`, `GET /teachers`, `PATCH /teachers/:id/permissions` (Admin)
- **Academic Setup:**
  - `CRUD /sessions`, `CRUD /classes`, `CRUD /batches`, `CRUD /subjects`
- **Admission & Students:**
  - `POST /admissions` (Creates User + Student + Enrollment + Initial FeeInvoice + optional initial Payment + returns Receipt, Admission Form & Login Slip payloads)
  - `GET /students`, `GET /students/:id`, `PATCH /students/:id`, `GET /students/:id/documents`
- **Fees & Dues:**
  - `GET /invoices` (Filter by status: `UNPAID`, `PARTIAL`, `PAID`, class, batch, month)
  - `POST /payments` (Accepts partial or full payment against an invoice, updates `dueAmount`, returns receipt payload)
  - `POST /invoices/generate-monthly` (Admin manual trigger + automated 1st-of-month cron job)
- **Admin Dashboard:**
  - `GET /dashboard/summary` (Fee totals: Today, Last 30 Days, Current Month, Last 6 Months; total dues & dues list; active students; today's attendance summary)
- **Attendance & Routine:**
  - `POST /attendance/bulk` (Saves attendance + triggers BulkSMSBD for unsent records)
  - `GET /attendance` (Filter by date, class, batch, or studentId)
  - `CRUD /routines` (Filterable by class, batch, teacherId, or studentId)
- **Exams & Results:**
  - `POST /exams`, `POST /exams/:id/marks` (Bulk marks entry + auto GPA/Grade/Pass-Fail/Rank calculation), `PATCH /exams/:id/publish`, `GET /exams/:id/results`
- **SMS Center:**
  - `POST /sms/send` (Targeted: student/class/batch/teachers or bulk promotional numbers via BulkSMSBD)
  - `GET /sms/logs`