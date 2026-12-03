-- ============================================================================
-- PulseHR HRMS — Supabase Row Level Security (RLS) Policies (Migration 002)
-- Secures all HRMS tables against direct anonymous browser access.
-- All authenticated app requests run through Next.js Route Handlers with HMAC RBAC
-- using the server-only SUPABASE_SERVICE_ROLE_KEY (never exposed to browser).
-- Supporting JWT-claim policies are also included for optional Supabase Auth users.
-- ============================================================================

ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.working_day_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_checklists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.candidate_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_notifications ENABLE ROW LEVEL SECURITY;

-- Grant table/sequence/function privileges to service_role (used by Next.js server routes)
GRANT USAGE ON SCHEMA public TO service_role, authenticated;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.employees, public.payroll TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO service_role;

-- Explicitly block all anonymous public queries directly via PostgREST / anon key
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'departments',
    'employees',
    'working_day_policies',
    'public_holidays',
    'attendance',
    'attendance_events',
    'api_idempotency_keys',
    'leave_balances',
    'leave_requests',
    'payroll_configs',
    'payroll',
    'onboarding',
    'onboarding_checklists',
    'audit_logs',
    'candidate_evaluations',
    'app_notifications'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Deny anon direct access" ON public.%I;', tbl);
    EXECUTE format(
      'CREATE POLICY "Deny anon direct access" ON public.%I FOR ALL TO anon USING (false) WITH CHECK (false);',
      tbl
    );
  END LOOP;
END $$;

-- Role-aware policies for Supabase-authenticated JWT users (if enabled alongside Next.js APIs)
DROP POLICY IF EXISTS "HR Admin full access employees" ON public.employees;
CREATE POLICY "HR Admin full access employees"
  ON public.employees
  FOR ALL
  TO authenticated
  USING ((auth.jwt() ->> 'app_role') = 'HR_ADMIN')
  WITH CHECK ((auth.jwt() ->> 'app_role') = 'HR_ADMIN');

DROP POLICY IF EXISTS "Employee self read" ON public.employees;
CREATE POLICY "Employee self read"
  ON public.employees
  FOR SELECT
  TO authenticated
  USING (
    id = (auth.jwt() ->> 'employee_id')
    OR (
      (auth.jwt() ->> 'app_role') = 'MANAGER'
      AND department_id = (auth.jwt() ->> 'department_id')
    )
  );

DROP POLICY IF EXISTS "Payroll strictly restricted to HR Admin or self" ON public.payroll;
CREATE POLICY "Payroll strictly restricted to HR Admin or self"
  ON public.payroll
  FOR SELECT
  TO authenticated
  USING (
    (auth.jwt() ->> 'app_role') = 'HR_ADMIN'
    OR (
      (auth.jwt() ->> 'app_role') = 'EMPLOYEE'
      AND employee_id = (auth.jwt() ->> 'employee_id')
    )
  );

DROP POLICY IF EXISTS "Payroll writes HR Admin only" ON public.payroll;
CREATE POLICY "Payroll writes HR Admin only"
  ON public.payroll
  FOR ALL
  TO authenticated
  USING ((auth.jwt() ->> 'app_role') = 'HR_ADMIN')
  WITH CHECK ((auth.jwt() ->> 'app_role') = 'HR_ADMIN');
