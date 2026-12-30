আপনার দেওয়া আগের **ডাটাবেস স্কিমা ও API চুক্তি** ভালোভাবে যাচাই করে নিচের **৩টি গুরুত্বপূর্ণ ঘাটতি/অসঙ্গতি** চিহ্নিত করা হয়েছে এবং সেগুলো সংশোধন করে সম্পূর্ণ আপডেটেড ভার্সন নিচে দেওয়া হলো:

### যাচাইয়ে পাওয়া পরিবর্তন ও সংযোজন (Missing Items Fixed)

1. **`TeacherProfile.portfolioUrl` অনুপস্থিত ছিল:** আগের স্কিমায় পোর্টফোলিও লিংক রাখার জন্য `portfolioUrl String?` ফিল্ডটি ছিল না, এবং API টেবিলেও `/api/teachers/directory`, `POST /api/teachers` ও `PATCH /api/teachers/:id`-এ `portfolioUrl` এবং তার URL ভ্যালিডেশন নিয়মটি বাদ পড়েছিল।
2. **`Subject` মডেলে `marks Mark[]` রিলেশন অনুপস্থিত ছিল:** `Mark` মডেলে `subject Subject @relation(...)` থাকলেও বিপরীত পাশে `Subject` মডেলে `marks Mark[]` লেখা ছিল না—এটি না থাকলে `prisma validate` এরর দেবে।
3. **মূল নিয়মে `portfolioUrl` ভ্যালিডেশন শর্ত:** শুধু বৈধ `http://` বা `https://` URL (অথবা `null`) গ্রহণ করার শর্তটি **Core Invariants**-এ যুক্ত করা হয়েছে।

---

# পূর্ণাঙ্গ ডাটাবেস স্কিমা ও API চুক্তি — ইকরা স্কুল অ্যান্ড কোচিং ম্যানেজার (Iqra School & Coaching Manager)

*(পূর্ববর্তী কোনো নিয়ম, মডেল, ফিল্ড বা এন্ডপয়েন্ট পরিবর্তন বা বাদ না দিয়ে **Teacher Profile, Directory & Portfolio** এবং Prisma রিলেশন ফিক্সসহ চূড়ান্ত ডকুমেন্ট)*

---

## ১. মূল সিস্টেম নিয়ম ও অপরিবর্তনীয় শর্ত (Core Invariants)

