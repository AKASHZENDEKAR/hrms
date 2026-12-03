# PulseHR — HRMS Application (Next.js 15 + Supabase PostgreSQL)

A full-stack Next.js 15 App Router + TypeScript + Tailwind CSS HRMS platform connected to **Supabase PostgreSQL** with Row Level Security (RLS), HMAC-signed RBAC sessions, and a safe one-click migration workflow for existing browser `localStorage` demo data.

> **DEMO ENVIRONMENT NOTICE:** Seed profiles, masked Aadhaar/PAN/Bank placeholders (`XXXX`), and PF/ESI/TDS rates are configurable synthetic values unless populated with real operational data. Never commit real `.env.local` secrets.

---

## Core Modules & Database Persistence

- **Dashboard:** KPI metrics, accessible SVG charts (Chart/Table toggle), self check-in/out actions, RBAC-scoped approval queues, and audit log stream.
- **Role-Based Access Control (RBAC):** Server-signed (`HMAC-SHA256`) `HttpOnly` session cookies (`hrms_demo_session`) integrated with Supabase PostgreSQL queries (`scopeHrmsStateForSession`) and table-level RLS:
  - **HR Admin (`jane.smith@example.com` / `DEMO-HR-2026`):** Full employee CRUD, CSV/XLSX import, Attendance & Policy settings, Leave approvals, Payroll calculation/rates/finalization, Onboarding verification, DB Migration/Seed, and all 6 HR Reports.
  - **Department Manager (`john.doe@example.com` / `DEMO-MGR-2026`):** Department-scoped roster (salaries/IDs masked), team attendance marking, subordinate leave approvals, read-only onboarding visibility, department reports (payroll hidden).
  - **Employee Self-Service (`alice.johnson@example.com` / `DEMO-EMP-2026`, or newly onboarded employees using their Email ID + `DEMO-<EMP-CODE>`):** Own profile, idempotent check-in/out, leave requests, induction checklist, and own printable PDF Demo Payslip.
- **Employee Management (`employees` + `departments`):** Create, read, update, delete, search, filter, sort, pagination, inline quick edit, slide-over detail drawer, CSV/XLSX bulk import & export, unique `employee_code` & `email` constraints.
- **Attendance Management (`attendance` + `attendance_events` + `api_idempotency_keys`):** Mark Present/Absent/Leave/Weekly Off/Holiday/Half-Day/Weekend Override (`P*`), idempotent Check-In/Check-Out (persisted in PostgreSQL across serverless restarts), late flagging (`> graceMinutes`), Attendance % & Absenteeism Rate math.
- **Leave Management (`leave_requests` + `leave_balances`):** `Draft → Pending → Approved/Rejected → Cancelled`, Casual/Sick/Earned leave balances, automatic weekly off/public holiday exclusion, half-day `0.5` capacity rules, automatic `attendance` & `leave_balances` sync on approval/cancellation.
- **Payroll Management (`payroll` + `payroll_configs`):** Basic, HRA, Other Allowances, Gross, PF (12% Demo EE/ER), ESI (0.75% EE / 3.25% ER when Gross ≤ ₹21,000), PT, TDS, LOP deduction (`/26` configurable), Net Salary, `UNIQUE (employee_id, salary_month)` guard, Draft → Finalized lock, and printable PDF Demo Payslip Modal.
- **Employee Onboarding (`onboarding` + `onboarding_checklists`):** Offer Letter, Appointment Letter, ID Proof, PAN Card, Bank Details, **Educational Certificate**, Passport Photo checklists, Induction checklist, and tracked completion status (`Not Started` / `In Progress` / `Completed`).
- **6 Dynamic HR Reports (`/api/reports` & Reports tab):**
  1. Employee Master Report
  2. Monthly Attendance Report
  3. Leave Summary Report (month-scoped usage + remaining balance)
  4. Payroll Summary Report (HR Admin / Employee self-only)
  5. New Joiners Report
  6. Employee Exits Report
  All exportable as CSV, Excel `.xlsx`, and printable PDF.

---

## Database Schema & Migrations (`supabase/migrations/`)

1. [`001_hrms_schema.sql`](supabase/migrations/001_hrms_schema.sql) — Creates tables `departments`, `employees`, `working_day_policies`, `public_holidays`, `attendance`, `attendance_events`, `api_idempotency_keys`, `leave_balances`, `leave_requests`, `payroll_configs`, `payroll`, `onboarding`, `onboarding_checklists`, `audit_logs`, `candidate_evaluations`, `app_notifications` with primary keys, foreign keys (`ON DELETE CASCADE`), unique constraints, `CHECK` constraints, indexes, and `updated_at` triggers.
2. [`002_rls_policies.sql`](supabase/migrations/002_rls_policies.sql) — Enables Row Level Security (`RLS`) on all 16 tables, explicitly blocks all direct `anon` access via PostgREST, and adds `HR_ADMIN` / `MANAGER` / `EMPLOYEE` row policies. Privileged DB mutations execute exclusively inside authenticated Next.js Route Handlers using server-only `SUPABASE_SERVICE_ROLE_KEY`.
3. [`003_seed_demo_data.sql`](supabase/migrations/003_seed_demo_data.sql) — Idempotently seeds baseline `departments`, `working_day_policies`, `public_holidays`, and `payroll_configs`.

