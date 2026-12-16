# ডাটাবেস স্কিমা ও API চুক্তি — ইকরা স্কুল অ্যান্ড কোচিং ম্যানেজার (Iqra School & Coaching Manager)

ভবিষ্যতে আপনি নিজে বা যেকোনো AI টুল যেন পুরো সিস্টেমের আর্কিটেকচার, ডেটা সম্পর্ক, রোল-ভিত্তিক নিয়ম এবং ব্যবসায়িক শর্তগুলো এক নজরে ও নির্ভুলভাবে বুঝতে পারে, সেজন্য মূল স্কিমা ও API চুক্তিকে আরও স্পষ্ট, কাঠামোগত এবং হালনাগাদ করে নিচে পূর্ণাঙ্গ ডকুমেন্ট দেওয়া হলো।

---

## ১. সিস্টেম ওভারভিউ ও মূল নিয়ম (System Overview & Core Invariants)

* **RBAC ও Granular Permissions:** সিস্টেমে `ADMIN`, `TEACHER`, এবং `STUDENT`—এই ৩টি রোল রয়েছে। `TEACHER`-এর কার্যক্রম `TeacherPermission` ফ্ল্যাগ (`canCollectFee`, `canTakeAttendance`, `canManageResults`, `canSendSms`) দ্বারা নিয়ন্ত্রিত হয়।
* **শ্রেণিভিত্তিক শিক্ষার্থী ও ক্রেডেনশিয়াল অ্যাক্সেস:** শ্রেণিভিত্তিক ভর্তিকৃত শিক্ষার্থীদের তালিকা ও লগইন/ক্রেডেনশিয়াল তথ্য শুধুমাত্র **`ADMIN`** দেখতে পারবেন (`TEACHER` ও `STUDENT` রোল `403 Forbidden` পাবে)।
* **Self-Service Forgot Password (OTP ছাড়া):** লগইন স্ক্রিন থেকে **`ADMIN` বাদে** বাকি সব ইউজার (`TEACHER`, `STUDENT` ইত্যাদি) OTP ছাড়াই `identifier` (`userId` বা `studentCode`) + `phone` (`User.phone` অথবা শিক্ষার্থীর ক্ষেত্রে `Student.guardianPhone`—যেকোনো একটি) + `newPassword` দিয়ে নিজের পাসওয়ার্ড রিসেট করতে পারবেন। `ADMIN` অ্যাকাউন্টের জন্য এই সুবিধা অনুমোদিত নয় (`403 Forbidden`)।
* **ফি ও বকেয়ার নিয়ম:** `dueAmount = totalAmount - paidAmount`। আংশিক পেমেন্টে স্ট্যাটাস `UNPAID` থেকে `PARTIAL` এবং পুরোটা পরিশোধ হলে `PAID` হয়; বকেয়ার চেয়ে বেশি পেমেন্ট ব্লক করা হয়। মাসিক ইনভয়েসে `[studentId, type, billingMonth]` ইউনিক গার্ড থাকায় ডুপ্লিকেট ইনভয়েস তৈরি হয় না।
* **হাজিরা ও SMS নিয়ম:** একই দিনে একই শিক্ষার্থীর হাজিরায় `smsSent = true` হলে স্ট্যাটাস আপডেট হলেও দ্বিতীয়বার SMS পাঠানো হয় না (`Duplicate-SMS Guard`)। `BULKSMSBD_SANDBOX=true` থাকলে স্যান্ডবক্স মোডে লগ সংরক্ষিত হয়।
* **পরীক্ষা ও ফলাফলের নিয়ম:** বাধ্যতামূলক (`isCompulsory: true`) বিষয়ে ফেল করলে সামগ্রিক ফলাফলে `isPassed: false`, `gpa: 0`, `letterGrade: "F"`, এবং `meritRank: null` হয়। `isPublished: false` থাকলে শিক্ষার্থীরা ফলাফল দেখতে পারেন না (`403 Forbidden`)।

---

## ২. মূল ডাটাবেস মডেলসমূহ (Prisma / PostgreSQL)

### ২.১ Auth, Users & Granular RBAC

