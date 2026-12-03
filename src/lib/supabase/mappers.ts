import type {
  AppNotification,
  AttendanceEvent,
  AttendanceRecord,
  AuditLogEntry,
  CandidateEvaluationItem,
  Department,
  Employee,
  InductionTask,
  LeaveEntitlement,
  LeaveRequest,
  OnboardingDocType,
  OnboardingDocument,
  PayrollConfig,
  PayrollEntry,
  PublicHoliday,
  WorkingDayPolicy,
} from "@/types/hrms";

export interface DbDepartmentRow {
  id: string;
  code: string;
  name: string;
  head_employee_id: string | null;
}

export interface DbEmployeeRow {
  id: string;
  employee_code: string;
  name: string;
  gender: Employee["gender"];
  designation: string;
  department_id: string;
  joining_date: string;
  exit_date: string | null;
  email: string;
  phone: string;
  employment_type: Employee["employmentType"];
  status: Employee["status"];
  aadhaar_masked: string;
  pan_masked: string;
  bank_account_masked: string;
  demo_portal_passcode: string | null;
  basic_salary: number;
  hra: number;
  other_allowances: number;
  is_demo_record: boolean;
  created_at: string;
  updated_at: string;
  modified_by: string;
}

export interface DbAttendanceRow {
  id: string;
  employee_id: string;
  attendance_date: string;
  status: AttendanceRecord["status"];
  check_in: string | null;
  check_out: string | null;
  worked_hours: number | null;
  minutes_late: number;
  is_late: boolean;
  approved_override: boolean;
  note: string | null;
  created_at: string;
  updated_at: string;
  modified_by: string;
}

export interface DbAttendanceEventRow {
  id: string;
  employee_id: string;
  event_date: string;
  event_type: AttendanceEvent["type"];
  event_timestamp: string;
  time_local: string;
  source: AttendanceEvent["source"];
  idempotency_key: string;
  recorded_by: string;
}

export interface DbLeaveBalanceRow {
  employee_id: string;
  casual_quota: number;
  sick_quota: number;
  earned_quota: number;
  casual_used: number;
  sick_used: number;
  earned_used: number;
}

export interface DbLeaveRequestRow {
  id: string;
  employee_id: string;
  leave_type: LeaveRequest["leaveType"];
  start_date: string;
  end_date: string;
  is_half_day: boolean;
  duration_days: number;
  counted_dates: string[];
  excluded_dates: string[];
  reason: string;
  status: LeaveRequest["status"];
  reviewer_comment: string | null;
  reviewed_by: string | null;
  created_at: string;
  updated_at: string;
  modified_by: string;
}

export interface DbPayrollRow {
  id: string;
  employee_id: string;
  salary_month: string;
  basic_salary: number;
  hra: number;
  other_allowances: number;
  gross_salary: number;
  pf_employee: number;
  pf_employer: number;
  esi_employee: number;
  esi_employer: number;
  professional_tax: number;
  tds_demo: number;
  lop_days: number;
  lop_deduction: number;
  total_deductions: number;
  net_salary: number;
  status: PayrollEntry["status"];
  finalized_by: string | null;
  finalized_at: string | null;
  created_at: string;
  updated_at: string;
  modified_by: string;
}

export interface DbOnboardingRow {
  id: string;
  employee_id: string;
  completion_status: "Not Started" | "In Progress" | "Completed";
  docs_progress: number;
  induction_progress: number;
  modified_by: string;
}

export interface DbOnboardingChecklistRow {
  id: string;
  onboarding_id: string;
  employee_id: string;
  item_kind: "document" | "induction";
  doc_type: OnboardingDocType | null;
  doc_status: OnboardingDocument["status"] | null;
  file_name: string | null;
  task_title: string | null;
  task_category: InductionTask["category"] | null;
  completed: boolean;
  completed_at: string | null;
  updated_at: string;
  modified_by: string;
}