* **RBAC ও Granular Permissions:** `ADMIN`, `TEACHER`, `STUDENT`—এই ৩টি রোল। `TEACHER`-এর কার্যক্রম `TeacherPermission` (`canCollectFee`, `canTakeAttendance`, `canManageResults`, `canSendSms`) দ্বারা নিয়ন্ত্রিত।
* **শ্রেণিভিত্তিক শিক্ষার্থী ও ক্রেডেনশিয়াল অ্যাক্সেস:** শ্রেণিভিত্তিক শিক্ষার্থী তালিকা ও লগইন/ক্রেডেনশিয়াল শুধুমাত্র `ADMIN` দেখতে পারবেন (`TEACHER` ও `STUDENT` → `403 Forbidden`)।
* **Self-Service Forgot Password (OTP ছাড়া):** `ADMIN` বাদে বাকি ইউজাররা `identifier` + `phone` (`User.phone` বা `Student.guardianPhone`) + `newPassword` দিয়ে পাসওয়ার্ড রিসেট করতে পারবেন। `ADMIN` → `403 Forbidden`।
* **ফি ও বকেয়ার নিয়ম:** `dueAmount = totalAmount - paidAmount`। আংশিক পেমেন্টে `UNPAID` → `PARTIAL`, পূর্ণ পেমেন্টে `PAID`, অতিরিক্ত পেমেন্ট ব্লক। মাসিক ইনভয়েসে `@@unique([studentId, type, billingMonth])` গার্ড।
* **হাজিরা ও SMS নিয়ম:** `smsSent = true` হলে একই দিনে দ্বিতীয়বার SMS নয় (`Duplicate-SMS Guard`)। `BULKSMSBD_SANDBOX=true` থাকলে স্যান্ডবক্স লগ।
* **পরীক্ষা ও ফলাফলের নিয়ম:** বাধ্যতামূলক বিষয়ে (`isCompulsory: true`) ফেল করলে `isPassed: false`, `gpa: 0`, `letterGrade: "F"`, `meritRank: null`। `isPublished: false` থাকলে শিক্ষার্থীর জন্য `403 Forbidden`।
* **রুটিন ও শিফট নিয়ম:** Play থেকে Class 2 (EV/BV সহ) সকালের শিফট (`08:30 AM – 10:30 AM`), Class 3 ও ওপরের শ্রেণি বেলার শিফট (`11:00 AM – 02:00 PM`); `Nursery (EV)` ও `Nursery (BV)` এবং `Class 1 (EV)` ও `Class 1 (BV)`-এর রুটিন ও রুম আলাদা।
* **শিক্ষক ডিরেক্টরি, দৃশ্যমানতা ও পোর্টফোলিও নিয়ম:** `ADMIN` পূর্ণ শিক্ষক অ্যাকাউন্ট, ফোন ও পারমিশন দেখেন/সম্পাদনা করেন; `TEACHER` ও `STUDENT` শুধুমাত্র `isPublic = true` থাকা রিড-অনলি `TeacherProfile` (`GET /api/teachers/directory`) দেখতে পান, যেখানে লগইন আইডি, ফোন বা পারমিশন তথ্য থাকে না। ঐচ্ছিক `portfolioUrl` শুধুমাত্র বৈধ `http://` বা `https://` URL (অথবা `null`) হতে পারবে।

---

## ২. পূর্ণাঙ্গ Prisma স্কিমা (`prisma/schema.prisma`)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum UserRole {
  ADMIN
  TEACHER
  STUDENT
}

enum DayOfWeek {
  SAT
  SUN
  MON
  TUE
  WED
  THU
  FRI
}

enum InvoiceType {
  ADMISSION
  MONTHLY
  EXAM
  OTHER
}

enum InvoiceStatus {
  UNPAID
  PARTIAL
  PAID
}

enum PaymentMethod {
  CASH
  BKASH
  NAGAD
  ROCKET
  BANK
}

enum AttendanceStatus {
  PRESENT
  ABSENT
  LATE
  EXCUSED
}

enum SmsStatus {
  PENDING
  SENT
  FAILED
  SANDBOX
}

model InstitutionProfile {
  id          String   @id @default(cuid())
  nameEn      String
  nameBn      String
  addressEn   String?
  addressBn   String?
  phone       String?
  email       String?
  logoUrl     String?
  qrCodeUrl   String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}

model User {
  id                String             @id @default(cuid())
  userId            String             @unique
  phone             String?            @unique
  passwordHash      String
  role              UserRole
  isActive          Boolean            @default(true)
  createdAt         DateTime           @default(now())
  updatedAt         DateTime           @updatedAt

  teacherPermission TeacherPermission?
  teacherProfile    TeacherProfile?
  student           Student?
  routinesAsTeacher ClassRoutine[]
  paymentsCollected Payment[]          @relation("CollectedBy")
  smsLogs           SmsLog[]
}

model TeacherPermission {
  id                String  @id @default(cuid())
  userId            String  @unique
  user              User    @relation(fields: [userId], references: [id], onDelete: Cascade)

  canCollectFee     Boolean @default(false)
  canTakeAttendance Boolean @default(false)
  canManageResults  Boolean @default(false)
  canSendSms        Boolean @default(false)
}

