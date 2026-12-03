import type { SupabaseClient } from "@supabase/supabase-js";
import { scopeHrmsStateForSession } from "@/lib/hrms-engine";
import {
  SEED_DEPARTMENTS,
  SEED_HOLIDAYS,
  SEED_PAYROLL_CONFIG,
  SEED_WORKING_POLICY,
} from "@/lib/seed-data";
import { getSupabaseAdmin, isSupabaseDbConfigured } from "@/lib/supabase/server";
import {
  computeOnboardingSummaryRow,
  computeUsedLeaveTotals,
  type DbAttendanceEventRow,
  type DbAttendanceRow,
  type DbAuditLogRow,
  type DbDepartmentRow,
  type DbEmployeeRow,
  type DbEvaluationRow,
  type DbLeaveBalanceRow,
  type DbLeaveRequestRow,
  type DbNotificationRow,
  type DbOnboardingChecklistRow,
  type DbPayrollConfigRow,
  type DbPayrollRow,
  type DbPublicHolidayRow,
  type DbWorkingPolicyRow,
  mapAttendanceEventToDb,
  mapAttendanceToDb,
  mapAuditLogToDb,
  mapDbAttendance,
  mapDbAttendanceEvent,
  mapDbAuditLog,
  mapDbChecklistRow,
  mapDbDepartment,
  mapDbEmployee,
  mapDbEvaluation,
  mapDbLeaveBalance,
  mapDbLeaveRequest,
  mapDbNotification,
  mapDbPayroll,
  mapDbPayrollConfig,
  mapDbPublicHoliday,
  mapDbWorkingPolicy,
  mapDepartmentToDb,
  mapEmployeeToDb,
  mapEvaluationToDb,
  mapInductionTaskToDb,
  mapLeaveEntitlementToDb,
  mapLeaveRequestToDb,
  mapNotificationToDb,
  mapOnboardingDocToDb,
  mapPayrollConfigToDb,
  mapPayrollToDb,
  mapPublicHolidayToDb,
  mapWorkingPolicyToDb,
} from "@/lib/supabase/mappers";
import type {
  AttendanceEvent,
  AttendanceRecord,
  AuditLogEntry,
  Employee,
  HrmsState,
  InductionTask,
  LeaveEntitlement,
  LeaveRequest,
  OnboardingDocument,
  PayrollConfig,
  PayrollEntry,
  PublicHoliday,
  SessionUser,
  WorkingDayPolicy,
} from "@/types/hrms";

export interface DatabaseHealthStatus {
  configured: boolean;
  connected: boolean;
  employeeCount?: number;
  error?: string;
}

export interface MigrationEntityCount {
  imported: number;
  skipped: number;
}

export interface MigrationReport {
  ok: boolean;
  summary: Record<string, MigrationEntityCount>;
  errors: string[];
  auditEntry?: AuditLogEntry;
}

function assertDb(): SupabaseClient {
  const client = getSupabaseAdmin();
  if (!client) {
    throw new Error(
      "Supabase PostgreSQL is not configured. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local."
    );
  }
  return client;
}

function throwIfError(error: { message: string } | null, context: string): void {
  if (error) {
    throw new Error(`Supabase ${context}: ${error.message}`);
  }
}

export async function checkSupabaseHealth(): Promise<DatabaseHealthStatus> {
  if (!isSupabaseDbConfigured()) {
    return { configured: false, connected: false };
  }
  try {
    const db = assertDb();
    const { count, error, status, statusText } = await db
      .from("employees")
      .select("id", { count: "exact" })
      .limit(1);
    if (error) {
      const detail = [error.code, error.message, error.hint, error.details]
        .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
        .join(" — ");
      return {
        configured: true,
        connected: false,
        error: detail || `HTTP ${status} ${statusText}`.trim() || "Unknown Supabase query error.",
      };
    }
    return { configured: true, connected: true, employeeCount: count ?? 0 };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      error: err instanceof Error ? err.message : "Database check failed.",
    };
  }
}

export async function findEmployeeByIdentifierDb(identifier: string): Promise<{
  employee: Employee | null;
  dbHasEmployees: boolean;
}> {
  const db = assertDb();
  const normalized = identifier.trim().toLowerCase();
  if (!normalized) return { employee: null, dbHasEmployees: false };

  const { data, error } = await db.from("employees").select("*");
  throwIfError(error, "employee login lookup");

  const rows = (data ?? []) as DbEmployeeRow[];
  const matched = rows.find(
    (r) =>
      r.email.trim().toLowerCase() === normalized ||
      r.employee_code.trim().toLowerCase() === normalized
  );
  return {
    employee: matched ? mapDbEmployee(matched) : null,
    dbHasEmployees: rows.length > 0,
  };
}

