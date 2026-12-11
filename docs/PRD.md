
# Product Requirements Document (PRD) — Iqra School & Coaching Manager

## 1. Product Overview & Architecture Scope
- **Product Name:** Iqra School & Coaching Manager
- **Architecture:** Decoupled Multi-Client System
  - **Backend API (`iqra-school-api`):** Node.js, Express/Fastify, TypeScript, Prisma ORM, PostgreSQL, Redis (Single Source of Truth).
  - **Mobile Client (`iqra-school-mobile`):** Separate React Native (Expo) app for Android & iOS.
  - **Web Client (`iqra-school-web`):** Separate React / Next.js web application for desktop & mobile browsers.
- **Bilingual Requirement:** Full bilingual support (**Bangla** and **English**) across UI labels, dynamic statuses, receipts, admission forms, login slips, and result sheets.

---

## 2. User Portals & Role-Based Access Control (RBAC)
1. **Admin Portal:**
   - Full access to institution profile (name, logo, address), academic setup, admissions, fee collection, dues management, attendance, routines, results, SMS campaigns, and teacher role/permission management.
2. **Teacher Portal (Granular Permission-Based):**
   - Access restricted strictly by Admin-assigned permissions:
     - `CAN_COLLECT_FEE`: Collect fees and view fee/due records.
     - `CAN_TAKE_ATTENDANCE`: Submit/update class or batch attendance.
     - `CAN_MANAGE_RESULTS`: Enter marks and publish results.
     - `CAN_SEND_SMS`: Send notice SMS (if permitted).
3. **Student / Guardian Portal:**
   - Read-only access to student profile, class routine, attendance history, fee payment & due history, downloadable admission form/receipts, and exam results.

---

## 3. Confirmed Business Rules (Locked)
1. **Authentication & Login:**
   - Users log in using **Student ID / User ID OR Phone Number** + **Password**.
   - Role-based JWT access & refresh token authentication.
2. **Fees & Automated Dues:**
   - Class-wise **Admission Fee** and **Monthly Fee** configuration.
   - **Partial Payments Allowed:** Guardians can pay partially against any invoice; remaining balance stays as due.
   - **Automated Monthly Dues:** On the **1st day of every month** (00:01 Asia/Dhaka), the system automatically generates monthly tuition fee invoices/dues for all active students based on their assigned class fee.
3. **Exam & Result Calculation:**
   - Admin/permitted teacher defines Exam, Subject(s), Full Marks, and Pass Marks.
   - After inputting subject-wise marks, the system automatically calculates:
     - Subject-wise Letter Grade & Grade Point (Bangladesh standard grading scale: A+ 80–100 / 5.00, A 70–79 / 4.00, A- 60–69 / 3.50, B 50–59 / 3.00, C 40–49 / 2.00, D 33–39 / 1.00, F <33 / 0.00 — scaled proportionally if full marks ≠ 100).
     - **Total Marks**, **Overall Pass/Fail** (failing any compulsory subject marks overall status as Fail), **GPA**, **Overall Letter Grade**, and **Class/Batch Merit Rank**.
4. **SMS Gateway & Notifications (BulkSMSBD):**
   - Provider: **BulkSMSBD** REST API.
   - Language: Supports both **Bangla (Unicode)** and **English** templates.
   - **Auto Attendance SMS:** Immediately upon attendance submission for a class/batch, guardians receive an SMS indicating Present or Absent status. Duplicate SMS prevention guard if attendance is re-saved for the same date/session/class/batch.
   - **Targeted & Bulk SMS:** Send notices or promotional SMS to specific students, an entire class, a batch, teachers/staff, or custom phone lists.
   - **WhatsApp Rule:** No direct WhatsApp Business API integration inside the backend; WhatsApp sharing is handled client-side via `wa.me` / OS share sheet using generated slip text/PDF.

---

## 4. Core Functional Modules (Backend API Scope)

### Module 1: Admin Dashboard Analytics
- Total fee collected for:
  1. **Today**
  2. **Last 30 Days**
  3. **Current Month**
  4. **Last 6 Months**
- Active dues list & total due amount.
- Total active students count.
- Daily attendance summary (Present vs. Absent count & percentage).

### Module 2: Academic Setup & Digital Admission
- Manage **Sessions** (e.g., 2026, 2027), **Classes**, **Batches**, **Roll Numbers**, and **Subjects**.
- Configure class-wise Admission Fee and Monthly Tuition Fee.
- Digital admission endpoint storing student info (Name in Bangla & English, DOB, Birth Registration No., Blood Group, Photo) and guardian info (Name, Phone, Relation, Address).
- Auto-generate unique **Student ID** and initial **Password**.
- Return structured data & HTML/PDF-ready payloads immediately upon admission for:
  1. **Payment Receipt**
  2. **Admission Form (PDF)**
  3. **Login Credentials Slip**

### Module 3: Daily Operations (Attendance, Routine, Results)
- **Attendance:** Submit/view attendance by Session, Class, Batch, and Date; trigger BulkSMSBD notification queue.
- **Class Routine:** Create, update, and fetch day- and time-wise class schedules linked automatically to Teacher and Student/Guardian portals.
- **Results:** Setup exams and subjects (full marks, pass marks), bulk/individual marks entry, automatic calculation of total, pass/fail, GPA, letter grade, and merit rank, plus publish/unpublish toggle.

### Module 4: SMS & Role Management
- **SMS Center:** Send targeted or bulk notice/promotional SMS via BulkSMSBD with delivery log tracking (`SmsLog`).
- **Role Management:** Create teacher accounts and assign/revoke granular permissions.

