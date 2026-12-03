-- ============================================================================
-- PulseHR HRMS — Supabase PostgreSQL Schema (Migration 001)
-- Covers core HRMS entities: departments, employees, attendance, attendance_events,
-- leave_balances, leave_requests, payroll, onboarding, onboarding_checklists,
-- plus policy, holiday, payroll configuration, audit trail, notifications, and rubric.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.hrms_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 1. Departments
CREATE TABLE IF NOT EXISTS public.departments (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  head_employee_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Employees
CREATE TABLE IF NOT EXISTS public.employees (
  id TEXT PRIMARY KEY,
  employee_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  gender TEXT NOT NULL CHECK (gender IN ('Female', 'Male', 'Non-Binary', 'Prefer not to say')),
  designation TEXT NOT NULL,
  department_id TEXT NOT NULL REFERENCES public.departments(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  joining_date DATE NOT NULL,
  exit_date DATE,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  employment_type TEXT NOT NULL CHECK (employment_type IN ('Full-Time', 'Contract', 'Intern')),
  status TEXT NOT NULL CHECK (status IN ('Active', 'Inactive', 'Exited')),
  aadhaar_masked TEXT NOT NULL DEFAULT 'XXXX XXXX 0000',
  pan_masked TEXT NOT NULL DEFAULT 'DEMOXX0000X',
  bank_account_masked TEXT NOT NULL DEFAULT 'XXXX-XXXX-0000',
  demo_portal_passcode TEXT,
  basic_salary INTEGER NOT NULL DEFAULT 0 CHECK (basic_salary >= 0),
  hra INTEGER NOT NULL DEFAULT 0 CHECK (hra >= 0),
  other_allowances INTEGER NOT NULL DEFAULT 0 CHECK (other_allowances >= 0),
  is_demo_record BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modified_by TEXT NOT NULL DEFAULT 'System',
  CONSTRAINT employees_exit_after_join CHECK (exit_date IS NULL OR exit_date >= joining_date)
);

CREATE INDEX IF NOT EXISTS idx_employees_department ON public.employees(department_id);
CREATE INDEX IF NOT EXISTS idx_employees_status ON public.employees(status);

-- 3. Working Day Policy & Public Holidays
CREATE TABLE IF NOT EXISTS public.working_day_policies (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  weekly_off_days JSONB NOT NULL DEFAULT '[0]'::jsonb,
  shift_start TEXT NOT NULL DEFAULT '09:30',
  shift_end TEXT NOT NULL DEFAULT '18:30',
  grace_minutes INTEGER NOT NULL DEFAULT 15 CHECK (grace_minutes BETWEEN 0 AND 120),
  half_day_hours_threshold NUMERIC(4,2) NOT NULL DEFAULT 4.5,
  count_weekend_override_as_work BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.public_holidays (
  id TEXT PRIMARY KEY,
  holiday_date DATE NOT NULL UNIQUE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Attendance Daily Summaries & Raw Check-In/Out Events
CREATE TABLE IF NOT EXISTS public.attendance (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('P', 'L', 'HD', 'LE', 'HD_LE', 'A', 'WO', 'PH', 'P_WO')),
  check_in TEXT,
  check_out TEXT,
  worked_hours NUMERIC(5,2),
  minutes_late INTEGER NOT NULL DEFAULT 0 CHECK (minutes_late >= 0),
  is_late BOOLEAN NOT NULL DEFAULT FALSE,
  approved_override BOOLEAN NOT NULL DEFAULT FALSE,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modified_by TEXT NOT NULL DEFAULT 'System',
  CONSTRAINT attendance_emp_date_unique UNIQUE (employee_id, attendance_date)
);

CREATE INDEX IF NOT EXISTS idx_attendance_date ON public.attendance(attendance_date);

CREATE TABLE IF NOT EXISTS public.attendance_events (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  event_date DATE NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('check_in', 'check_out')),
  event_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  time_local TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('Web Portal', 'Biometric Demo', 'HR Manual')),
  idempotency_key TEXT NOT NULL UNIQUE,
  recorded_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attendance_events_emp_date ON public.attendance_events(employee_id, event_date);

-- Persistent API idempotency table (prevents double check-ins across serverless workers)
CREATE TABLE IF NOT EXISTS public.api_idempotency_keys (
  scope_key TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  response_body JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (scope_key, idempotency_key)
);

-- 5. Leave Balances & Leave Requests
CREATE TABLE IF NOT EXISTS public.leave_balances (
  employee_id TEXT PRIMARY KEY REFERENCES public.employees(id) ON DELETE CASCADE,
  casual_quota NUMERIC(5,1) NOT NULL DEFAULT 5 CHECK (casual_quota >= 0),
  sick_quota NUMERIC(5,1) NOT NULL DEFAULT 8 CHECK (sick_quota >= 0),
  earned_quota NUMERIC(5,1) NOT NULL DEFAULT 15 CHECK (earned_quota >= 0),
  casual_used NUMERIC(5,1) NOT NULL DEFAULT 0 CHECK (casual_used >= 0),
  sick_used NUMERIC(5,1) NOT NULL DEFAULT 0 CHECK (sick_used >= 0),
  earned_used NUMERIC(5,1) NOT NULL DEFAULT 0 CHECK (earned_used >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.leave_requests (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  leave_type TEXT NOT NULL CHECK (leave_type IN ('Casual', 'Sick', 'Earned')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_half_day BOOLEAN NOT NULL DEFAULT FALSE,
  duration_days NUMERIC(5,1) NOT NULL CHECK (duration_days > 0),
  counted_dates JSONB NOT NULL DEFAULT '[]'::jsonb,
  excluded_dates JSONB NOT NULL DEFAULT '[]'::jsonb,
  reason TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Draft', 'Pending', 'Approved', 'Rejected', 'Cancelled')),
  reviewer_comment TEXT,
  reviewed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modified_by TEXT NOT NULL DEFAULT 'System',
  CONSTRAINT leave_end_after_start CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_leave_requests_emp_status ON public.leave_requests(employee_id, status);

-- 6. Payroll Configuration & Monthly Payroll Runs
CREATE TABLE IF NOT EXISTS public.payroll_configs (
  id TEXT PRIMARY KEY DEFAULT 'demo-rates',
  pf_employee_rate NUMERIC(5,4) NOT NULL DEFAULT 0.1200,
  pf_employer_rate NUMERIC(5,4) NOT NULL DEFAULT 0.1200,
  esi_employee_rate NUMERIC(5,4) NOT NULL DEFAULT 0.0075,
  esi_employer_rate NUMERIC(5,4) NOT NULL DEFAULT 0.0325,
  esi_gross_ceiling INTEGER NOT NULL DEFAULT 21000,
  lop_divisor INTEGER NOT NULL DEFAULT 26 CHECK (lop_divisor BETWEEN 1 AND 31),
  professional_tax_demo INTEGER NOT NULL DEFAULT 200,
  tds_demo_rate NUMERIC(5,4) NOT NULL DEFAULT 0.0500,
  tds_monthly_threshold INTEGER NOT NULL DEFAULT 50000,
  is_demo_config BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payroll (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  salary_month TEXT NOT NULL CHECK (salary_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  basic_salary INTEGER NOT NULL CHECK (basic_salary >= 0),
  hra INTEGER NOT NULL CHECK (hra >= 0),
  other_allowances INTEGER NOT NULL CHECK (other_allowances >= 0),
  gross_salary INTEGER NOT NULL CHECK (gross_salary >= 0),
  pf_employee INTEGER NOT NULL CHECK (pf_employee >= 0),
  pf_employer INTEGER NOT NULL CHECK (pf_employer >= 0),
  esi_employee INTEGER NOT NULL CHECK (esi_employee >= 0),
  esi_employer INTEGER NOT NULL CHECK (esi_employer >= 0),
  professional_tax INTEGER NOT NULL CHECK (professional_tax >= 0),
  tds_demo INTEGER NOT NULL CHECK (tds_demo >= 0),
  lop_days NUMERIC(4,1) NOT NULL DEFAULT 0 CHECK (lop_days >= 0),
  lop_deduction INTEGER NOT NULL DEFAULT 0 CHECK (lop_deduction >= 0),
  total_deductions INTEGER NOT NULL CHECK (total_deductions >= 0),
  net_salary INTEGER NOT NULL CHECK (net_salary >= 0),
  status TEXT NOT NULL CHECK (status IN ('Draft', 'Finalized')),
  finalized_by TEXT,
  finalized_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modified_by TEXT NOT NULL DEFAULT 'System',
  CONSTRAINT payroll_emp_month_unique UNIQUE (employee_id, salary_month)
);

CREATE INDEX IF NOT EXISTS idx_payroll_month ON public.payroll(salary_month);

-- 7. Onboarding Master & Checklists (Documents + Induction Tasks)
CREATE TABLE IF NOT EXISTS public.onboarding (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL UNIQUE REFERENCES public.employees(id) ON DELETE CASCADE,
  completion_status TEXT NOT NULL DEFAULT 'Not Started' CHECK (completion_status IN ('Not Started', 'In Progress', 'Completed')),
  docs_progress INTEGER NOT NULL DEFAULT 0 CHECK (docs_progress BETWEEN 0 AND 100),
  induction_progress INTEGER NOT NULL DEFAULT 0 CHECK (induction_progress BETWEEN 0 AND 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modified_by TEXT NOT NULL DEFAULT 'System'
);

CREATE TABLE IF NOT EXISTS public.onboarding_checklists (
  id TEXT PRIMARY KEY,
  onboarding_id TEXT NOT NULL REFERENCES public.onboarding(id) ON DELETE CASCADE,
  employee_id TEXT NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  item_kind TEXT NOT NULL CHECK (item_kind IN ('document', 'induction')),
  doc_type TEXT,
  doc_status TEXT CHECK (doc_status IN ('Pending', 'Received', 'Verified')),
  file_name TEXT,
  task_title TEXT,
  task_category TEXT CHECK (task_category IN ('Orientation', 'Compliance', 'IT & Systems', 'Team')),
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modified_by TEXT NOT NULL DEFAULT 'System'
);

CREATE INDEX IF NOT EXISTS idx_onboarding_checklists_emp ON public.onboarding_checklists(employee_id, item_kind);

-- 8. Audit Trail, Candidate Evaluation & HR Notifications
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id TEXT PRIMARY KEY,
  event_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL CHECK (actor_role IN ('HR_ADMIN', 'MANAGER', 'EMPLOYEE')),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  summary TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_ts ON public.audit_logs(event_timestamp DESC);

CREATE TABLE IF NOT EXISTS public.candidate_evaluations (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  prompt TEXT NOT NULL,
  response TEXT NOT NULL,
  reviewer_score NUMERIC(5,1) NOT NULL DEFAULT 0,
  max_score NUMERIC(5,1) NOT NULL DEFAULT 25,
  reviewer_notes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modified_by TEXT NOT NULL DEFAULT 'System'
);

CREATE TABLE IF NOT EXISTS public.app_notifications (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'success')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_read BOOLEAN NOT NULL DEFAULT FALSE
);

-- Updated-at triggers across mutable tables
DROP TRIGGER IF EXISTS trg_departments_updated_at ON public.departments;
CREATE TRIGGER trg_departments_updated_at BEFORE UPDATE ON public.departments FOR EACH ROW EXECUTE FUNCTION public.hrms_set_updated_at();

DROP TRIGGER IF EXISTS trg_employees_updated_at ON public.employees;
CREATE TRIGGER trg_employees_updated_at BEFORE UPDATE ON public.employees FOR EACH ROW EXECUTE FUNCTION public.hrms_set_updated_at();

DROP TRIGGER IF EXISTS trg_working_day_policies_updated_at ON public.working_day_policies;
CREATE TRIGGER trg_working_day_policies_updated_at BEFORE UPDATE ON public.working_day_policies FOR EACH ROW EXECUTE FUNCTION public.hrms_set_updated_at();

DROP TRIGGER IF EXISTS trg_attendance_updated_at ON public.attendance;
CREATE TRIGGER trg_attendance_updated_at BEFORE UPDATE ON public.attendance FOR EACH ROW EXECUTE FUNCTION public.hrms_set_updated_at();

DROP TRIGGER IF EXISTS trg_leave_balances_updated_at ON public.leave_balances;
CREATE TRIGGER trg_leave_balances_updated_at BEFORE UPDATE ON public.leave_balances FOR EACH ROW EXECUTE FUNCTION public.hrms_set_updated_at();

DROP TRIGGER IF EXISTS trg_leave_requests_updated_at ON public.leave_requests;
CREATE TRIGGER trg_leave_requests_updated_at BEFORE UPDATE ON public.leave_requests FOR EACH ROW EXECUTE FUNCTION public.hrms_set_updated_at();

DROP TRIGGER IF EXISTS trg_payroll_configs_updated_at ON public.payroll_configs;
CREATE TRIGGER trg_payroll_configs_updated_at BEFORE UPDATE ON public.payroll_configs FOR EACH ROW EXECUTE FUNCTION public.hrms_set_updated_at();

DROP TRIGGER IF EXISTS trg_payroll_updated_at ON public.payroll;
CREATE TRIGGER trg_payroll_updated_at BEFORE UPDATE ON public.payroll FOR EACH ROW EXECUTE FUNCTION public.hrms_set_updated_at();

DROP TRIGGER IF EXISTS trg_onboarding_updated_at ON public.onboarding;
CREATE TRIGGER trg_onboarding_updated_at BEFORE UPDATE ON public.onboarding FOR EACH ROW EXECUTE FUNCTION public.hrms_set_updated_at();

DROP TRIGGER IF EXISTS trg_onboarding_checklists_updated_at ON public.onboarding_checklists;
CREATE TRIGGER trg_onboarding_checklists_updated_at BEFORE UPDATE ON public.onboarding_checklists FOR EACH ROW EXECUTE FUNCTION public.hrms_set_updated_at();