export async function findActiveEmployeeForLoginDb(
  identifier: string
): Promise<Employee | null> {
  const { employee } = await findEmployeeByIdentifierDb(identifier);
  return employee && employee.status === "Active" ? employee : null;
}

export async function loadFullStateFromDb(): Promise<HrmsState> {
  const db = assertDb();
  const [
    deptRes,
    empRes,
    polRes,
    holRes,
    attRes,
    evtRes,
    balRes,
    lvRes,
    payCfgRes,
    payRes,
    chkRes,
    audRes,
    evalRes,
    notifRes,
  ] = await Promise.all([
    db.from("departments").select("*").order("id"),
    db.from("employees").select("*").order("employee_code"),
    db.from("working_day_policies").select("*").limit(1),
    db.from("public_holidays").select("*").order("holiday_date"),
    db.from("attendance").select("*").order("attendance_date", { ascending: false }),
    db.from("attendance_events").select("*").order("event_timestamp", { ascending: false }),
    db.from("leave_balances").select("*"),
    db.from("leave_requests").select("*").order("created_at", { ascending: false }),
    db.from("payroll_configs").select("*").eq("id", "demo-rates").limit(1),
    db.from("payroll").select("*").order("salary_month", { ascending: false }),
    db.from("onboarding_checklists").select("*").order("id"),
    db.from("audit_logs").select("*").order("event_timestamp", { ascending: false }).limit(150),
    db.from("candidate_evaluations").select("*").order("id"),
    db.from("app_notifications").select("*").order("created_at", { ascending: false }),
  ]);

  throwIfError(deptRes.error, "departments query");
  throwIfError(empRes.error, "employees query");
  throwIfError(polRes.error, "working_day_policies query");
  throwIfError(holRes.error, "public_holidays query");
  throwIfError(attRes.error, "attendance query");
  throwIfError(evtRes.error, "attendance_events query");
  throwIfError(balRes.error, "leave_balances query");
  throwIfError(lvRes.error, "leave_requests query");
  throwIfError(payCfgRes.error, "payroll_configs query");
  throwIfError(payRes.error, "payroll query");
  throwIfError(chkRes.error, "onboarding_checklists query");
  throwIfError(audRes.error, "audit_logs query");
  throwIfError(evalRes.error, "candidate_evaluations query");
  throwIfError(notifRes.error, "app_notifications query");

  const onboardingDocs: OnboardingDocument[] = [];
  const inductionTasks: InductionTask[] = [];
  for (const row of (chkRes.data ?? []) as DbOnboardingChecklistRow[]) {
    const mapped = mapDbChecklistRow(row);
    if (mapped.doc) onboardingDocs.push(mapped.doc);
    if (mapped.task) inductionTasks.push(mapped.task);
  }

  const deptRows = (deptRes.data ?? []) as DbDepartmentRow[];
  const polRows = (polRes.data ?? []) as DbWorkingPolicyRow[];
  const cfgRows = (payCfgRes.data ?? []) as DbPayrollConfigRow[];

  return {
    departments:
      deptRows.length > 0 ? deptRows.map(mapDbDepartment) : SEED_DEPARTMENTS,
    employees: ((empRes.data ?? []) as DbEmployeeRow[]).map(mapDbEmployee),
    workingDayPolicy:
      polRows.length > 0 ? mapDbWorkingPolicy(polRows[0]) : SEED_WORKING_POLICY,
    publicHolidays:
      (holRes.data ?? []).length > 0
        ? ((holRes.data ?? []) as DbPublicHolidayRow[]).map(mapDbPublicHoliday)
        : SEED_HOLIDAYS,
    attendanceRecords: ((attRes.data ?? []) as DbAttendanceRow[]).map(mapDbAttendance),
    attendanceEvents: ((evtRes.data ?? []) as DbAttendanceEventRow[]).map(
      mapDbAttendanceEvent
    ),
    leaveEntitlements: ((balRes.data ?? []) as DbLeaveBalanceRow[]).map(mapDbLeaveBalance),
    leaveRequests: ((lvRes.data ?? []) as DbLeaveRequestRow[]).map(mapDbLeaveRequest),
    payrollConfig:
      cfgRows.length > 0 ? mapDbPayrollConfig(cfgRows[0]) : SEED_PAYROLL_CONFIG,
    payrollEntries: ((payRes.data ?? []) as DbPayrollRow[]).map(mapDbPayroll),
    onboardingDocs,
    inductionTasks,
    auditLogs: ((audRes.data ?? []) as DbAuditLogRow[]).map(mapDbAuditLog),
    evaluations: ((evalRes.data ?? []) as DbEvaluationRow[]).map(mapDbEvaluation),
    notifications: ((notifRes.data ?? []) as DbNotificationRow[]).map(mapDbNotification),
  };
}

/**
 * Filters full DB workspace strictly by server session role before sending JSON to browser.
 */