export interface DbWorkingPolicyRow {
  id: string;
  name: string;
  weekly_off_days: number[];
  shift_start: string;
  shift_end: string;
  grace_minutes: number;
  half_day_hours_threshold: number;
  count_weekend_override_as_work: boolean;
}

export interface DbPublicHolidayRow {
  id: string;
  holiday_date: string;
  name: string;
}

export interface DbPayrollConfigRow {
  id: string;
  pf_employee_rate: number;
  pf_employer_rate: number;
  esi_employee_rate: number;
  esi_employer_rate: number;
  esi_gross_ceiling: number;
  lop_divisor: number;
  professional_tax_demo: number;
  tds_demo_rate: number;
  tds_monthly_threshold: number;
  is_demo_config: boolean;
}

export interface DbAuditLogRow {
  id: string;
  event_timestamp: string;
  actor_id: string;
  actor_name: string;
  actor_role: AuditLogEntry["actorRole"];
  action: string;
  entity_type: string;
  entity_id: string;
  summary: string;
}

export interface DbEvaluationRow {
  id: string;
  category: string;
  prompt: string;
  response: string;
  reviewer_score: number;
  max_score: number;
  reviewer_notes: string;
  updated_at: string;
  modified_by: string;
}

export interface DbNotificationRow {
  id: string;
  title: string;
  message: string;
  severity: AppNotification["severity"];
  created_at: string;
  is_read: boolean;
}

export function mapDbDepartment(row: DbDepartmentRow): Department {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    headEmployeeId: row.head_employee_id ?? undefined,
  };
}

export function mapDepartmentToDb(d: Department): DbDepartmentRow {
  return {
    id: d.id,
    code: d.code,
    name: d.name,
    head_employee_id: d.headEmployeeId ?? null,
  };
}

export function mapDbEmployee(row: DbEmployeeRow): Employee {
  return {
    id: row.id,
    employeeCode: row.employee_code,
    name: row.name,
    gender: row.gender,
    designation: row.designation,
    departmentId: row.department_id,
    joiningDate: row.joining_date,
    exitDate: row.exit_date ?? undefined,
    email: row.email,
    phone: row.phone,
    employmentType: row.employment_type,
    status: row.status,
    aadhaarMasked: row.aadhaar_masked,
    panMasked: row.pan_masked,
    bankAccountMasked: row.bank_account_masked,
    demoPortalPasscode: row.demo_portal_passcode ?? undefined,
    salaryStructure: {
      basic: Number(row.basic_salary),
      hra: Number(row.hra),
      otherAllowances: Number(row.other_allowances),
    },
    isDemoRecord: true,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    modifiedBy: row.modified_by,
  };
}

export function mapEmployeeToDb(emp: Employee): DbEmployeeRow {
  return {
    id: emp.id,
    employee_code: emp.employeeCode,
    name: emp.name,
    gender: emp.gender,
    designation: emp.designation,
    department_id: emp.departmentId,
    joining_date: emp.joiningDate,
    exit_date: emp.exitDate || null,
    email: emp.email.toLowerCase(),
    phone: emp.phone,
    employment_type: emp.employmentType,
    status: emp.status,
    aadhaar_masked: emp.aadhaarMasked,
    pan_masked: emp.panMasked,
    bank_account_masked: emp.bankAccountMasked,
    demo_portal_passcode: emp.demoPortalPasscode ?? null,
    basic_salary: Math.round(emp.salaryStructure.basic),
    hra: Math.round(emp.salaryStructure.hra),
    other_allowances: Math.round(emp.salaryStructure.otherAllowances),
    is_demo_record: emp.isDemoRecord ?? true,
    created_at: emp.createdAt,
    updated_at: emp.updatedAt,
    modified_by: emp.modifiedBy,
  };
}