* **`User`**: `id`, `userId` (unique, যেমন `ADM-001`, `TCH-001`, `STD-2026-001`), `phone` (unique, nullable for young students if guardian phone is primary), `passwordHash`, `role` (`ADMIN` | `TEACHER` | `STUDENT`), `isActive`, `createdAt`, `updatedAt`.
* **`TeacherPermission`**: `id`, `userId` (unique FK -> User), `canCollectFee` (Boolean, default false), `canTakeAttendance` (Boolean, default false), `canManageResults` (Boolean, default false), `canSendSms` (Boolean, default false).
* **`InstitutionSetting`**: `id`, `nameEn`, `nameBn`, `logoUrl`, `addressEn`, `addressBn`, `phone`, `smsAutoAttendanceEnabled` (Boolean, default true).

### ২.২ Academic Structure

* **`Session`**: `id`, `name` (যেমন `"2026"`), `isActive` (Boolean).
* **`Class`**: `id`, `nameEn`, `nameBn`, `admissionFee` (Decimal), `monthlyFee` (Decimal), `orderIndex` (Int).
* **`Batch`**: `id`, `classId` (FK), `sessionId` (FK), `nameEn`, `nameBn`, `scheduleSummary`.
* **`Subject`**: `id`, `classId` (FK), `nameEn`, `nameBn`, `code`, `isCompulsory` (Boolean, default true).

### ২.৩ Students, Guardians & Admission

* **`Student`**: `id`, `userId` (unique FK -> User), `studentCode` (unique, যেমন `202601001` বা `STD-2026-0001`), `nameEn`, `nameBn`, `dob`, `birthRegNo`, `bloodGroup`, `photoUrl`, `guardianNameEn`, `guardianNameBn`, `guardianPhone`, `guardianRelation`, `addressEn`, `addressBn`, `isActive` (Boolean, default true).
* **`Enrollment`**: `id`, `studentId` (FK), `sessionId` (FK), `classId` (FK), `batchId` (FK, nullable), `rollNumber` (Int), `admittedAt` (DateTime). *(Unique constraint: `[sessionId, classId, batchId, rollNumber]`)*

### ২.৪ Fees, Automated Monthly Dues & Partial Payments

* **`FeeInvoice`**: `id`, `invoiceNo` (unique), `studentId` (FK), `enrollmentId` (FK), `type` (`ADMISSION` | `MONTHLY` | `EXAM` | `OTHER`), `billingMonth` (String, যেমন `"2026-12"`, nullable for admission), `totalAmount` (Decimal), `paidAmount` (Decimal, default 0), `dueAmount` (Decimal), `status` (`UNPAID` | `PARTIAL` | `PAID`), `dueDate` (DateTime), `createdAt`. *(Unique guard for monthly dues: `[studentId, type, billingMonth]` so cron/manual generation never duplicates.)*
* **`FeePayment`**: `id`, `receiptNo` (unique), `invoiceId` (FK), `studentId` (FK), `amountPaid` (Decimal), `paymentMethod` (`CASH` | `BKASH` | `NAGAD` | `BANK`), `note`, `collectedById` (FK -> User), `paidAt` (DateTime).

### ২.৫ Daily Operations (Attendance, Routine, Exams & Results)

* **`Attendance`**: `id`, `sessionId` (FK), `classId` (FK), `batchId` (FK, nullable), `studentId` (FK), `date` (Date, normalized YYYY-MM-DD), `status` (`PRESENT` | `ABSENT` | `LATE`), `smsSent` (Boolean, default false), `markedById` (FK -> User). *(Unique constraint: `[studentId, date]`)*
* **`ClassRoutine`**: `id`, `sessionId` (FK), `classId` (FK), `batchId` (FK, nullable), `subjectId` (FK), `teacherId` (FK -> User), `dayOfWeek` (`SAT` | `SUN` | `MON` | `TUE` | `WED` | `THU` | `FRI`), `startTime` (String, যেমন `"09:00"`), `endTime` (String, যেমন `"09:45"`), `roomNo` (String, nullable).
* **`Exam`**: `id`, `sessionId` (FK), `classId` (FK), `batchId` (FK, nullable), `nameEn`, `nameBn`, `isPublished` (Boolean, default false), `createdAt`.
* **`ExamSubject`**: `id`, `examId` (FK), `subjectId` (FK), `fullMarks` (Float), `passMarks` (Float).
* **`ExamMark`**: `id`, `examSubjectId` (FK), `studentId` (FK), `marksObtained` (Float), `gradePoint` (Float), `letterGrade` (String), `isPassed` (Boolean). *(Unique constraint: `[examSubjectId, studentId]`)*
* **`ExamResultSummary`**: `id`, `examId` (FK), `studentId` (FK), `totalMarks` (Float), `gpa` (Float), `letterGrade` (String), `isPassed` (Boolean), `meritRank` (Int, nullable). *(Unique constraint: `[examId, studentId]`)*