export function scopeWorkspaceForSession(full: HrmsState, session: SessionUser): HrmsState {
  return scopeHrmsStateForSession(full, session);
}

export async function insertAuditLogDb(entry: AuditLogEntry): Promise<void> {
  const db = assertDb();
  const { error } = await db.from("audit_logs").insert(mapAuditLogToDb(entry));
  throwIfError(error, "audit_logs insert");
}

async function ensureBaselineDepartmentsDb(db: SupabaseClient): Promise<void> {
  const { count } = await db
    .from("departments")
    .select("id", { count: "exact" })
    .limit(1);
  if ((count ?? 0) === 0) {
    await db
      .from("departments")
      .upsert(SEED_DEPARTMENTS.map(mapDepartmentToDb), {
        onConflict: "id",
        ignoreDuplicates: true,
      });
  }
}

export async function createEmployeeInDb(params: {
  employee: Employee;
  onboardingDocs: OnboardingDocument[];
  inductionTasks: InductionTask[];
  leaveEntitlement: LeaveEntitlement;
  auditEntry: AuditLogEntry;
}): Promise<void> {
  const db = assertDb();
  await ensureBaselineDepartmentsDb(db);
  const { error: empErr } = await db
    .from("employees")
    .insert(mapEmployeeToDb(params.employee));
  if (empErr) {
    if (empErr.message.toLowerCase().includes("duplicate") || empErr.code === "23505") {
      throw new Error(
        `Duplicate Employee ID or email already exists in database (${params.employee.employeeCode}).`
      );
    }
    throw new Error(`Supabase employee insert: ${empErr.message}`);
  }

  const onboardingRow = computeOnboardingSummaryRow(
    params.employee.id,
    params.onboardingDocs,
    params.inductionTasks,
    params.employee.modifiedBy
  );
  const { error: onbErr } = await db.from("onboarding").insert(onboardingRow);
  throwIfError(onbErr, "onboarding insert");

  const checklistRows = [
    ...params.onboardingDocs.map(mapOnboardingDocToDb),
    ...params.inductionTasks.map(mapInductionTaskToDb),
  ];
  const { error: chkErr } = await db.from("onboarding_checklists").insert(checklistRows);
  throwIfError(chkErr, "onboarding_checklists insert");

  const { error: balErr } = await db
    .from("leave_balances")
    .insert(mapLeaveEntitlementToDb(params.leaveEntitlement, []));
  throwIfError(balErr, "leave_balances insert");

  await insertAuditLogDb(params.auditEntry);
}

export async function updateEmployeeInDb(
  employee: Employee,
  auditEntry: AuditLogEntry
): Promise<void> {
  const db = assertDb();
  const row = mapEmployeeToDb(employee);
  const { error } = await db
    .from("employees")
    .update({
      employee_code: row.employee_code,
      name: row.name,
      gender: row.gender,
      designation: row.designation,
      department_id: row.department_id,
      joining_date: row.joining_date,
      exit_date: row.exit_date,
      email: row.email,
      phone: row.phone,
      employment_type: row.employment_type,
      status: row.status,
      demo_portal_passcode: row.demo_portal_passcode,
      basic_salary: row.basic_salary,
      hra: row.hra,
      other_allowances: row.other_allowances,
      modified_by: row.modified_by,
    })
    .eq("id", employee.id);

  if (error) {
    if (error.message.toLowerCase().includes("duplicate") || error.code === "23505") {
      throw new Error(
        `Employee ID or email conflicts with another record (${employee.employeeCode}).`
      );
    }
    throw new Error(`Supabase employee update: ${error.message}`);
  }
  await insertAuditLogDb(auditEntry);
}

export async function deleteEmployeesInDb(
  ids: string[],
  auditEntry: AuditLogEntry
): Promise<void> {
  const db = assertDb();
  await db
    .from("departments")
    .update({ head_employee_id: null })
    .in("head_employee_id", ids);

  const { error } = await db.from("employees").delete().in("id", ids);
  throwIfError(error, "employees delete");
  await insertAuditLogDb(auditEntry);
}