export function mapDbAttendance(row: DbAttendanceRow): AttendanceRecord {
  return {
    id: row.id,
    employeeId: row.employee_id,
    date: row.attendance_date,
    status: row.status,
    checkIn: row.check_in ?? undefined,
    checkOut: row.check_out ?? undefined,
    workedHours: row.worked_hours !== null ? Number(row.worked_hours) : undefined,
    minutesLate: Number(row.minutes_late ?? 0),
    isLate: Boolean(row.is_late),
    approvedOverride: Boolean(row.approved_override),
    note: row.note ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    modifiedBy: row.modified_by,
  };
}

export function mapAttendanceToDb(rec: AttendanceRecord): DbAttendanceRow {
  return {
    id: rec.id,
    employee_id: rec.employeeId,
    attendance_date: rec.date,
    status: rec.status,
    check_in: rec.checkIn ?? null,
    check_out: rec.checkOut ?? null,
    worked_hours: rec.workedHours !== undefined ? Number(rec.workedHours) : null,
    minutes_late: rec.minutesLate ?? 0,
    is_late: Boolean(rec.isLate),
    approved_override: Boolean(rec.approvedOverride),
    note: rec.note ?? null,
    created_at: rec.createdAt,
    updated_at: rec.updatedAt,
    modified_by: rec.modifiedBy,
  };
}

export function mapDbAttendanceEvent(row: DbAttendanceEventRow): AttendanceEvent {
  return {
    id: row.id,
    employeeId: row.employee_id,
    date: row.event_date,
    type: row.event_type,
    timestamp: row.event_timestamp,
    timeLocal: row.time_local,
    source: row.source,
    idempotencyKey: row.idempotency_key,
    recordedBy: row.recorded_by,
  };
}

export function mapAttendanceEventToDb(ev: AttendanceEvent): DbAttendanceEventRow {
  return {
    id: ev.id,
    employee_id: ev.employeeId,
    event_date: ev.date,
    event_type: ev.type,
    event_timestamp: ev.timestamp,
    time_local: ev.timeLocal,
    source: ev.source,
    idempotency_key: ev.idempotencyKey,
    recorded_by: ev.recordedBy,
  };
}

export function mapDbLeaveBalance(row: DbLeaveBalanceRow): LeaveEntitlement {
  return {
    employeeId: row.employee_id,
    Casual: Number(row.casual_quota),
    Sick: Number(row.sick_quota),
    Earned: Number(row.earned_quota),
  };
}

export function computeUsedLeaveTotals(
  employeeId: string,
  requests: LeaveRequest[]
): { casualUsed: number; sickUsed: number; earnedUsed: number } {
  let casualUsed = 0;
  let sickUsed = 0;
  let earnedUsed = 0;
  for (const req of requests) {
    if (req.employeeId !== employeeId || req.status !== "Approved") continue;
    if (req.leaveType === "Casual") casualUsed += req.durationDays;
    else if (req.leaveType === "Sick") sickUsed += req.durationDays;
    else if (req.leaveType === "Earned") earnedUsed += req.durationDays;
  }
  return { casualUsed, sickUsed, earnedUsed };
}

export function mapLeaveEntitlementToDb(
  ent: LeaveEntitlement,
  requests: LeaveRequest[] = []
): DbLeaveBalanceRow {
  const used = computeUsedLeaveTotals(ent.employeeId, requests);
  return {
    employee_id: ent.employeeId,
    casual_quota: ent.Casual,
    sick_quota: ent.Sick,
    earned_quota: ent.Earned,
    casual_used: used.casualUsed,
    sick_used: used.sickUsed,
    earned_used: used.earnedUsed,
  };
}