---

## Setup Instructions (Supabase + Local Development)

### 1. Create Supabase Project & Run SQL Migrations
1. Create a new project in [Supabase Dashboard](https://supabase.com/dashboard).
2. Open **SQL Editor** in your Supabase project and execute the migration scripts **in exact numeric order**:
   - Run `supabase/migrations/001_hrms_schema.sql`
   - Run `supabase/migrations/002_rls_policies.sql`
   - Run `supabase/migrations/003_seed_demo_data.sql`
3. Copy your project credentials from **Project Settings → API**:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public key** → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role secret key** → `SUPABASE_SERVICE_ROLE_KEY` (**never expose in frontend code**)

### 2. Configure Environment Variables
Copy `.env.local.example` to `.env.local`:

```bash
cp .env.local.example .env.local
```

Update `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-public-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-secret-key
HRMS_SESSION_SECRET=replace-with-a-random-32-plus-character-secret
```

### 3. Install Dependencies & Run Locally

```bash
npm install
npm run typecheck
npm run lint
npm test
npm run build
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

*(Note: If Supabase env vars are omitted during quick offline UI evaluation, the app automatically runs in `Local Fallback` mode using browser `localStorage` and shows a `Local Demo` status pill in the header.)*

---

## Safe Migration of Existing Browser Demo Data

To migrate records previously saved in browser `localStorage` (`hrms_demo_workspace_v1`) into Supabase PostgreSQL without losing your local backup:

1. Sign in as **HR Admin** (`jane.smith@example.com` / `DEMO-HR-2026`).
2. Click the **"Migrate / Seed Database"** banner (or open **Profile Menu → Supabase DB & Migration**).
3. Inspect the snapshot counts read from `localStorage` (`Employees`, `Attendance`, `Leave Requests`, `Payroll`, `Onboarding Docs`, `Induction Tasks`).
4. Click **Migrate Browser Data to Supabase** (or **Seed Default Demo Dataset** if starting fresh).
5. The server endpoint (`POST /api/migrate-demo`) safely skips any existing IDs, `employee_code`s, `email`s, `(employee_id, attendance_date)` pairs, or `(employee_id, salary_month)` pairs to prevent duplicates, displays itemized `added` / `skipped` counts, and **leaves your browser `localStorage` intact**.

---

## Security Architecture

- **Zero Exposed Service Key:** `SUPABASE_SERVICE_ROLE_KEY` is read strictly inside `src/lib/supabase/server.ts`, guarded by `typeof window !== "undefined"` checks, and never imported by client components.
- **Row Level Security:** All tables enable RLS and deny direct `anon` queries; Route Handlers enforce `requireAuth(...)` via `HMAC-SHA256` `HttpOnly` cookies before touching Supabase.
- **Input Validation & Sanitization:** Calendar date validation (`isValidIsoDate`), bounds/finite checks on payroll rates & LOP, duplicate employee/attendance/leave/payroll guards, and spreadsheet formula injection neutralization (`=`, `+`, `-`, `@` escaped).
- **Security Headers:** `CSP` (`connect-src 'self' https://*.supabase.co wss://*.supabase.co`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy` in `next.config.ts`.

---

## Vercel Production Deployment

1. Push the repository to GitHub / GitLab / Bitbucket (ensure `.env.local` is gitignored).
2. Import the project into **Vercel** (`Next.js` framework preset).
3. In **Project Settings → Environment Variables**, configure:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `HRMS_SESSION_SECRET` (strong random 32+ char string)
4. Verify your Supabase migrations (`001`, `002`, `003`) have already been applied to the target Supabase database, then trigger **Deploy** on Vercel.
5. Check `/api/health` after deploy to verify `"environment": "SUPABASE_POSTGRES"` and `"connected": true`.

---

## Verification & Testing Status

- Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` locally after running `npm install` and configuring `.env.local`.
- Unit tests in [`tests/hrms-engine.test.ts`](tests/hrms-engine.test.ts) cover working day calculations, attendance percentages, half-day & holiday leave exclusion, balance restoration, PF/ESI/LOP payroll calculations, HMAC session validation, CSV injection protection, RBAC credential masking, row mappers (`employees`, `attendance`, `leave_requests`, `payroll`), onboarding completion computation (`Educational Certificate (Demo)` + induction tasks), and server-side RBAC workspace scoping.