model TeacherProfile {
  id            String   @id @default(cuid())
  userId        String   @unique
  user          User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  nameEn        String
  nameBn        String
  designationEn String   @default("Assistant Teacher")
  designationBn String   @default("সহকারী শিক্ষক")
  qualification String?
  department    String?
  institution   String?
  photoUrl      String?
  portfolioUrl  String?
  orderIndex    Int      @default(0)
  isPublic      Boolean  @default(true)

  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  @@index([isPublic, orderIndex])
  @@index([department])
}

model Session {
  id          String         @id @default(cuid())
  name        String         @unique
  isActive    Boolean        @default(false)
  createdAt   DateTime       @default(now())
  updatedAt   DateTime       @updatedAt

  batches     Batch[]
  enrollments Enrollment[]
  routines    ClassRoutine[]
  attendances Attendance[]
  exams       Exam[]
}

model Class {
  id            String         @id @default(cuid())
  nameEn        String
  nameBn        String
  version       String?
  orderIndex    Int            @default(0)
  admissionFee  Int            @default(0)
  monthlyFee    Int            @default(0)
  createdAt     DateTime       @default(now())
  updatedAt     DateTime       @updatedAt

  subjects      Subject[]
  batches       Batch[]
  enrollments   Enrollment[]
  routines      ClassRoutine[]
  attendances   Attendance[]
  exams         Exam[]
}

model Batch {
  id          String         @id @default(cuid())
  nameEn      String
  nameBn      String
  sessionId   String
  classId     String
  session     Session        @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  class       Class          @relation(fields: [classId], references: [id], onDelete: Cascade)
  createdAt   DateTime       @default(now())
  updatedAt   DateTime       @updatedAt

  enrollments Enrollment[]
  routines    ClassRoutine[]
  attendances Attendance[]
  exams       Exam[]

  @@unique([sessionId, classId, nameEn])
}

model Subject {
  id           String         @id @default(cuid())
  nameEn       String
  nameBn       String
  code         String?
  isCompulsory Boolean        @default(true)
  classId      String
  class        Class          @relation(fields: [classId], references: [id], onDelete: Cascade)

  routines     ClassRoutine[]
  examSubjects ExamSubject[]
  marks        Mark[]
}

model Student {
  id                String          @id @default(cuid())
  studentCode       String          @unique
  userId            String?         @unique
  user              User?           @relation(fields: [userId], references: [id], onDelete: SetNull)

  nameEn            String
  nameBn            String
  dob               DateTime?
  birthRegNo        String?
  bloodGroup        String?
  photoUrl          String?

  guardianNameEn    String
  guardianNameBn    String
  guardianPhone     String
  guardianRelation  String?
  addressEn         String?
  addressBn         String?
  isActive          Boolean         @default(true)
  createdAt         DateTime        @default(now())
  updatedAt         DateTime        @updatedAt

  enrollments       Enrollment[]
  invoices          Invoice[]
  payments          Payment[]
  attendances       Attendance[]
  marks             Mark[]
  resultSummaries   ResultSummary[]
}

model Enrollment {
  id          String   @id @default(cuid())
  studentId   String
  sessionId   String
  classId     String
  batchId     String
  rollNo      Int?
  isActive    Boolean  @default(true)
  createdAt   DateTime @default(now())

  student     Student  @relation(fields: [studentId], references: [id], onDelete: Cascade)
  session     Session  @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  class       Class    @relation(fields: [classId], references: [id], onDelete: Cascade)
  batch       Batch    @relation(fields: [batchId], references: [id], onDelete: Cascade)

  @@unique([studentId, sessionId, classId, batchId])
}

model Invoice {
  id           String        @id @default(cuid())
  receiptNo    String        @unique
  studentId    String
  type         InvoiceType
  billingMonth String?
  totalAmount  Int
  paidAmount   Int           @default(0)
  dueAmount    Int
  status       InvoiceStatus @default(UNPAID)
  dueDate      DateTime?
  createdAt    DateTime      @default(now())
  updatedAt    DateTime      @updatedAt

  student      Student       @relation(fields: [studentId], references: [id], onDelete: Cascade)
  payments     Payment[]

  @@unique([studentId, type, billingMonth])
}