export function mapDbLeaveRequest(row: DbLeaveRequestRow): LeaveRequest {
  return {
    id: row.id,
    employeeId: row.employee_id,
    leaveType: row.leave_type,
    startDate: row.start_date,
    endDate: row.end_date,
    isHalfDay: Boolean(row.is_half_day),
    durationDays: Number(row.duration_days),
    countedDates: Array.isArray(row.counted_dates) ? row.counted_dates : [],
    excludedDates: Array.isArray(row.excluded_dates) ? row.excluded_dates : [],
    reason: row.reason,
    status: row.status,
    reviewerComment: row.reviewer_comment ?? undefined,
    reviewedBy: row.reviewed_by ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    modifiedBy: row.modified_by,
  };
}

export function mapLeaveRequestToDb(req: LeaveRequest): DbLeaveRequestRow {
  return {
    id: req.id,
    employee_id: req.employeeId,
    leave_type: req.leaveType,
    start_date: req.startDate,
    end_date: req.endDate,
    is_half_day: req.isHalfDay,
    duration_days: req.durationDays,
    counted_dates: req.countedDates,
    excluded_dates: req.excludedDates,
    reason: req.reason,
    status: req.status,
    reviewer_comment: req.reviewerComment ?? null,
    reviewed_by: req.reviewedBy ?? null,
    created_at: req.createdAt,
    updated_at: req.updatedAt,
    modified_by: req.modifiedBy,
  };
}

export function mapDbPayroll(row: DbPayrollRow): PayrollEntry {
  return {
    id: row.id,
    employeeId: row.employee_id,
    month: row.salary_month,
    basic: Number(row.basic_salary),
    hra: Number(row.hra),
    otherAllowances: Number(row.other_allowances),
    grossSalary: Number(row.gross_salary),
    pfEmployee: Number(row.pf_employee),
    pfEmployer: Number(row.pf_employer),
    esiEmployee: Number(row.esi_employee),
    esiEmployer: Number(row.esi_employer),
    professionalTax: Number(row.professional_tax),
    tdsDemo: Number(row.tds_demo),
    lopDays: Number(row.lop_days),
    lopDeduction: Number(row.lop_deduction),
    totalDeductions: Number(row.total_deductions),
    netSalary: Number(row.net_salary),
    status: row.status,
    finalizedBy: row.finalized_by ?? undefined,
    finalizedAt: row.finalized_at ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    modifiedBy: row.modified_by,
  };
}

export function mapPayrollToDb(entry: PayrollEntry): DbPayrollRow {
  return {
    id: entry.id,
    employee_id: entry.employeeId,
    salary_month: entry.month,
    basic_salary: entry.basic,
    hra: entry.hra,
    other_allowances: entry.otherAllowances,
    gross_salary: entry.grossSalary,
    pf_employee: entry.pfEmployee,
    pf_employer: entry.pfEmployer,
    esi_employee: entry.esiEmployee,
    esi_employer: entry.esiEmployer,
    professional_tax: entry.professionalTax,
    tds_demo: entry.tdsDemo,
    lop_days: entry.lopDays,
    lop_deduction: entry.lopDeduction,
    total_deductions: entry.totalDeductions,
    net_salary: entry.netSalary,
    status: entry.status,
    finalized_by: entry.finalizedBy ?? null,
    finalized_at: entry.finalizedAt ?? null,
    created_at: entry.createdAt,
    updated_at: entry.updatedAt,
    modified_by: entry.modifiedBy,
  };
}

export function computeOnboardingSummaryRow(
  employeeId: string,
  docs: OnboardingDocument[],
  tasks: InductionTask[],
  modifiedBy: string
): DbOnboardingRow {
  const empDocs = docs.filter((d) => d.employeeId === employeeId);
  const empTasks = tasks.filter((t) => t.employeeId === employeeId);

  const docsDone = empDocs.filter((d) => d.status !== "Pending").length;
  const tasksDone = empTasks.filter((t) => t.completed).length;

  const docsProgress =
    empDocs.length > 0 ? Math.round((docsDone / empDocs.length) * 100) : 0;
  const inductionProgress =
    empTasks.length > 0 ? Math.round((tasksDone / empTasks.length) * 100) : 0;

  let completionStatus: DbOnboardingRow["completion_status"] = "Not Started";
  const allDocsVerifiedOrReceived = empDocs.length > 0 && docsDone === empDocs.length;
  const allTasksComplete = empTasks.length === 0 || tasksDone === empTasks.length;

  if (allDocsVerifiedOrReceived && allTasksComplete) {
    completionStatus = "Completed";
  } else if (docsDone > 0 || tasksDone > 0) {
    completionStatus = "In Progress";
  }

  return {
    id: `onb-master-${employeeId}`,
    employee_id: employeeId,
    completion_status: completionStatus,
    docs_progress: docsProgress,
    induction_progress: inductionProgress,
    modified_by: modifiedBy,
  };
}

