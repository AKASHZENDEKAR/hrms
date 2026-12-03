-- ============================================================================
-- PulseHR HRMS — Optional Default Seed Baseline (Migration 003)
-- Idempotently inserts baseline departments, policies, holidays, and payroll demo config.
-- Note: Full initial demo employee/attendance/leave/payroll/onboarding rows can also be
-- imported safely via the in-app "Sync / Migrate Demo Data to Supabase" button or seed endpoint.
-- ============================================================================

INSERT INTO public.departments (id, code, name, head_employee_id)
VALUES
  ('dept-hr', 'HR', 'Human Resources', 'emp-001'),
  ('dept-it', 'ENG', 'Engineering & IT', 'emp-002'),
  ('dept-sales', 'SLS', 'Sales & Growth', 'emp-005'),
  ('dept-fin', 'FIN', 'Finance & Payroll', 'emp-007'),
  ('dept-ops', 'OPS', 'Operations', 'emp-009')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.working_day_policies (
  id, name, weekly_off_days, shift_start, shift_end, grace_minutes, half_day_hours_threshold, count_weekend_override_as_work
)
VALUES (
  'policy-default',
  'Standard Mon–Sat (Sun Off, Demo 24-26 Workdays)',
  '[0]'::jsonb,
  '09:30',
  '18:30',
  15,
  4.5,
  TRUE
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.public_holidays (id, holiday_date, name)
VALUES
  ('hol-1', '2026-11-11', 'Demo Heritage Day (Public Holiday)'),
  ('hol-2', '2026-12-25', 'Christmas Day (Public Holiday)')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.payroll_configs (
  id, pf_employee_rate, pf_employer_rate, esi_employee_rate, esi_employer_rate,
  esi_gross_ceiling, lop_divisor, professional_tax_demo, tds_demo_rate, tds_monthly_threshold, is_demo_config
)
VALUES (
  'demo-rates', 0.12, 0.12, 0.0075, 0.0325, 21000, 26, 200, 0.05, 50000, TRUE
)
ON CONFLICT (id) DO NOTHING;
