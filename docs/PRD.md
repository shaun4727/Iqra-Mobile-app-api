# Complete Specification: Iqra School & Coaching Manager

*(Unified PRD, Prisma Database Schema & REST API Contract — Updated with Teacher Directory & Optional Portfolio Support)*

---

# Part 1: Product Requirements Document (PRD)

## 1. Product Overview & Architecture Scope

* **Product Name:** Iqra School & Coaching Manager
* **Architecture:** Decoupled Multi-Client System
* **Backend API (`iqra-school-api`):** Node.js, Express/Fastify, TypeScript, Prisma ORM, PostgreSQL, Redis (Single Source of Truth).
* **Mobile Client (`iqra-school-mobile`):** Separate React Native (Expo) app for Android & iOS.
* **Web Client (`iqra-school-web`):** Separate React / Next.js web application for desktop & mobile browsers.


* **Bilingual Requirement:** Full bilingual support (**Bangla** and **English**) across UI labels, dynamic statuses, receipts, admission forms, login slips, teacher directory profiles, and result sheets.

---

## 2. User Portals & Role-Based Access Control (RBAC)

1. **Admin Portal:**
* Full access to institution profile (name, logo, address), academic setup, admissions, fee collection, dues management, attendance, routines, results, SMS campaigns, teacher profile/directory management, and teacher role/permission management.


2. **Teacher Portal (Granular Permission-Based):**
* Read-only access to the public **Teacher Directory** (colleague profiles without private credentials or permissions).
* Operational access restricted strictly by Admin-assigned permissions:
* `CAN_COLLECT_FEE`: Collect fees and view fee/due records.
* `CAN_TAKE_ATTENDANCE`: Submit/update class or batch attendance.
* `CAN_MANAGE_RESULTS`: Enter marks and publish results.
* `CAN_SEND_SMS`: Send notice SMS (if permitted).




3. **Student / Guardian Portal:**
* Read-only access to student profile, **Teacher Directory** (public profiles only), class routine, attendance history, fee payment & due history, downloadable admission form/receipts, and exam results.



---

## 3. Confirmed Business Rules (Locked)

1. **Authentication & Login:**
* Users log in using **Student ID / User ID OR Phone Number** + **Password**.
* Role-based JWT access & refresh token authentication.
* **Self-Service Forgot Password (No OTP):** All non-`ADMIN` users (`TEACHER`, `STUDENT`) can reset their password from the login screen using `identifier` (`userId` or `studentCode`) + `phone` (`User.phone` or `Student.guardianPhone`) + `newPassword`. `ADMIN` accounts are blocked (`403 Forbidden`).


2. **Fees & Automated Dues:**
* Class-wise **Admission Fee** and **Monthly Fee** configuration.
* **Partial Payments Allowed:** Guardians can pay partially against any invoice; remaining balance stays as due (`dueAmount = totalAmount - paidAmount`; status transitions `UNPAID` → `PARTIAL` → `PAID`). Overpayment beyond `dueAmount` is blocked.
* **Automated Monthly Dues:** On the **1st day of every month** (00:01 Asia/Dhaka), the system automatically generates monthly tuition fee invoices/dues for all active students based on their assigned class fee, protected by a `[studentId, type, billingMonth]` unique guard.


3. **Exam & Result Calculation:**
* Admin/permitted teacher defines Exam, Subject(s), Full Marks, and Pass Marks.
* After inputting subject-wise marks, the system automatically calculates:
* Subject-wise Letter Grade & Grade Point (Bangladesh standard grading scale: A+ 80–100 / 5.00, A 70–79 / 4.00, A- 60–69 / 3.50, B 50–59 / 3.00, C 40–49 / 2.00, D 33–39 / 1.00, F <33 / 0.00 — scaled proportionally if full marks ≠ 100).
* **Total Marks**, **Overall Pass/Fail** (failing any compulsory subject marks overall status as `isPassed: false`, `gpa: 0`, `letterGrade: "F"`, `meritRank: null`), **GPA**, **Overall Letter Grade**, and **Class/Batch Merit Rank**.


* Results with `isPublished: false` cannot be viewed by students (`403 Forbidden`).