export function mapOnboardingDocToDb(doc: OnboardingDocument): DbOnboardingChecklistRow {
  return {
    id: doc.id,
    onboarding_id: `onb-master-${doc.employeeId}`,
    employee_id: doc.employeeId,
    item_kind: "document",
    doc_type: doc.docType,
    doc_status: doc.status,
    file_name: doc.fileName ?? null,
    task_title: null,
    task_category: null,
    completed: doc.status === "Verified",
    completed_at: null,
    updated_at: doc.updatedAt,
    modified_by: doc.modifiedBy,
  };
}

export function mapInductionTaskToDb(task: InductionTask): DbOnboardingChecklistRow {
  return {
    id: task.id,
    onboarding_id: `onb-master-${task.employeeId}`,
    employee_id: task.employeeId,
    item_kind: "induction",
    doc_type: null,
    doc_status: null,
    file_name: null,
    task_title: task.taskTitle,
    task_category: task.category,
    completed: Boolean(task.completed),
    completed_at: task.completedAt ?? null,
    updated_at: task.completedAt ?? new Date().toISOString(),
    modified_by: task.modifiedBy,
  };
}

export function mapDbChecklistRow(row: DbOnboardingChecklistRow): {
  doc?: OnboardingDocument;
  task?: InductionTask;
} {
  if (row.item_kind === "document" && row.doc_type) {
    return {
      doc: {
        id: row.id,
        employeeId: row.employee_id,
        docType: row.doc_type,
        status: row.doc_status ?? "Pending",
        fileName: row.file_name ?? undefined,
        updatedAt: row.updated_at,
        modifiedBy: row.modified_by,
      },
    };
  }
  if (row.item_kind === "induction" && row.task_title) {
    return {
      task: {
        id: row.id,
        employeeId: row.employee_id,
        taskTitle: row.task_title,
        category: row.task_category ?? "Orientation",
        completed: Boolean(row.completed),
        completedAt: row.completed_at ?? undefined,
        modifiedBy: row.modified_by,
      },
    };
  }
  return {};
}

export function mapDbWorkingPolicy(row: DbWorkingPolicyRow): WorkingDayPolicy {
  return {
    id: row.id,
    name: row.name,
    weeklyOffDays: Array.isArray(row.weekly_off_days) ? row.weekly_off_days : [0],
    shiftStart: row.shift_start,
    shiftEnd: row.shift_end,
    graceMinutes: Number(row.grace_minutes),
    halfDayHoursThreshold: Number(row.half_day_hours_threshold),
    countWeekendOverrideAsWork: Boolean(row.count_weekend_override_as_work),
  };
}

export function mapWorkingPolicyToDb(policy: WorkingDayPolicy): DbWorkingPolicyRow {
  return {
    id: policy.id,
    name: policy.name,
    weekly_off_days: policy.weeklyOffDays,
    shift_start: policy.shiftStart,
    shift_end: policy.shiftEnd,
    grace_minutes: policy.graceMinutes,
    half_day_hours_threshold: policy.halfDayHoursThreshold,
    count_weekend_override_as_work: policy.countWeekendOverrideAsWork,
  };
}