model Payment {
  id             String        @id @default(cuid())
  invoiceId      String
  studentId      String
  amount         Int
  method         PaymentMethod @default(CASH)
  note           String?
  collectedById  String?
  paidAt         DateTime      @default(now())

  invoice        Invoice       @relation(fields: [invoiceId], references: [id], onDelete: Cascade)
  student        Student       @relation(fields: [studentId], references: [id], onDelete: Cascade)
  collectedBy    User?         @relation("CollectedBy", fields: [collectedById], references: [id], onDelete: SetNull)
}

model ClassRoutine {
  id          String    @id @default(cuid())
  sessionId   String
  classId     String
  batchId     String?
  subjectId   String
  teacherId   String
  dayOfWeek   DayOfWeek
  startTime   String
  endTime     String
  roomNo      String?
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt

  session     Session   @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  class       Class     @relation(fields: [classId], references: [id], onDelete: Cascade)
  batch       Batch?    @relation(fields: [batchId], references: [id], onDelete: SetNull)
  subject     Subject   @relation(fields: [subjectId], references: [id], onDelete: Cascade)
  teacher     User      @relation(fields: [teacherId], references: [id], onDelete: Cascade)

  @@index([sessionId, classId, dayOfWeek])
}

model Attendance {
  id          String           @id @default(cuid())
  sessionId   String
  classId     String
  batchId     String
  studentId   String
  date        DateTime
  status      AttendanceStatus
  smsSent     Boolean          @default(false)
  createdAt   DateTime         @default(now())
  updatedAt   DateTime         @updatedAt

  session     Session          @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  class       Class            @relation(fields: [classId], references: [id], onDelete: Cascade)
  batch       Batch            @relation(fields: [batchId], references: [id], onDelete: Cascade)
  student     Student          @relation(fields: [studentId], references: [id], onDelete: Cascade)

  @@unique([sessionId, classId, batchId, studentId, date])
}

model Exam {
  id           String          @id @default(cuid())
  titleEn      String
  titleBn      String
  sessionId    String
  classId      String
  batchId      String?
  isPublished  Boolean         @default(false)
  createdAt    DateTime        @default(now())
  updatedAt    DateTime        @updatedAt

  session      Session         @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  class        Class           @relation(fields: [classId], references: [id], onDelete: Cascade)
  batch        Batch?          @relation(fields: [batchId], references: [id], onDelete: SetNull)
  examSubjects ExamSubject[]
  marks        Mark[]
  summaries    ResultSummary[]
}

model ExamSubject {
  id         String  @id @default(cuid())
  examId     String
  subjectId  String
  fullMarks  Int     @default(100)
  passMarks  Int     @default(33)

  exam       Exam    @relation(fields: [examId], references: [id], onDelete: Cascade)
  subject    Subject @relation(fields: [subjectId], references: [id], onDelete: Cascade)

  @@unique([examId, subjectId])
}

model Mark {
  id            String   @id @default(cuid())
  examId        String
  studentId     String
  subjectId     String
  marksObtained Float
  gradePoint    Float
  letterGrade   String
  isPassed      Boolean

  exam          Exam     @relation(fields: [examId], references: [id], onDelete: Cascade)
  student       Student  @relation(fields: [studentId], references: [id], onDelete: Cascade)
  subject       Subject  @relation(fields: [subjectId], references: [id], onDelete: Cascade)

  @@unique([examId, studentId, subjectId])
}

model ResultSummary {
  id           String   @id @default(cuid())
  examId       String
  studentId    String
  totalMarks   Float
  gpa          Float
  letterGrade  String
  isPassed     Boolean
  meritRank    Int?
  updatedAt    DateTime @updatedAt

  exam         Exam     @relation(fields: [examId], references: [id], onDelete: Cascade)
  student      Student  @relation(fields: [studentId], references: [id], onDelete: Cascade)

  @@unique([examId, studentId])
}

