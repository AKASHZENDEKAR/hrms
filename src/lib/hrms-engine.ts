import type {
  AttendanceEvent,
  AttendanceRecord,
  AttendanceStatus,
  Employee,
  HrmsState,
  InductionTask,
  LeaveBalanceBreakdown,
  LeaveEntitlement,
  LeaveRequest,
  LeaveStatus,
  LeaveType,
  OnboardingDocType,
  OnboardingDocument,
  PayrollConfig,
  PayrollEntry,
  PublicHoliday,
  Role,
  WorkingDayPolicy,
} from "@/types/hrms";

export const LEAVE_TYPES: LeaveType[] = ["Casual", "Sick", "Earned"];

export const DEFAULT_ONBOARDING_DOC_TYPES: OnboardingDocType[] = [
  "Offer Letter",
  "Appointment Letter",
  "ID Proof (Demo)",
  "PAN Card (Masked)",
  "Bank Account Details (Demo)",
  "Educational Certificate (Demo)",
  "Passport Photo",
];

export const DEFAULT_INDUCTION_TEMPLATES: Array<{
  taskTitle: string;
  category: InductionTask["category"];
}> = [
  { taskTitle: "Office Tour & Facilities Walkthrough", category: "Orientation" },
  { taskTitle: "HR Handbook & Leave Policy Acknowledgement", category: "Compliance" },
  { taskTitle: "InfoSec, Data Privacy & RBAC Training", category: "IT & Systems" },
  { taskTitle: "Workstation, Email & HRMS Portal Setup", category: "IT & Systems" },
  { taskTitle: "Department Manager & Buddy Introduction", category: "Team" },
];