4. **SMS Gateway & Notifications (BulkSMSBD):**
* Provider: **BulkSMSBD** REST API.
* Language: Supports both **Bangla (Unicode)** and **English** templates.
* **Auto Attendance SMS:** Immediately upon attendance submission for a class/batch, guardians receive an SMS indicating Present or Absent status. Duplicate SMS prevention guard (`smsSent = true`) prevents resending if attendance is re-saved for the same date/session/class/batch.
* **Sandbox Mode:** When `BULKSMSBD_SANDBOX=true`, logs are saved with sandbox status without firing live SMS.
* **Targeted & Bulk SMS:** Send notices or promotional SMS to specific students, an entire class, a batch, teachers/staff, or custom phone lists.
* **WhatsApp Rule:** No direct WhatsApp Business API integration inside the backend; WhatsApp sharing is handled client-side via `wa.me` / OS share sheet using generated slip text/PDF.


5. **Student List & Credentials Access:**
* Class-wise enrolled student lists and login/credential details are strictly restricted to **`ADMIN`** (`TEACHER` and `STUDENT` receive `403 Forbidden`).


6. **Teacher Directory & Profile Visibility (`Added`):**
* Each teacher account (`User` with `role = TEACHER`) may have an associated `TeacherProfile` record storing public-facing identity, academic details, and an optional `portfolioUrl`.
* **`ADMIN`** sees and edits full teacher data (login `userId`, `phone`, `isActive`, `permissions`, and `profile` including `portfolioUrl`).
* **`TEACHER`** and **`STUDENT`** roles only access a **read-only public directory** (`/api/teachers/directory`) ordered by `orderIndex` (e.g., Principal displayed first), exposing only profiles where `isPublic = true` and strictly hiding `phone`, `userId`, `passwordHash`, and `TeacherPermission` flags.
* `portfolioUrl` (optional) accepts only valid `http://` or `https://` URLs (or `null`).



---

## 4. Core Functional Modules (Backend API Scope)

### Module 1: Admin Dashboard Analytics

* Total fee collected for:
1. **Today**
2. **Last 30 Days**
3. **Current Month**
4. **Last 6 Months**


* Active dues list & total due amount.
* Total active students count.
* Daily attendance summary (Present vs. Absent count & percentage).

### Module 2: Academic Setup & Digital Admission

* Manage **Sessions** (e.g., 2026, 2027), **Classes** (including separate Bangla/English Version classes), **Batches**, **Roll Numbers**, and **Subjects**.
* Configure class-wise Admission Fee and Monthly Tuition Fee.
* Digital admission endpoint storing student info (Name in Bangla & English, DOB, Birth Registration No., Blood Group, Photo) and guardian info (Name, Phone, Relation, Address).
* Auto-generate unique **Student ID** and initial **Password**.
* Return structured data & HTML/PDF-ready payloads immediately upon admission for:
1. **Payment Receipt**
2. **Admission Form (PDF)**
3. **Login Credentials Slip**



### Module 3: Daily Operations (Attendance, Routine, Results)

* **Attendance:** Submit/view attendance by Session, Class, Batch, and Date; trigger BulkSMSBD notification queue with duplicate-SMS guard.
* **Class Routine:** Create, update, and fetch day- and time-wise class schedules linked automatically to Teacher and Student/Guardian portals. Supports separate shifts (`Play`–`Class 2`: 08:30 AM – 10:30 AM; `Class 3`–`Class 8`: 11:00 AM – 02:00 PM) and separate routines for English Version (`EV`) and Bangla Version (`BV`) classes.
* **Results:** Setup exams and subjects (full marks, pass marks), bulk/individual marks entry, automatic calculation of total, pass/fail, GPA, letter grade, and merit rank, plus publish/unpublish toggle.

### Module 4: SMS, Role Management & Teacher Directory

* **SMS Center:** Send targeted or bulk notice/promotional SMS via BulkSMSBD with delivery log tracking (`SmsLog`).
* **Role Management:** Create teacher accounts and assign/revoke granular permissions (`canCollectFee`, `canTakeAttendance`, `canManageResults`, `canSendSms`).
* **Teacher Profile & Directory (`Added`):**
* Admin creates/updates teacher profile fields alongside login credentials and permissions in one transaction:
* Name (`nameEn`, `nameBn`)
* Designation (`designationEn`, `designationBn` — e.g., Principal / Assistant Teacher)
* Academic Qualification (`qualification`)
* Subject / Department (`department`)
* Institution / University (`institution`)
* Profile Photo (`photoUrl`)
* Portfolio Link (`portfolioUrl`, optional — personal website, GitHub, LinkedIn, or CV link)
* Display Order (`orderIndex`) and Visibility Flag (`isPublic`)


* Dedicated read-only endpoint (`GET /api/teachers/directory`) supporting optional `department` and `search` filters for the mobile/web **Teachers Directory** page.



---


```