model SmsLog {
  id         String    @id @default(cuid())
  sentById   String?
  recipient  String
  message    String
  language   String    @default("BN")
  provider   String    @default("BULKSMSBD")
  status     SmsStatus @default(PENDING)
  sandbox    Boolean   @default(false)
  errorMsg   String?
  createdAt  DateTime  @default(now())

  sentBy     User?     @relation(fields: [sentById], references: [id], onDelete: SetNull)
}

```

---

## ৩. পূর্ণাঙ্গ REST API চুক্তি

| Method | Endpoint | Access / Permission | বিবরণ |
| --- | --- | --- | --- |
| `POST` | `/api/auth/login` | Public | `identifier` (`userId` / `studentCode` / `phone`) + `password` দিয়ে লগইন ও JWT Access/Refresh Token প্রদান |
| `POST` | `/api/auth/refresh` | Public | Refresh token দিয়ে নতুন Access token ইস্যু |
| `POST` | `/api/auth/forgot-password` | Public (`ADMIN` বাদে) | OTP ছাড়া `identifier` + `phone` + `newPassword` দিয়ে পাসওয়ার্ড রিসেট (`ADMIN` হলে `403`) |
| `GET` | `/api/auth/me` | Authenticated | বর্তমান ইউজার, রোল, পারমিশন ও প্রোফাইল |
| `GET` | `/api/dashboard/analytics` | `ADMIN` | আজ, গত ৩০ দিন, চলতি মাস ও গত ৬ মাসের ফি কালেকশন, বকেয়া, শিক্ষার্থী সংখ্যা ও হাজিরা সারসংক্ষেপ |
| `GET` / `POST` | `/api/academic/sessions` | Authenticated / `ADMIN` | সেশন তালিকা ও তৈরি |
| `GET` / `POST` | `/api/academic/classes` | Authenticated / `ADMIN` | শ্রেণি (EV/BV সহ), ফি ও তালিকা |
| `GET` / `POST` | `/api/academic/batches` | Authenticated / `ADMIN` | ব্যাচ তালিকা ও তৈরি |
| `GET` / `POST` | `/api/academic/subjects` | Authenticated / `ADMIN` | বিষয় তালিকা ও তৈরি |
| `POST` | `/api/admissions` | `ADMIN` | ডিজিটাল ভর্তি, Student ID ও পাসওয়ার্ড তৈরি, প্রাথমিক ইনভয়েস/পেমেন্ট ও Receipt/Form/Slip পেলোড |
| `POST` | `/api/admissions/import-csv` | `ADMIN` | CSV থেকে বাল্ক শিক্ষার্থী ইমপোর্ট |
| `GET` | `/api/students` | `ADMIN` only | শ্রেণি/সেশন/ব্যাচভিত্তিক শিক্ষার্থী ও ক্রেডেনশিয়াল (`TEACHER`/`STUDENT` → `403`) |
| `GET` | `/api/students/:id` | `ADMIN` / Owner Student | শিক্ষার্থীর বিস্তারিত প্রোফাইল |
| `GET` | `/api/teachers/directory` | Authenticated (`ADMIN`, `TEACHER`, `STUDENT`) | **নতুন:** রিড-অনলি পাবলিক শিক্ষক ডিরেক্টরি (`isPublic = true`, `orderIndex` ক্রমে; `department`, `search` ফিল্টার)। `nameEn`, `nameBn`, `designationEn`, `designationBn`, `qualification`, `department`, `institution`, `photoUrl`, `portfolioUrl` রিটার্ন করে; ফোন/লগইন/পারমিশন নেই |
| `GET` | `/api/teachers` | `ADMIN` | **আপডেট:** পূর্ণ শিক্ষক তালিকা, পারমিশন ও `profile` অবজেক্ট (`portfolioUrl` সহ) |
| `POST` | `/api/teachers` | `ADMIN` | **আপডেট:** শিক্ষক অ্যাকাউন্ট + `TeacherPermission` + ঐচ্ছিক `TeacherProfile` (`http://`/`https://` যাচাইকৃত `portfolioUrl` সহ) এক ট্রানজ্যাকশনে তৈরি |
| `PATCH` | `/api/teachers/:id` | `ADMIN` | **আপডেট:** অ্যাকাউন্ট স্ট্যাটাস/ফোন/পাসওয়ার্ড ও `TeacherProfile` (`portfolioUrl` আপডেট বা `null` করা সহ) আপডেট |
| `PATCH` | `/api/teachers/:id/permissions` | `ADMIN` | Granular permissions (`canCollectFee`, `canTakeAttendance`, `canManageResults`, `canSendSms`) আপডেট |
| `GET` / `POST` | `/api/fees/invoices` | `ADMIN` / `CAN_COLLECT_FEE` | ইনভয়েস তালিকা ও তৈরি |
| `POST` | `/api/fees/invoices/generate-monthly` | `ADMIN` / Cron | মাসিক ফি ইনভয়েস জেনারেট (`[studentId, type, billingMonth]` গার্ডসহ) |
| `POST` | `/api/fees/payments` | `ADMIN` / `CAN_COLLECT_FEE` | পূর্ণ বা আংশিক পেমেন্ট গ্রহণ ও `UNPAID`/`PARTIAL`/`PAID` আপডেট |
| `GET` / `POST` | `/api/attendance` | Role-scoped / `CAN_TAKE_ATTENDANCE` | হাজিরা দেখা ও জমা দেওয়া (`smsSent` Duplicate-SMS Guard ও BulkSMSBD কিউসহ) |
| `GET` | `/api/routines` | Role-scoped | `ADMIN` সব, `TEACHER` নিজের, `STUDENT` enrollment অনুযায়ী ফিল্টারকৃত রুটিন |
| `POST` | `/api/routines` | `ADMIN` | একক রুটিন স্লট তৈরি |
| `PATCH` / `DELETE` | `/api/routines/:id` | `ADMIN` | রুটিন স্লট আপডেট বা অপসারণ |
| `POST` | `/api/routines/bulk-dummy` | `ADMIN` | সব শ্রেণির (EV/BV আলাদা রুটিন ও শিফটসহ) বাল্ক ডামি রুটিন তৈরি |
| `POST` | `/api/exams` | `ADMIN` / `CAN_MANAGE_RESULTS` | পরীক্ষা ও বিষয়ভিত্তিক পূর্ণ/পাস নম্বর সেটআপ |
| `POST` | `/api/exams/:id/marks` | `ADMIN` / `CAN_MANAGE_RESULTS` | নম্বর এন্ট্রি, গ্রেড/GPA হিসাব, compulsory fail গার্ড ও `meritRank` গণনা |
| `PATCH` | `/api/exams/:id/publish` | `ADMIN` / `CAN_MANAGE_RESULTS` | ফলাফল প্রকাশ বা আনপাবলিশ |
| `GET` | `/api/exams/:id/results` | Role-scoped | `isPublished: false` হলে শিক্ষার্থীর জন্য `403 Forbidden` |
| `POST` | `/api/sms/send` | `ADMIN` / `CAN_SEND_SMS` | BulkSMSBD-এর মাধ্যমে টার্গেটেড/বাল্ক SMS পাঠানো ও `SmsLog` সংরক্ষণ |
| `GET` | `/api/sms/logs` | `ADMIN` | SMS ডেলিভারি লগ |

---

### `portfolioUrl` ভ্যালিডেশন রেফারেন্স (Zod)

```ts
portfolioUrl: z
  .string()
  .trim()
  .url('Portfolio must be a valid URL')
  .refine((val) => /^https?:\/\//i.test(val), 'Only http/https URLs are allowed')
  .optional()
  .nullable()

```