export function roundTo(value: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function formatCurrencyINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function parseIsoDate(isoDate: string): { year: number; month: number; day: number } {
  const [y, m, d] = isoDate.split("-").map(Number);
  return { year: y, month: m, day: d };
}

export function toIsoDateUtc(year: number, month: number, day: number): string {
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

export function getDayOfWeekUtc(isoDate: string): number {
  const { year, month, day } = parseIsoDate(isoDate);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function getDaysInMonth(yearMonth: string): number {
  const [year, month] = yearMonth.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function getMonthDates(yearMonth: string): string[] {
  const [year, month] = yearMonth.split("-").map(Number);
  const count = getDaysInMonth(yearMonth);
  const dates: string[] = [];
  for (let d = 1; d <= count; d += 1) {
    dates.push(toIsoDateUtc(year, month, d));
  }
  return dates;
}

export function isWeeklyOff(isoDate: string, policy: WorkingDayPolicy): boolean {
  const dow = getDayOfWeekUtc(isoDate);
  return policy.weeklyOffDays.includes(dow);
}

export function getPublicHoliday(
  isoDate: string,
  holidays: PublicHoliday[]
): PublicHoliday | undefined {
  return holidays.find((h) => h.date === isoDate);
}

export interface MonthScheduleStats {
  yearMonth: string;
  totalCalendarDays: number;
  weeklyOffCount: number;
  publicHolidayCount: number;
  totalWorkingDays: number;
}

export function computeMonthScheduleStats(
  yearMonth: string,
  policy: WorkingDayPolicy,
  holidays: PublicHoliday[]
): MonthScheduleStats {
  const dates = getMonthDates(yearMonth);
  let weeklyOffCount = 0;
  let publicHolidayCount = 0;
  let totalWorkingDays = 0;

  for (const date of dates) {
    const off = isWeeklyOff(date, policy);
    const holiday = getPublicHoliday(date, holidays);
    if (off) {
      weeklyOffCount += 1;
    } else if (holiday) {
      publicHolidayCount += 1;
    } else {
      totalWorkingDays += 1;
    }
  }

  return {
    yearMonth,
    totalCalendarDays: dates.length,
    weeklyOffCount,
    publicHolidayCount,
    totalWorkingDays,
  };
}

export interface EmployeeAttendanceMetrics {
  employeeId: string;
  yearMonth: string;
  totalWorkingDays: number;
  presentFullDays: number;
  halfPresentDays: number;
  presentEquivalent: number;
  approvedLeaveDays: number;
  unapprovedAbsences: number;
  lateCount: number;
  weekendOverrides: number;
  attendancePct: number;
  absenteeismRate: number;
}

export function getEffectiveDayStatus(
  date: string,
  record: AttendanceRecord | undefined,
  policy: WorkingDayPolicy,
  holidays: PublicHoliday[]
): AttendanceStatus {
  if (record) return record.status;
  if (isWeeklyOff(date, policy)) return "WO";
  if (getPublicHoliday(date, holidays)) return "PH";
  return "P";
}

export function computeAttendanceMetricsForEmployee(
  employeeId: string,
  yearMonth: string,
  records: AttendanceRecord[],
  policy: WorkingDayPolicy,
  holidays: PublicHoliday[]
): EmployeeAttendanceMetrics {
  const stats = computeMonthScheduleStats(yearMonth, policy, holidays);
  const dates = getMonthDates(yearMonth);
  const recordByDate = new Map<string, AttendanceRecord>();
  for (const r of records) {
    if (r.employeeId === employeeId && r.date.startsWith(yearMonth)) {
      recordByDate.set(r.date, r);
    }
  }

  let presentFullDays = 0;
  let halfPresentDays = 0;
  let approvedLeaveDays = 0;
  let unapprovedAbsences = 0;
  let lateCount = 0;
  let weekendOverrides = 0;

  for (const date of dates) {
    const rec = recordByDate.get(date);
    if (!rec) {
      // Unrecorded future/past dates are not counted as present unless recorded;
      // weekly offs and holidays still remain WO/PH.
      continue;
    }
    switch (rec.status) {
      case "P":
        presentFullDays += 1;
        break;
      case "L":
        presentFullDays += 1;
        lateCount += 1;
        break;
      case "P_WO":
        if (policy.countWeekendOverrideAsWork) {
          presentFullDays += 1;
        }
        weekendOverrides += 1;
        if (rec.isLate) lateCount += 1;
        break;
      case "HD":
        halfPresentDays += 1;
        if (rec.isLate) lateCount += 1;
        break;
      case "HD_LE":
        halfPresentDays += 1;
        approvedLeaveDays += 0.5;
        if (rec.isLate) lateCount += 1;
        break;
      case "LE":
        approvedLeaveDays += 1;
        break;
      case "A":
        unapprovedAbsences += 1;
        break;
      case "WO":
      case "PH":
        break;
    }
  }

  const presentEquivalent = roundTo(presentFullDays + halfPresentDays * 0.5, 1);
  const denom = stats.totalWorkingDays;
  const attendancePct = denom > 0 ? roundTo((presentEquivalent / denom) * 100, 1) : 0;
  const absenteeismRate = denom > 0 ? roundTo((unapprovedAbsences / denom) * 100, 1) : 0;

  return {
    employeeId,
    yearMonth,
    totalWorkingDays: denom,
    presentFullDays,
    halfPresentDays,
    presentEquivalent,
    approvedLeaveDays: roundTo(approvedLeaveDays, 1),
    unapprovedAbsences,
    lateCount,
    weekendOverrides,
    attendancePct,
    absenteeismRate,
  };
}

export function timeStringToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function deriveRecordFromEvents(params: {
  employeeId: string;
  date: string;
  events: AttendanceEvent[];
  policy: WorkingDayPolicy;
  holidays: PublicHoliday[];
  existing?: AttendanceRecord;
  actorName: string;
}): AttendanceRecord {
  const { employeeId, date, events, policy, holidays, existing, actorName } = params;
  const dayEvents = events
    .filter((e) => e.employeeId === employeeId && e.date === date)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  const checkInEvent = dayEvents.find((e) => e.type === "check_in");
  const checkOutEvent = [...dayEvents].reverse().find((e) => e.type === "check_out");

  const checkIn = checkInEvent?.timeLocal ?? existing?.checkIn;
  const checkOut = checkOutEvent?.timeLocal ?? existing?.checkOut;

  const shiftStartMins = timeStringToMinutes(policy.shiftStart);
  const checkInMins = checkIn ? timeStringToMinutes(checkIn) : undefined;
  const checkOutMins = checkOut ? timeStringToMinutes(checkOut) : undefined;

  const minutesLate =
    checkInMins !== undefined ? Math.max(0, checkInMins - shiftStartMins) : 0;
  const isLate = minutesLate > policy.graceMinutes;

  const workedHours =
    checkInMins !== undefined && checkOutMins !== undefined && checkOutMins >= checkInMins
      ? roundTo((checkOutMins - checkInMins) / 60, 2)
      : existing?.workedHours;

  const isOffOrHoliday = isWeeklyOff(date, policy) || Boolean(getPublicHoliday(date, holidays));

  let status: AttendanceStatus = existing?.status ?? "P";
  let approvedOverride = existing?.approvedOverride ?? false;

  if (checkIn) {
    if (isOffOrHoliday) {
      status = "P_WO";
      approvedOverride = true;
    } else if (workedHours !== undefined && workedHours < policy.halfDayHoursThreshold) {
      status = "HD";
    } else if (isLate) {
      status = "L";
    } else {
      status = "P";
    }
  }

  const nowIso = new Date().toISOString();
  return {
    id: existing?.id ?? `att-${employeeId}-${date}`,
    employeeId,
    date,
    status,
    checkIn,
    checkOut,
    workedHours,
    minutesLate,
    isLate,
    approvedOverride,
    note: isOffOrHoliday
      ? "Approved weekly-off / holiday attendance override"
      : existing?.note,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
    modifiedBy: actorName,
  };
}

export function calculateLeaveBusinessDays(params: {
  startDate: string;
  endDate: string;
  isHalfDay: boolean;
  policy: WorkingDayPolicy;
  holidays: PublicHoliday[];
}): {
  durationDays: number;
  countedDates: string[];
  excludedDates: string[];
} {
  const { startDate, endDate, isHalfDay, policy, holidays } = params;
  const startParts = parseIsoDate(startDate);
  const endParts = parseIsoDate(endDate);
  const startUtc = Date.UTC(startParts.year, startParts.month - 1, startParts.day);
  const endUtc = Date.UTC(endParts.year, endParts.month - 1, endParts.day);

  if (Number.isNaN(startUtc) || Number.isNaN(endUtc) || endUtc < startUtc) {
    return { durationDays: 0, countedDates: [], excludedDates: [] };
  }

  const countedDates: string[] = [];
  const excludedDates: string[] = [];
  const oneDayMs = 86_400_000;
  const maxDays = 90;

  let cursor = startUtc;
  let steps = 0;
  while (cursor <= endUtc && steps < maxDays) {
    const dt = new Date(cursor);
    const iso = toIsoDateUtc(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
    if (isWeeklyOff(iso, policy) || getPublicHoliday(iso, holidays)) {
      excludedDates.push(iso);
    } else {
      countedDates.push(iso);
    }
    cursor += oneDayMs;
    steps += 1;
  }

  let durationDays = countedDates.length;
  if (isHalfDay && countedDates.length === 1) {
    durationDays = 0.5;
  }

  return { durationDays, countedDates, excludedDates };
}

export function getEmployeeLeaveBalances(
  employeeId: string,
  entitlements: LeaveEntitlement[],
  requests: LeaveRequest[]
): LeaveBalanceBreakdown[] {
  const ent = entitlements.find((e) => e.employeeId === employeeId) ?? {
    employeeId,
    Casual: 5,
    Sick: 8,
    Earned: 15,
  };

  return LEAVE_TYPES.map((leaveType) => {
    const initial = ent[leaveType];
    const used = roundTo(
      requests
        .filter(
          (r) =>
            r.employeeId === employeeId &&
            r.leaveType === leaveType &&
            r.status === "Approved"
        )
        .reduce((acc, r) => acc + r.durationDays, 0),
      1
    );
    const pendingHold = roundTo(
      requests
        .filter(
          (r) =>
            r.employeeId === employeeId &&
            r.leaveType === leaveType &&
            r.status === "Pending"
        )
        .reduce((acc, r) => acc + r.durationDays, 0),
      1
    );
    const available = roundTo(Math.max(0, initial - used - pendingHold), 1);

    return {
      leaveType,
      initial,
      used,
      pendingHold,
      available,
    };
  });
}

export function canTransitionLeaveStatus(
  fromStatus: LeaveStatus,
  toStatus: LeaveStatus
): boolean {
  const transitions: Record<LeaveStatus, LeaveStatus[]> = {
    Draft: ["Pending", "Cancelled"],
    Pending: ["Approved", "Rejected", "Cancelled"],
    Approved: ["Cancelled"],
    Rejected: [],
    Cancelled: [],
  };
  return transitions[fromStatus].includes(toStatus);
}

export function syncApprovedLeaveToAttendance(params: {
  leave: LeaveRequest;
  mode: "apply" | "revert";
  records: AttendanceRecord[];
  policy: WorkingDayPolicy;
  holidays: PublicHoliday[];
  actorName: string;
}): AttendanceRecord[] {
  const { leave, mode, records, policy, holidays, actorName } = params;
  const nowIso = new Date().toISOString();
  const next = [...records];

  for (const date of leave.countedDates) {
    const idx = next.findIndex((r) => r.employeeId === leave.employeeId && r.date === date);
    if (mode === "apply") {
      const targetStatus: AttendanceStatus = leave.isHalfDay ? "HD_LE" : "LE";
      const note = `${leave.leaveType} Leave (${leave.isHalfDay ? "0.5 day" : "Full day"}) — Req ${leave.id}`;
      if (idx >= 0) {
        next[idx] = {
          ...next[idx],
          status: targetStatus,
          minutesLate: leave.isHalfDay ? next[idx].minutesLate : 0,
          isLate: leave.isHalfDay ? next[idx].isLate : false,
          note,
          updatedAt: nowIso,
          modifiedBy: actorName,
        };
      } else {
        next.push({
          id: `att-${leave.employeeId}-${date}`,
          employeeId: leave.employeeId,
          date,
          status: targetStatus,
          minutesLate: 0,
          isLate: false,
          note,
          createdAt: nowIso,
          updatedAt: nowIso,
          modifiedBy: actorName,
        });
      }
    } else if (idx >= 0 && (next[idx].status === "LE" || next[idx].status === "HD_LE")) {
      const isOff = isWeeklyOff(date, policy);
      const isHol = Boolean(getPublicHoliday(date, holidays));
      if (!isOff && !isHol && !next[idx].checkIn) {
        // Remove synthetic LE placeholder created when no check-in occurred (prevents fabricating Present days)
        next.splice(idx, 1);
      } else {
        const defaultStatus: AttendanceStatus = isOff
          ? "WO"
          : isHol
            ? "PH"
            : next[idx].isLate
              ? "L"
              : "P";
        next[idx] = {
          ...next[idx],
          status: defaultStatus,
          note: `Leave ${leave.id} cancelled; reverted to ${defaultStatus}`,
          updatedAt: nowIso,
          modifiedBy: actorName,
        };
      }
    }
  }

  return next;
}

export function calculatePayrollEntry(params: {
  employee: Employee;
  month: string;
  lopDays: number;
  config: PayrollConfig;
  actorName: string;
  existing?: PayrollEntry;
}): PayrollEntry {
  const { employee, month, lopDays, config, actorName, existing } = params;
  const { basic, hra, otherAllowances } = employee.salaryStructure;
  const grossSalary = Math.round(basic + hra + otherAllowances);

  const pfEmployee = Math.round(basic * config.pfEmployeeRate);
  const pfEmployer = Math.round(basic * config.pfEmployerRate);

  const esiEligible = grossSalary <= config.esiGrossCeiling;
  const esiEmployee = esiEligible ? Math.round(grossSalary * config.esiEmployeeRate) : 0;
  const esiEmployer = esiEligible ? Math.round(grossSalary * config.esiEmployerRate) : 0;

  const professionalTax = grossSalary > 15000 ? Math.round(config.professionalTaxDemo) : 0;
  const tdsDemo =
    grossSalary > config.tdsMonthlyThreshold
      ? Math.round((grossSalary - config.tdsMonthlyThreshold) * config.tdsDemoRate)
      : 0;

  const normalizedLop = Math.max(0, roundTo(lopDays, 1));
  const lopDeduction =
    normalizedLop > 0 && config.lopDivisor > 0
      ? Math.round((grossSalary / config.lopDivisor) * normalizedLop)
      : 0;

  const totalDeductions = pfEmployee + esiEmployee + professionalTax + tdsDemo + lopDeduction;
  const netSalary = Math.max(0, grossSalary - totalDeductions);
  const nowIso = new Date().toISOString();

  return {
    id: existing?.id ?? `pay-${employee.id}-${month}`,
    employeeId: employee.id,
    month,
    basic,
    hra,
    otherAllowances,
    grossSalary,
    pfEmployee,
    pfEmployer,
    esiEmployee,
    esiEmployer,
    professionalTax,
    tdsDemo,
    lopDays: normalizedLop,
    lopDeduction,
    totalDeductions,
    netSalary,
    status: existing?.status ?? "Draft",
    finalizedBy: existing?.finalizedBy,
    finalizedAt: existing?.finalizedAt,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
    modifiedBy: actorName,
  };
}

export function createOnboardingBundleForEmployee(
  employeeId: string,
  actorName: string
): {
  docs: OnboardingDocument[];
  tasks: InductionTask[];
} {
  const nowIso = new Date().toISOString();
  const docs: OnboardingDocument[] = DEFAULT_ONBOARDING_DOC_TYPES.map((docType, index) => ({
    id: `onb-${employeeId}-${index + 1}`,
    employeeId,
    docType,
    status: "Pending",
    updatedAt: nowIso,
    modifiedBy: actorName,
  }));

  const tasks: InductionTask[] = DEFAULT_INDUCTION_TEMPLATES.map((tpl, index) => ({
    id: `ind-${employeeId}-${index + 1}`,
    employeeId,
    taskTitle: tpl.taskTitle,
    category: tpl.category,
    completed: false,
    modifiedBy: actorName,
  }));

  return { docs, tasks };
}

export function generateDemoPortalPasscode(employeeCode: string): string {
  const clean = employeeCode
    .trim()
    .toUpperCase()
    .replace(/^DEMO-?/i, "")
    .replace(/[^A-Z0-9-]/g, "");
  return `DEMO-${clean || "EMP-2026"}`;
}

export function maskEmployeeForRole(
  emp: Employee,
  viewerRole: Role,
  viewerEmployeeId: string
): Employee {
  if (viewerRole === "HR_ADMIN") {
    return emp;
  }
  const isSelf = emp.id === viewerEmployeeId;
  if (viewerRole === "EMPLOYEE" && isSelf) {
    return emp;
  }
  return {
    ...emp,
    aadhaarMasked: "RESTRICTED",
    panMasked: "RESTRICTED",
    bankAccountMasked: "RESTRICTED",
    demoPortalPasscode: "RESTRICTED",
    phone: viewerRole === "MANAGER" ? emp.phone : "+91-XXXXX-XXXXX",
    salaryStructure: {
      basic: 0,
      hra: 0,
      otherAllowances: 0,
    },
  };
}

export function scopeHrmsStateForSession(
  full: HrmsState,
  session: { employeeId: string; name: string; role: Role; departmentId: string }
): HrmsState {
  if (session.role === "HR_ADMIN") {
    return full;
  }

  const allowedEmpIds = new Set(
    full.employees
      .filter((e) =>
        session.role === "MANAGER"
          ? e.departmentId === session.departmentId
          : e.id === session.employeeId
      )
      .map((e) => e.id)
  );

  const scopedEmployees = full.employees
    .filter((e) => allowedEmpIds.has(e.id))
    .map((e) => maskEmployeeForRole(e, session.role, session.employeeId));

  const firstName = session.name.replace(/\(DEMO\)/gi, "").trim().toLowerCase();

  return {
    ...full,
    employees: scopedEmployees,
    attendanceRecords: full.attendanceRecords.filter((r) => allowedEmpIds.has(r.employeeId)),
    attendanceEvents: full.attendanceEvents.filter((ev) => allowedEmpIds.has(ev.employeeId)),
    leaveEntitlements: full.leaveEntitlements.filter((le) => allowedEmpIds.has(le.employeeId)),
    leaveRequests: full.leaveRequests.filter((lv) => allowedEmpIds.has(lv.employeeId)),
    payrollEntries:
      session.role === "MANAGER"
        ? []
        : full.payrollEntries.filter((p) => p.employeeId === session.employeeId),
    onboardingDocs: full.onboardingDocs.filter((d) => allowedEmpIds.has(d.employeeId)),
    inductionTasks: full.inductionTasks.filter((t) => allowedEmpIds.has(t.employeeId)),
    auditLogs: full.auditLogs.filter(
      (a) => a.actorId === session.employeeId || allowedEmpIds.has(a.entityId)
    ),
    notifications: full.notifications.filter((n) => {
      const text = `${n.title} ${n.message}`.toLowerCase();
      if (firstName && text.includes(firstName)) return true;
      return (
        !text.includes("payroll") &&
        !text.includes("onboarding") &&
        !text.includes("await review")
      );
    }),
  };
}

export function formatIsoMonthLabel(yearMonth: string): string {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(yearMonth)) {
    return yearMonth || "Invalid Month";
  }
  const [y, m] = yearMonth.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(dt);
}