### ২.৬ SMS Logs (BulkSMSBD)

* **`SmsLog`**: `id`, `recipientPhone`, `recipientType` (`GUARDIAN` | `TEACHER` | `PROMOTIONAL`), `category` (`ATTENDANCE` | `ADMISSION` | `NOTICE` | `PROMOTIONAL`), `language` (`BN` | `EN`), `messageBody`, `gatewayResponse`, `status` (`SENT` | `FAILED`), `sentById` (FK -> User, nullable for cron/auto), `createdAt`.

---

## ৩. REST API এন্ডপয়েন্ট ওভারভিউ (`/api/v1`)

* **Auth & Profile:**
* `POST /auth/login` — Body: `{ identifier, password }` (`identifier` = `userId` বা `phone` বা `studentCode`)
* `POST /auth/forgot-password` — Public (OTP ছাড়া Self-Service Reset; Body: `{ identifier, phone, newPassword }`; `ADMIN` হলে `403` ব্লক; `phone` নরমালাইজ করে `User.phone` অথবা `Student.guardianPhone`-এর সাথে মিললেই রিসেট)
* `POST /auth/refresh`, `GET /auth/me`, `PATCH /auth/change-password`


* **Institution & RBAC:**
* `GET /settings`, `PATCH /settings` (`ADMIN`)
* `POST /teachers`, `GET /teachers`, `PATCH /teachers/:id/permissions` (`ADMIN`)


* **Academic Setup:**
* `CRUD /sessions`, `CRUD /classes`, `CRUD /batches`, `CRUD /subjects`


* **Admission & Students:**
* `POST /admissions` — অ্যাটমিক ভর্তি (User + Student + Enrollment + Initial FeeInvoice + optional initial Payment + Receipt, Admission Form ও Login Slip পেলোড)
* `GET /students` — শুধুমাত্র `ADMIN`: শ্রেণিভিত্তিক শিক্ষার্থী ও লগইন/ক্রেডেনশিয়াল তথ্য (`classId` আবশ্যক; ঐচ্ছিক `sessionId`, `batchId`, `search`)
* `GET /students/:id`, `PATCH /students/:id`, `GET /students/:id/documents`


* **Fees & Dues:**
* `GET /invoices` — Filter by `status` (`UNPAID`, `PARTIAL`, `PAID`), `class`, `batch`, `month`
* `POST /payments` — আংশিক বা পূর্ণ পেমেন্ট, `dueAmount` আপডেট, রিসিট পেলোড
* `POST /invoices/generate-monthly` — `ADMIN` ম্যানুয়াল ট্রিগার ও প্রতি মাসের ১ তারিখের অটোমেটেড জব


* **Admin Dashboard:**
* `GET /dashboard/summary` — Today, Last 30 Days, Current Month, Last 6 Months কালেকশন; `dues.totalDueAmount`; `students.activeStudents`; আজকের হাজিরার সামারি


* **Attendance & Routine:**
* `POST /attendance/bulk` — বাল্ক হাজিরা সংরক্ষণ ও ডুপ্লিকেট-গার্ডসহ BulkSMSBD অটো-SMS
* `GET /attendance` — Filter by `date`, `class`, `batch`, বা `studentId`
* `CRUD /routines` — Filterable by `class`, `batch`, `teacherId`, বা `studentId`


* **Exams & Results:**
* `POST /exams`, `POST /exams/:id/marks` (Bulk marks + auto GPA/Grade/Pass-Fail/Rank), `PATCH /exams/:id/publish`, `GET /exams/:id/results`


* **SMS Center:**
* `POST /sms/send` (Targeted বা bulk promotional SMS via BulkSMSBD)
* `GET /sms/logs`



---

