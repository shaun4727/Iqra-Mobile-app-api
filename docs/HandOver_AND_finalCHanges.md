নিচে `iqra-school-web` ও `iqra-school-mobile` ইন্টিগ্রেশনের জন্য একটি সম্পূর্ণ `HANDOVER.md` টেমপ্লেট এবং লাইভ/প্রোডাকশন ডিপ্লয়মেন্টের আগে আপনার করণীয় পরিবর্তনের তালিকা দেওয়া হলো।

---

## ১. `HANDOVER.md` (প্রজেক্ট রুটে সংরক্ষণ করার জন্য)

```markdown
# Iqra Model Academy Backend — Frontend & Mobile Handover Guide

## 1. Overview & Runtime
- **Stack:** Node.js, Express, TypeScript, Prisma ORM, PostgreSQL
- **Local Base URL:** `http://localhost:4000/api`
- **Date Format:** ISO 8601 strings for timestamps; `YYYY-MM-DD` for attendance/date inputs
- **Timezone Alignment:** Dashboard and attendance date ranges align with `Asia/Dhaka` (`+06:00`)

## 2. Standard Response Envelope
All endpoints return a consistent JSON structure.

### Success Response
```json
{
  "success": true,
  "message": "Human-readable status message",
  "data": {}
}

```

### Error Response

```json
{
  "success": false,
  "message": "Error description",
  "errors": {}
}

```

### Common HTTP Status Codes

| Status | Meaning | Frontend / Mobile Handling |
| --- | --- | --- |
| `200` / `201` | OK / Created | Render payload (`data`) |
| `400` | Validation / Bad Request | Show field or form validation error |
| `401` | Unauthorized / Expired Token | Attempt `POST /api/auth/refresh`; if that fails, redirect to Login |
| `403` | Forbidden | Hide restricted action or show permission/unpublished notice |
| `404` | Not Found | Show not-found state |
| `409` | Conflict (Duplicate / Unique) | Show duplicate record warning |
| `429` | Too Many Requests | Rate limit hit; pause retries and prompt user to wait |
| `500` | Server Error | Show fallback error message and log request context |

## 3. Authentication & Token Flow

1. **Login (`POST /api/auth/login`):** Send `identifier` (`userId` or `phone`) and `password`. Store `accessToken` and `refreshToken` securely (memory/secure storage for web; secure keychain/storage for mobile).
2. **Authenticated Requests:** Attach header `Authorization: Bearer <accessToken>`.
3. **Refresh (`POST /api/auth/refresh`):** On `401`, refresh the token pair once and retry the failed request.
4. **Current User & Permissions (`GET /api/auth/me`):** Fetch logged-in user role and teacher permission flags on app launch/session restore.

## 4. Roles & Teacher Permission Matrix

| Role / Flag | Capabilities |
| --- | --- |
| `ADMIN` | Full access to institution settings, academic setup (`Session`, `Class`, `Batch`, `Subject`), teacher management & permissions, admissions, invoices & payments, dashboard analytics, attendance, routines CRUD, exams & results, and targeted/bulk SMS. |
| `TEACHER` | Base access includes viewing own assigned routine slots (`GET /api/routines`). Additional actions depend on permission flags: `canCollectFee`, `canTakeAttendance`, `canManageResults`, `canSendSms`. |
| `STUDENT` | View own profile/invoices, view routine for enrolled session/class/batch (`GET /api/routines`), and view own exam results (`GET /api/exams/:id/results`) **only when `exam.isPublished === true**`. |

## 5. Core API Modules

* **Auth:** `POST /api/auth/login`, `POST /api/auth/refresh`, `GET /api/auth/me`
* **Institution & Academic:** `/api/settings`, `/api/academic/*`
* **Teachers:** `/api/teachers`
* **Admissions, Fees & Payments:** `POST /api/admissions`, `GET /api/invoices`, `POST /api/invoices/generate-monthly`, `POST /api/payments`
* **Dashboard:** `GET /api/dashboard/summary`
* **Attendance:** `POST /api/attendance/bulk`
* **Routines:** `GET /api/routines`, `POST /api/routines`, `PATCH /api/routines/:id`, `DELETE /api/routines/:id`
* **Exams & Results:** `POST /api/exams`, `POST /api/exams/:id/marks`, `PATCH /api/exams/:id/publish`, `GET /api/exams/:id/results`
* **SMS Center:** `POST /api/sms/send`, `GET /api/sms/logs`

