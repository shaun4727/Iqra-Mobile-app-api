# Backend Milestones & Tasks — Iqra School & Coaching Manager

## Milestone M0: Project Setup, Database & Auth/RBAC Foundation
- [x] **Task 0.1:** Initialize Node.js + TypeScript + Express (or Fastify) project structure, ESLint, Prettier, Zod validation, and environment config (`.env.example`).
  - *Acceptance Criteria:* Server starts cleanly (`pnpm dev`), `/health` returns `200 OK`, and TypeScript compiles with zero errors.
- [x] **Task 0.2:** Set up PostgreSQL + Prisma ORM with the complete schema from `SCHEMA_AND_API.md` and run initial migration + seed script (creates default Admin account & InstitutionSetting).
  - *Acceptance Criteria:* `npx prisma migrate dev` succeeds and seed creates working Admin credentials.
- [x] **Task 0.3:** Implement Authentication (`POST /auth/login` using `userId` OR `phone` + `password`, JWT access/refresh tokens) and RBAC middleware (`requireRole`, `requirePermission` for teachers).
  - *Acceptance Criteria:* Admin, permitted Teacher, and Student login work; unauthorized role/permission requests return `403 Forbidden`.

## Milestone M1: Academic Setup, Digital Admission & Instant Slips
- [x] **Task 1.1:** Build CRUD endpoints for Institution Settings, Teacher Management (with granular permissions), Sessions, Classes (with admission & monthly fees), Batches, and Subjects.
  - *Acceptance Criteria:* Admin can create academic hierarchy and assign/revoke teacher permissions; roll uniqueness per session/class/batch is enforced.
- [x] **Task 1.2:** Build Digital Admission endpoint (`POST /admissions`) with atomic Prisma transaction creating User, Student (BN/EN), Enrollment, Admission/Monthly FeeInvoices, optional initial FeePayment, and returning structured data for Payment Receipt, Admission Form, and Login Credentials Slip.
  - *Acceptance Criteria:* Single API call completes admission, generates unique `studentCode` & password, records partial/full initial payment, and returns all 3 document payloads.

## Milestone M2: Partial Fee Collection, Automated Monthly Dues & Dashboard
- [x] **Task 2.1:** Build Fee Collection (`POST /payments`) supporting partial payments, invoice balance recalculation (`UNPAID` -> `PARTIAL` -> `PAID`), and Dues listing (`GET /invoices`).
  - *Acceptance Criteria:* Partial payment updates `paidAmount` and `dueAmount` accurately; overpayment is rejected with clear validation error.
- [x] **Task 2.2:** Implement Automated Monthly Dues Generator (cron job running 1st day of every month at `00:01 Asia/Dhaka` + idempotent manual trigger endpoint) for all active students.
  - *Acceptance Criteria:* Running twice in the same month never creates duplicate monthly invoices for the same student.
- [x] **Task 2.3:** Build Admin Dashboard Analytics endpoint (`GET /dashboard/summary`) returning fee collections (Today, Last 30 Days, Current Month, Last 6 Months), total dues, active students count, and today's attendance summary.
  - *Acceptance Criteria:* Date-range aggregations match database payment and attendance records accurately.

## Milestone M3: Attendance + BulkSMSBD Auto-Alert, Routine & Results Engine
- [x] **Task 3.1:** Integrate BulkSMSBD service wrapper (supporting English & Bangla Unicode SMS + `SmsLog` persistence) and build Attendance submission (`POST /attendance/bulk`) with duplicate-SMS prevention guard.
  - *Acceptance Criteria:* Submitting attendance sends Present/Absent SMS once per student/date; re-submitting attendance updates status without sending duplicate SMS unless configured.
- [x] **Task 3.2:** Build Class Routine CRUD (`CRUD /routines`) linked to Teacher and Student/Guardian views.
  - *Acceptance Criteria:* Teachers see only their assigned schedule; students see their enrolled class/batch routine.
- [x] **Task 3.3:** Build Exam & Result Engine (`POST /exams`, `POST /exams/:id/marks`, `PATCH /exams/:id/publish`, `GET /exams/:id/results`) with automatic Subject Grade/GP, Total Marks, Pass/Fail, GPA, Letter Grade, and Merit Rank calculation.
  - *Acceptance Criteria:* Failing any compulsory subject sets overall status to Fail (`0.00` GPA); merit rank orders passed students by total marks/GPA.

## Milestone M4: Targeted/Bulk SMS Center & Final Hardening
- [ ] **Task 4.1:** Build Targeted & Bulk SMS endpoint (`POST /sms/send`) supporting individual student, class, batch, teacher/staff, and custom promotional number lists, plus `GET /sms/logs`.
  - *Acceptance Criteria:* Bulk SMS logs every recipient and gateway status; respects `CAN_SEND_SMS` permission for teachers.
- [ ] **Task 4.2:** Final API validation, error handling standardization, rate limiting, and `HANDOVER.md` documentation for Mobile (`iqra-school-mobile`) and Web (`iqra-school-web`) integration.
  - *Acceptance Criteria:* All endpoints return consistent JSON envelopes and documented error codes.