export async function importEmployeesInDb(params: {
  employees: Employee[];
  onboardingDocs: OnboardingDocument[];
  inductionTasks: InductionTask[];
  leaveEntitlements: LeaveEntitlement[];
  auditEntry: AuditLogEntry;
}): Promise<void> {
  const db = assertDb();
  if (params.employees.length > 0) {
    await ensureBaselineDepartmentsDb(db);
    const { error: empErr } = await db
      .from("employees")
      .insert(params.employees.map(mapEmployeeToDb));
    throwIfError(empErr, "employees bulk insert");

    const onboardingRows = params.employees.map((emp) =>
      computeOnboardingSummaryRow(
        emp.id,
        params.onboardingDocs,
        params.inductionTasks,
        emp.modifiedBy
      )
    );
    const { error: onbErr } = await db.from("onboarding").insert(onboardingRows);
    throwIfError(onbErr, "onboarding bulk insert");

    const checklistRows = [
      ...params.onboardingDocs.map(mapOnboardingDocToDb),
      ...params.inductionTasks.map(mapInductionTaskToDb),
    ];
    if (checklistRows.length > 0) {
      const { error: chkErr } = await db.from("onboarding_checklists").insert(checklistRows);
      throwIfError(chkErr, "onboarding_checklists bulk insert");
    }

    if (params.leaveEntitlements.length > 0) {
      const { error: balErr } = await db
        .from("leave_balances")
        .insert(params.leaveEntitlements.map((e) => mapLeaveEntitlementToDb(e, [])));
      throwIfError(balErr, "leave_balances bulk insert");
    }
  }
  await insertAuditLogDb(params.auditEntry);
}

export async function getDbIdempotentResponse(
  scopeKey: string,
  idempotencyKey: string | null | undefined
): Promise<{ status: number; body: unknown } | null> {
  if (!idempotencyKey) return null;
  const db = assertDb();
  const { data } = await db
    .from("api_idempotency_keys")
    .select("status_code, response_body")
    .eq("scope_key", scopeKey)
    .eq("idempotency_key", idempotencyKey)
    .limit(1);
  if (!data || data.length === 0) return null;
  return {
    status: Number(data[0].status_code),
    body: data[0].response_body,
  };
}

export async function saveDbIdempotentResponse(
  scopeKey: string,
  idempotencyKey: string | null | undefined,
  status: number,
  body: unknown
): Promise<void> {
  if (!idempotencyKey) return;
  const db = assertDb();
  await db.from("api_idempotency_keys").upsert(
    {
      scope_key: scopeKey,
      idempotency_key: idempotencyKey.slice(0, 120),
      status_code: status,
      response_body: body,
    },
    { onConflict: "scope_key,idempotency_key" }
  );
}

export async function saveAttendanceEventDb(params: {
  event: AttendanceEvent;
  record: AttendanceRecord;
  auditEntry: AuditLogEntry;
}): Promise<void> {
  const db = assertDb();
  const { error: evtErr } = await db
    .from("attendance_events")
    .insert(mapAttendanceEventToDb(params.event));
  throwIfError(evtErr, "attendance_events insert");

  const { error: attErr } = await db
    .from("attendance")
    .upsert(mapAttendanceToDb(params.record), { onConflict: "employee_id,attendance_date" });
  throwIfError(attErr, "attendance upsert");

  await insertAuditLogDb(params.auditEntry);
}

export async function saveManualAttendanceDb(
  records: AttendanceRecord[],
  auditEntry: AuditLogEntry
): Promise<void> {
  const db = assertDb();
  const { error } = await db
    .from("attendance")
    .upsert(records.map(mapAttendanceToDb), { onConflict: "employee_id,attendance_date" });
  throwIfError(error, "attendance bulk upsert");
  await insertAuditLogDb(auditEntry);
}

export async function createLeaveRequestDb(
  leaveRequest: LeaveRequest,
  auditEntry: AuditLogEntry
): Promise<void> {
  const db = assertDb();
  const { error } = await db
    .from("leave_requests")
    .insert(mapLeaveRequestToDb(leaveRequest));
  throwIfError(error, "leave_requests insert");
  await insertAuditLogDb(auditEntry);
}

export async function updateLeaveAndSyncDb(params: {
  leaveRequest: LeaveRequest;
  syncAction: "apply" | "revert" | "none";
  affectedDates: string[];
  updatedRecords: AttendanceRecord[];
  allEmployeeRequests: LeaveRequest[];
  auditEntry: AuditLogEntry;
}): Promise<void> {
  const db = assertDb();
  const { error: lvErr } = await db
    .from("leave_requests")
    .update({
      status: params.leaveRequest.status,
      reviewer_comment: params.leaveRequest.reviewerComment ?? null,
      reviewed_by: params.leaveRequest.reviewedBy ?? null,
      modified_by: params.leaveRequest.modifiedBy,
    })
    .eq("id", params.leaveRequest.id);
  throwIfError(lvErr, "leave_requests update");

  if (params.syncAction === "apply") {
    const toUpsert = params.updatedRecords.filter(
      (r) =>
        r.employeeId === params.leaveRequest.employeeId &&
        params.affectedDates.includes(r.date)
    );
    if (toUpsert.length > 0) {
      const { error } = await db
        .from("attendance")
        .upsert(toUpsert.map(mapAttendanceToDb), { onConflict: "employee_id,attendance_date" });
      throwIfError(error, "attendance leave apply");
    }
  } else if (params.syncAction === "revert") {
    for (const dt of params.affectedDates) {
      const remaining = params.updatedRecords.find(
        (r) => r.employeeId === params.leaveRequest.employeeId && r.date === dt
      );
      if (remaining) {
        const { error } = await db
          .from("attendance")
          .upsert(mapAttendanceToDb(remaining), { onConflict: "employee_id,attendance_date" });
        throwIfError(error, "attendance leave revert upsert");
      } else {
        const { error } = await db
          .from("attendance")
          .delete()
          .eq("employee_id", params.leaveRequest.employeeId)
          .eq("attendance_date", dt);
        throwIfError(error, "attendance synthetic leave delete");
      }
    }
  }

  // Sync leave_balances used counts accurately
  const used = computeUsedLeaveTotals(
    params.leaveRequest.employeeId,
    params.allEmployeeRequests.map((r) =>
      r.id === params.leaveRequest.id ? params.leaveRequest : r
    )
  );
  const { error: balErr } = await db
    .from("leave_balances")
    .update({
      casual_used: used.casualUsed,
      sick_used: used.sickUsed,
      earned_used: used.earnedUsed,
    })
    .eq("employee_id", params.leaveRequest.employeeId);
  throwIfError(balErr, "leave_balances update");

  await insertAuditLogDb(params.auditEntry);
}