## 6. Frontend (`iqra-school-web`) & Mobile (`iqra-school-mobile`) Notes

* **Role-Based UI Gating:** For `TEACHER` accounts, conditionally render Attendance, Fee Collection, Result Entry/Publish, and SMS Center controls based on `canTakeAttendance`, `canCollectFee`, `canManageResults`, and `canSendSms`.
* **Routine Day Keys:** Routine entries use day codes (`SAT`, `SUN`, `MON`, `TUE`, `WED`, `THU`, `FRI`). Map these to localized labels (`শনি`–`শুক্র` or `Sat`–`Fri`) in the UI.
* **Unpublished Exams:** Handle `403` on `GET /api/exams/:id/results` for students as *"Result not published yet"* rather than a crash.

```

---

## ২. লাইভে যাওয়ার আগে যে পরিবর্তনগুলো করতে হবে (Pre-Live Checklist)

| Category | Required Change Before Going Live | Why It Matters |
| :--- | :--- | :--- |
| **BulkSMSBD Gateway** | `.env`-এ `BULKSMSBD_SANDBOX=false` করুন এবং আসল `BULKSMSBD_API_KEY` ও অনুমোদিত `BULKSMSBD_SENDER_ID` (প্রয়োজনে `BULKSMSBD_API_URL`) বসান। | Sandbox মোডে আসল SMS যায় না; লাইভ ক্রেডিট ও গেটওয়ে চালু করতে এটি আবশ্যক। |
| **Secrets & JWT Keys** | শক্তিশালী র‍্যান্ডম JWT secrets ও ডাটাবেস ক্রেডেনশিয়াল সেট করুন; ডেভেলপমেন্টের ডিফল্ট/উইক সিক্রেট বা `.env` ফাইল Git-এ রাখবেন না। | টোকেন জালিয়াতি ও ডাটাবেস অ্যাক্সেস সুরক্ষিত রাখতে। |
| **CORS & Environment** | `NODE_ENV=production` সেট করুন এবং `iqra-school-web` ও মোবাইল অ্যাপের অনুমোদিত অরিজিন/ডোমেইন CORS কনফিগারেশনে সীমাবদ্ধ রাখুন। | অননুমোদিত ওয়েবসাইট থেকে API কল আটকাতে। |
| **Database & Migrations** | প্রোডাকশন PostgreSQL-এ Prisma migrations (`prisma migrate deploy`) এবং প্রয়োজনীয় প্রাথমিক/সিডেড ডেটা (যেমন `InstitutionSetting`, সেশন, শ্রেণি) যাচাই করুন। | স্কিমা ও প্রাথমিক কনফিগারেশন যেন লাইভ ডাটাবেসে প্রস্তুত থাকে। |
| **Build & Process Manager** | লাইভ সার্ভারে `pnpm typecheck && pnpm lint && pnpm build` চালিয়ে `dist/` তৈরি করুন এবং `PM2` বা `Docker Compose` দিয়ে `dist/server.js` চালু রেখে লগ (`SmsLog`, cron, error logs) পর্যবেক্ষণ করুন। | স্থিতিশীল ব্যাকএন্ড রানটাইম ও অটো-রিস্টার্ট নিশ্চিত করতে। |
| **Rate Limits & Cron** | প্রোডাকশন ট্রাফিক অনুযায়ী `/api/auth/login` ও `/api/sms/send`-এর rate limit এবং মাসিক ডিউ cron শিডিউল যাচাই করুন। | Login brute-force, দুর্ঘটনাবশত bulk SMS খরচ, ও ভুল সময়ে বিল তৈরি প্রতিরোধ করতে। |

```