export function mapDbPublicHoliday(row: DbPublicHolidayRow): PublicHoliday {
  return {
    id: row.id,
    date: row.holiday_date,
    name: row.name,
  };
}

export function mapPublicHolidayToDb(h: PublicHoliday): DbPublicHolidayRow {
  return {
    id: h.id,
    holiday_date: h.date,
    name: h.name,
  };
}

export function mapDbPayrollConfig(row: DbPayrollConfigRow): PayrollConfig {
  return {
    pfEmployeeRate: Number(row.pf_employee_rate),
    pfEmployerRate: Number(row.pf_employer_rate),
    esiEmployeeRate: Number(row.esi_employee_rate),
    esiEmployerRate: Number(row.esi_employer_rate),
    esiGrossCeiling: Number(row.esi_gross_ceiling),
    lopDivisor: Number(row.lop_divisor),
    professionalTaxDemo: Number(row.professional_tax_demo),
    tdsDemoRate: Number(row.tds_demo_rate),
    tdsMonthlyThreshold: Number(row.tds_monthly_threshold),
    isDemoConfig: true,
  };
}

export function mapPayrollConfigToDb(cfg: PayrollConfig): DbPayrollConfigRow {
  return {
    id: "demo-rates",
    pf_employee_rate: cfg.pfEmployeeRate,
    pf_employer_rate: cfg.pfEmployerRate,
    esi_employee_rate: cfg.esiEmployeeRate,
    esi_employer_rate: cfg.esiEmployerRate,
    esi_gross_ceiling: cfg.esiGrossCeiling,
    lop_divisor: cfg.lopDivisor,
    professional_tax_demo: cfg.professionalTaxDemo,
    tds_demo_rate: cfg.tdsDemoRate,
    tds_monthly_threshold: cfg.tdsMonthlyThreshold,
    is_demo_config: true,
  };
}

export function mapDbAuditLog(row: DbAuditLogRow): AuditLogEntry {
  return {
    id: row.id,
    timestamp: row.event_timestamp,
    actorId: row.actor_id,
    actorName: row.actor_name,
    actorRole: row.actor_role,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    summary: row.summary,
  };
}

export function mapAuditLogToDb(entry: AuditLogEntry): DbAuditLogRow {
  return {
    id: entry.id,
    event_timestamp: entry.timestamp,
    actor_id: entry.actorId,
    actor_name: entry.actorName,
    actor_role: entry.actorRole,
    action: entry.action,
    entity_type: entry.entityType,
    entity_id: entry.entityId,
    summary: entry.summary,
  };
}

export function mapDbEvaluation(row: DbEvaluationRow): CandidateEvaluationItem {
  return {
    id: row.id,
    category: row.category,
    prompt: row.prompt,
    response: row.response,
    reviewerScore: Number(row.reviewer_score),
    maxScore: Number(row.max_score),
    reviewerNotes: row.reviewer_notes,
    updatedAt: row.updated_at,
    modifiedBy: row.modified_by,
  };
}

export function mapEvaluationToDb(item: CandidateEvaluationItem): DbEvaluationRow {
  return {
    id: item.id,
    category: item.category,
    prompt: item.prompt,
    response: item.response,
    reviewer_score: item.reviewerScore,
    max_score: item.maxScore,
    reviewer_notes: item.reviewerNotes,
    updated_at: item.updatedAt,
    modified_by: item.modifiedBy,
  };
}

export function mapDbNotification(row: DbNotificationRow): AppNotification {
  return {
    id: row.id,
    title: row.title,
    message: row.message,
    severity: row.severity,
    createdAt: row.created_at,
    read: Boolean(row.is_read),
  };
}

export function mapNotificationToDb(n: AppNotification): DbNotificationRow {
  return {
    id: n.id,
    title: n.title,
    message: n.message,
    severity: n.severity,
    created_at: n.createdAt,
    is_read: Boolean(n.read),
  };
}