export async function savePayrollEntriesDb(
  entries: PayrollEntry[],
  auditEntry: AuditLogEntry
): Promise<void> {
  const db = assertDb();
  if (entries.length > 0) {
    const { error } = await db
      .from("payroll")
      .upsert(entries.map(mapPayrollToDb), { onConflict: "employee_id,salary_month" });
    throwIfError(error, "payroll upsert");
  }
  await insertAuditLogDb(auditEntry);
}

export async function updateOnboardingChecklistInDb(params: {
  employeeId: string;
  actorName: string;
  kind: "document" | "induction";
  itemId: string;
  docStatus?: OnboardingDocument["status"];
  fileName?: string;
  completed?: boolean;
  updatedAt: string;
  auditEntry: AuditLogEntry;
}): Promise<void> {
  const db = assertDb();

  if (params.kind === "document") {
    const docPatch: Record<string, unknown> = {
      doc_status: params.docStatus,
      completed: params.docStatus === "Verified",
      modified_by: params.actorName,
    };
    if (params.docStatus === "Pending") {
      docPatch.file_name = null;
    } else if (params.fileName !== undefined) {
      docPatch.file_name = params.fileName;
    }

    const { error } = await db
      .from("onboarding_checklists")
      .update(docPatch)
      .eq("id", params.itemId)
      .eq("employee_id", params.employeeId);
    throwIfError(error, "onboarding document update");
  } else {
    const { error } = await db
      .from("onboarding_checklists")
      .update({
        completed: Boolean(params.completed),
        completed_at: params.completed ? params.updatedAt : null,
        modified_by: params.actorName,
      })
      .eq("id", params.itemId)
      .eq("employee_id", params.employeeId);
    throwIfError(error, "induction task update");
  }

  // Refresh master onboarding completion_status + percentages
  const { data: chkRows, error: fetchErr } = await db
    .from("onboarding_checklists")
    .select("*")
    .eq("employee_id", params.employeeId);
  throwIfError(fetchErr, "onboarding_checklists reload");

  const docs: OnboardingDocument[] = [];
  const tasks: InductionTask[] = [];
  for (const row of (chkRows ?? []) as DbOnboardingChecklistRow[]) {
    const mapped = mapDbChecklistRow(row);
    if (mapped.doc) docs.push(mapped.doc);
    if (mapped.task) tasks.push(mapped.task);
  }
  const summary = computeOnboardingSummaryRow(
    params.employeeId,
    docs,
    tasks,
    params.actorName
  );
  const { error: sumErr } = await db
    .from("onboarding")
    .upsert(summary, { onConflict: "employee_id" });
  throwIfError(sumErr, "onboarding summary upsert");

  await insertAuditLogDb(params.auditEntry);
}

export async function saveSettingsDb(params: {
  policy?: WorkingDayPolicy;
  holidays?: PublicHoliday[];
  payrollConfig?: PayrollConfig;
  auditEntry: AuditLogEntry;
}): Promise<void> {
  const db = assertDb();
  if (params.policy) {
    const { error } = await db
      .from("working_day_policies")
      .upsert(mapWorkingPolicyToDb(params.policy), { onConflict: "id" });
    throwIfError(error, "working_day_policies upsert");
  }
  if (params.holidays) {
    const { error: delErr } = await db.from("public_holidays").delete().neq("id", "");
    throwIfError(delErr, "public_holidays replace clear");
    if (params.holidays.length > 0) {
      const { error: insErr } = await db
        .from("public_holidays")
        .upsert(params.holidays.map(mapPublicHolidayToDb), { onConflict: "holiday_date" });
      throwIfError(insErr, "public_holidays upsert");
    }
  }
  if (params.payrollConfig) {
    const { error } = await db
      .from("payroll_configs")
      .upsert(mapPayrollConfigToDb(params.payrollConfig), { onConflict: "id" });
    throwIfError(error, "payroll_configs upsert");
  }
  await insertAuditLogDb(params.auditEntry);
}

export async function saveEvaluationDb(params: {
  id: string;
  response?: string;
  reviewerScore?: number;
  reviewerNotes?: string;
  modifiedBy: string;
  auditEntry: AuditLogEntry;
}): Promise<void> {
  const db = assertDb();
  const patch: Partial<DbEvaluationRow> = {
    modified_by: params.modifiedBy,
    updated_at: new Date().toISOString(),
  };
  if (params.response !== undefined) patch.response = params.response;
  if (params.reviewerScore !== undefined) patch.reviewer_score = params.reviewerScore;
  if (params.reviewerNotes !== undefined) patch.reviewer_notes = params.reviewerNotes;

  const { error } = await db
    .from("candidate_evaluations")
    .update(patch)
    .eq("id", params.id);
  throwIfError(error, "candidate_evaluations update");
  await insertAuditLogDb(params.auditEntry);
}

export async function markNotificationsReadDb(): Promise<void> {
  const db = assertDb();
  const { error } = await db
    .from("app_notifications")
    .update({ is_read: true })
    .eq("is_read", false);
  throwIfError(error, "app_notifications mark read");
}

/**
 * Safely migrates browser-stored HrmsState into Supabase PostgreSQL without
 * duplicating existing rows (checks IDs & natural keys cleanly).
 */
export async function migrateDemoWorkspaceToDb(
  workspace: HrmsState,
  actor: SessionUser
): Promise<MigrationReport> {
  const db = assertDb();
  const summary: Record<string, MigrationEntityCount> = {
    departments: { imported: 0, skipped: 0 },
    employees: { imported: 0, skipped: 0 },
    attendance: { imported: 0, skipped: 0 },
    attendance_events: { imported: 0, skipped: 0 },
    leave_balances: { imported: 0, skipped: 0 },
    leave_requests: { imported: 0, skipped: 0 },
    payroll: { imported: 0, skipped: 0 },
    onboarding: { imported: 0, skipped: 0 },
    onboarding_checklists: { imported: 0, skipped: 0 },
  };
  const errors: string[] = [];

  // 1. Departments
  const existingDeptsRes = await db.from("departments").select("id, code");
  throwIfError(existingDeptsRes.error, "migrate fetch departments");
  const existingDeptIds = new Set((existingDeptsRes.data ?? []).map((r) => r.id));
  const existingDeptCodes = new Set(
    (existingDeptsRes.data ?? []).map((r) => String(r.code).toUpperCase())
  );
  const newDepts = (workspace.departments ?? []).filter((d) => {
    const dup =
      existingDeptIds.has(d.id) || existingDeptCodes.has(d.code.toUpperCase());
    if (dup) summary.departments.skipped += 1;
    return !dup;
  });
  if (newDepts.length > 0) {
    const { error } = await db.from("departments").insert(newDepts.map(mapDepartmentToDb));
    if (error) errors.push(`departments: ${error.message}`);
    else summary.departments.imported = newDepts.length;
  }

  // 2. Policy, Holidays & Payroll Config (idempotent defaults)
  if (workspace.workingDayPolicy) {
    await db
      .from("working_day_policies")
      .upsert(mapWorkingPolicyToDb(workspace.workingDayPolicy), { onConflict: "id" });
  }
  if (Array.isArray(workspace.publicHolidays) && workspace.publicHolidays.length > 0) {
    await db
      .from("public_holidays")
      .upsert(workspace.publicHolidays.map(mapPublicHolidayToDb), {
        onConflict: "holiday_date",
        ignoreDuplicates: true,
      });
  }
  if (workspace.payrollConfig) {
    await db
      .from("payroll_configs")
      .upsert(mapPayrollConfigToDb(workspace.payrollConfig), {
        onConflict: "id",
        ignoreDuplicates: true,
      });
  }

  // 3. Employees (prevent duplicates by id, employee_code, or email)
  const existingEmpsRes = await db
    .from("employees")
    .select("id, employee_code, email");
  throwIfError(existingEmpsRes.error, "migrate fetch employees");
  const existingEmpIds = new Set((existingEmpsRes.data ?? []).map((e) => e.id));
  const existingCodes = new Set(
    (existingEmpsRes.data ?? []).map((e) => String(e.employee_code).toLowerCase())
  );
  const existingEmails = new Set(
    (existingEmpsRes.data ?? []).map((e) => String(e.email).toLowerCase())
  );
  const validDeptSet = new Set([
    ...existingDeptIds,
    ...newDepts.map((d) => d.id),
  ]);

  const newEmployees = (workspace.employees ?? []).filter((emp) => {
    const dup =
      existingEmpIds.has(emp.id) ||
      existingCodes.has(emp.employeeCode.toLowerCase()) ||
      existingEmails.has(emp.email.toLowerCase());
    if (dup) {
      summary.employees.skipped += 1;
      return false;
    }
    if (!validDeptSet.has(emp.departmentId)) {
      errors.push(`Skipped employee ${emp.employeeCode}: missing department ${emp.departmentId}`);
      return false;
    }
    return true;
  });

  if (newEmployees.length > 0) {
    const { error } = await db.from("employees").insert(newEmployees.map(mapEmployeeToDb));
    if (error) errors.push(`employees: ${error.message}`);
    else summary.employees.imported = newEmployees.length;
  }

  // Refresh valid DB employee IDs before child tables
  const allDbEmpsRes = await db.from("employees").select("id");
  throwIfError(allDbEmpsRes.error, "migrate reload employee ids");
  const validEmpIds = new Set((allDbEmpsRes.data ?? []).map((e) => e.id));

  // 4. Attendance
  const existingAttRes = await db
    .from("attendance")
    .select("employee_id, attendance_date");
  throwIfError(existingAttRes.error, "migrate fetch attendance");
  const existingAttKeys = new Set(
    (existingAttRes.data ?? []).map((r) => `${r.employee_id}:${r.attendance_date}`)
  );
  const newAttendance = (workspace.attendanceRecords ?? []).filter((r) => {
    if (!validEmpIds.has(r.employeeId)) return false;
    const key = `${r.employeeId}:${r.date}`;
    if (existingAttKeys.has(key)) {
      summary.attendance.skipped += 1;
      return false;
    }
    existingAttKeys.add(key);
    return true;
  });
  if (newAttendance.length > 0) {
    const { error } = await db.from("attendance").insert(newAttendance.map(mapAttendanceToDb));
    if (error) errors.push(`attendance: ${error.message}`);
    else summary.attendance.imported = newAttendance.length;
  }

  // 5. Attendance Events
  const existingEvtRes = await db
    .from("attendance_events")
    .select("id, idempotency_key");
  throwIfError(existingEvtRes.error, "migrate fetch attendance_events");
  const existingEvtIds = new Set((existingEvtRes.data ?? []).map((r) => r.id));
  const existingIdemKeys = new Set(
    (existingEvtRes.data ?? []).map((r) => r.idempotency_key)
  );
  const newEvents = (workspace.attendanceEvents ?? []).filter((ev) => {
    if (!validEmpIds.has(ev.employeeId)) return false;
    if (existingEvtIds.has(ev.id) || existingIdemKeys.has(ev.idempotencyKey)) {
      summary.attendance_events.skipped += 1;
      return false;
    }
    existingIdemKeys.add(ev.idempotencyKey);
    return true;
  });
  if (newEvents.length > 0) {
    const { error } = await db
      .from("attendance_events")
      .insert(newEvents.map(mapAttendanceEventToDb));
    if (error) errors.push(`attendance_events: ${error.message}`);
    else summary.attendance_events.imported = newEvents.length;
  }

  // 6. Leave Requests & Leave Balances
  const existingLvRes = await db.from("leave_requests").select("id");
  throwIfError(existingLvRes.error, "migrate fetch leave_requests");
  const existingLvIds = new Set((existingLvRes.data ?? []).map((r) => r.id));
  const newLeaves = (workspace.leaveRequests ?? []).filter((r) => {
    if (!validEmpIds.has(r.employeeId)) return false;
    if (existingLvIds.has(r.id)) {
      summary.leave_requests.skipped += 1;
      return false;
    }
    return true;
  });
  if (newLeaves.length > 0) {
    const { error } = await db.from("leave_requests").insert(newLeaves.map(mapLeaveRequestToDb));
    if (error) errors.push(`leave_requests: ${error.message}`);
    else summary.leave_requests.imported = newLeaves.length;
  }

  const existingBalRes = await db.from("leave_balances").select("employee_id");
  throwIfError(existingBalRes.error, "migrate fetch leave_balances");
  const existingBalIds = new Set((existingBalRes.data ?? []).map((r) => r.employee_id));
  const newBalances = (workspace.leaveEntitlements ?? []).filter((b) => {
    if (!validEmpIds.has(b.employeeId)) return false;
    if (existingBalIds.has(b.employeeId)) {
      summary.leave_balances.skipped += 1;
      return false;
    }
    return true;
  });
  if (newBalances.length > 0) {
    const { error } = await db
      .from("leave_balances")
      .insert(
        newBalances.map((b) => mapLeaveEntitlementToDb(b, workspace.leaveRequests ?? []))
      );
    if (error) errors.push(`leave_balances: ${error.message}`);
    else summary.leave_balances.imported = newBalances.length;
  }

  // 7. Payroll (dedupe by employee_id + salary_month)
  const existingPayRes = await db
    .from("payroll")
    .select("employee_id, salary_month");
  throwIfError(existingPayRes.error, "migrate fetch payroll");
  const existingPayKeys = new Set(
    (existingPayRes.data ?? []).map((r) => `${r.employee_id}:${r.salary_month}`)
  );
  const newPayroll = (workspace.payrollEntries ?? []).filter((p) => {
    if (!validEmpIds.has(p.employeeId)) return false;
    const key = `${p.employeeId}:${p.month}`;
    if (existingPayKeys.has(key)) {
      summary.payroll.skipped += 1;
      return false;
    }
    existingPayKeys.add(key);
    return true;
  });
  if (newPayroll.length > 0) {
    const { error } = await db.from("payroll").insert(newPayroll.map(mapPayrollToDb));
    if (error) errors.push(`payroll: ${error.message}`);
    else summary.payroll.imported = newPayroll.length;
  }

  // 8. Onboarding Master & Checklists
  const docs = (workspace.onboardingDocs ?? []).filter((d) => validEmpIds.has(d.employeeId));
  const tasks = (workspace.inductionTasks ?? []).filter((t) => validEmpIds.has(t.employeeId));
  const onboardingEmpIds = Array.from(
    new Set([...docs.map((d) => d.employeeId), ...tasks.map((t) => t.employeeId)])
  );

  const existingOnbRes = await db.from("onboarding").select("employee_id");
  throwIfError(existingOnbRes.error, "migrate fetch onboarding");
  const existingOnbEmpIds = new Set((existingOnbRes.data ?? []).map((r) => r.employee_id));
  const newOnbMasters = onboardingEmpIds
    .filter((empId) => {
      if (existingOnbEmpIds.has(empId)) {
        summary.onboarding.skipped += 1;
        return false;
      }
      return true;
    })
    .map((empId) => computeOnboardingSummaryRow(empId, docs, tasks, actor.name));

  if (newOnbMasters.length > 0) {
    const { error } = await db.from("onboarding").insert(newOnbMasters);
    if (error) errors.push(`onboarding: ${error.message}`);
    else summary.onboarding.imported = newOnbMasters.length;
  }

  const existingChkRes = await db.from("onboarding_checklists").select("id");
  throwIfError(existingChkRes.error, "migrate fetch onboarding_checklists");
  const existingChkIds = new Set((existingChkRes.data ?? []).map((r) => r.id));
  const allChecklistRows = [
    ...docs.map(mapOnboardingDocToDb),
    ...tasks.map(mapInductionTaskToDb),
  ].filter((row) => {
    if (existingChkIds.has(row.id)) {
      summary.onboarding_checklists.skipped += 1;
      return false;
    }
    return true;
  });
  if (allChecklistRows.length > 0) {
    const { error } = await db.from("onboarding_checklists").insert(allChecklistRows);
    if (error) errors.push(`onboarding_checklists: ${error.message}`);
    else summary.onboarding_checklists.imported = allChecklistRows.length;
  }

  // 9. Evaluations, Notifications & Audit Logs (idempotent ignoreDuplicates)
  if (Array.isArray(workspace.evaluations) && workspace.evaluations.length > 0) {
    await db
      .from("candidate_evaluations")
      .upsert(workspace.evaluations.map(mapEvaluationToDb), {
        onConflict: "id",
        ignoreDuplicates: true,
      });
  }
  if (Array.isArray(workspace.notifications) && workspace.notifications.length > 0) {
    await db
      .from("app_notifications")
      .upsert(workspace.notifications.map(mapNotificationToDb), {
        onConflict: "id",
        ignoreDuplicates: true,
      });
  }
  if (Array.isArray(workspace.auditLogs) && workspace.auditLogs.length > 0) {
    await db
      .from("audit_logs")
      .upsert(workspace.auditLogs.slice(0, 150).map(mapAuditLogToDb), {
        onConflict: "id",
        ignoreDuplicates: true,
      });
  }

  const auditEntry: AuditLogEntry = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    actorId: actor.employeeId,
    actorName: actor.name,
    actorRole: actor.role,
    action: "SUPABASE_DEMO_MIGRATION",
    entityType: "Database",
    entityId: "supabase-postgres",
    summary: `Migrated demo records to Supabase (${summary.employees.imported} employees, ${summary.attendance.imported} attendance, ${summary.leave_requests.imported} leaves, ${summary.payroll.imported} payroll).`,
  };
  await insertAuditLogDb(auditEntry);

  return {
    ok: errors.length === 0,
    summary,
    errors,
    auditEntry,
  };
}
