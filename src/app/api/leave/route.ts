import { NextResponse } from "next/server";
import { createAuditEntry, parseJsonBody, requireAuth } from "@/lib/api-guards";
import { canViewOrActOnEmployee } from "@/lib/auth";
import {
  calculateLeaveBusinessDays,
  canTransitionLeaveStatus,
  getEmployeeLeaveBalances,
  syncApprovedLeaveToAttendance,
} from "@/lib/hrms-engine";
import {
  createLeaveRequestDb,
  loadFullStateFromDb,
  scopeWorkspaceForSession,
  updateLeaveAndSyncDb,
} from "@/lib/supabase/repository";
import { isSupabaseDbConfigured } from "@/lib/supabase/server";
import { sanitizeTextInput, validateLeaveInput } from "@/lib/validators";
import type {
  AttendanceRecord,
  Employee,
  LeaveEntitlement,
  LeaveRequest,
  LeaveStatus,
  LeaveType,
  PublicHoliday,
  WorkingDayPolicy,
} from "@/types/hrms";

interface CreateLeaveBody {
  employee: Pick<Employee, "id" | "name" | "departmentId">;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  isHalfDay: boolean;
  reason: string;
  submitAs: "Draft" | "Pending";
  entitlements: LeaveEntitlement[];
  existingRequests: LeaveRequest[];
  policy: WorkingDayPolicy;
  holidays: PublicHoliday[];
}

interface TransitionLeaveBody {
  leaveId: string;
  targetStatus: LeaveStatus;
  reviewerComment?: string;
  employee: Pick<Employee, "id" | "name" | "departmentId">;
  existingRequests: LeaveRequest[];
  entitlements: LeaveEntitlement[];
  attendanceRecords: AttendanceRecord[];
  policy: WorkingDayPolicy;
  holidays: PublicHoliday[];
}

function findCapacityConflicts(params: {
  employeeId: string;
  countedDates: string[];
  isHalfDay: boolean;
  existingRequests: LeaveRequest[];
  excludeRequestId?: string;
}): string[] {
  const requestedSet = new Set(params.countedDates);
  const unitsByDate = new Map<string, number>();
  for (const existing of params.existingRequests ?? []) {
    if (
      existing.id === params.excludeRequestId ||
      existing.employeeId !== params.employeeId ||
      (existing.status !== "Pending" && existing.status !== "Approved")
    ) {
      continue;
    }
    const existingUnit = existing.isHalfDay ? 0.5 : 1;
    for (const date of existing.countedDates ?? []) {
      if (requestedSet.has(date)) {
        unitsByDate.set(date, (unitsByDate.get(date) ?? 0) + existingUnit);
      }
    }
  }
  const incomingUnit = params.isHalfDay ? 0.5 : 1;
  return Array.from(unitsByDate.entries())
    .filter(([, existingTotal]) => existingTotal + incomingUnit > 1)
    .map(([date]) => date);
}

export async function GET() {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  if (!isSupabaseDbConfigured()) {
    return NextResponse.json({ requests: [], entitlements: [], storage: "local_fallback" });
  }
  try {
    const full = await loadFullStateFromDb();
    const scoped = scopeWorkspaceForSession(full, auth.session);
    return NextResponse.json({
      requests: scoped.leaveRequests,
      entitlements: scoped.leaveEntitlements,
      storage: "supabase",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load leave records." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  const parsed = await parseJsonBody<CreateLeaveBody>(req);
  if (parsed.errorResponse) return parsed.errorResponse;

  const body = parsed.data;
  const useDb = isSupabaseDbConfigured();
  let dbState: Awaited<ReturnType<typeof loadFullStateFromDb>> | null = null;
  if (useDb) {
    try {
      dbState = await loadFullStateFromDb();
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Database read failed." },
        { status: 500 }
      );
    }
  }

  const targetEmp = dbState
    ? dbState.employees.find((e) => e.id === body.employee?.id)
    : body.employee;
  if (!targetEmp) {
    return NextResponse.json({ error: "Employee record not found." }, { status: 404 });
  }
  if (!canViewOrActOnEmployee(auth.session, targetEmp)) {
    return NextResponse.json(
      { error: "Forbidden: You cannot apply leave for this employee." },
      { status: 403 }
    );
  }

  const effectivePolicy = dbState ? dbState.workingDayPolicy : body.policy;
  const effectiveHolidays = dbState ? dbState.publicHolidays : body.holidays;
  const effectiveEntitlements = dbState ? dbState.leaveEntitlements : body.entitlements;
  const effectiveRequests = dbState ? dbState.leaveRequests : body.existingRequests;

  const calc = calculateLeaveBusinessDays({
    startDate: body.startDate,
    endDate: body.endDate,
    isHalfDay: Boolean(body.isHalfDay),
    policy: effectivePolicy,
    holidays: effectiveHolidays,
  });

  const balances = getEmployeeLeaveBalances(
    targetEmp.id,
    effectiveEntitlements,
    effectiveRequests
  );
  const typeBalance = balances.find((b) => b.leaveType === body.leaveType);
  const available = typeBalance?.available ?? 0;

  const cleanReason = sanitizeTextInput(body.reason ?? "", 240);
  const errors = validateLeaveInput({
    employeeId: targetEmp.id,
    leaveType: body.leaveType,
    startDate: body.startDate,
    endDate: body.endDate,
    isHalfDay: Boolean(body.isHalfDay),
    reason: cleanReason,
    durationDays: calc.durationDays,
    availableBalance: available,
  });

  if (Object.keys(errors).length > 0) {
    return NextResponse.json(
      { error: "Leave validation failed.", fieldErrors: errors },
      { status: 400 }
    );
  }

  const overlappingDates = findCapacityConflicts({
    employeeId: targetEmp.id,
    countedDates: calc.countedDates,
    isHalfDay: Boolean(body.isHalfDay),
    existingRequests: effectiveRequests ?? [],
  });

  if (overlappingDates.length > 0) {
    return NextResponse.json(
      {
        error: `Overlapping Pending/Approved leave already fills capacity for: ${overlappingDates.join(", ")}.`,
      },
      { status: 409 }
    );
  }

  const nowIso = new Date().toISOString();
  const leaveRequest: LeaveRequest = {
    id: `lv-${Date.now().toString(36)}`,
    employeeId: targetEmp.id,
    leaveType: body.leaveType,
    startDate: body.startDate,
    endDate: body.endDate,
    isHalfDay: Boolean(body.isHalfDay),
    durationDays: calc.durationDays,
    countedDates: calc.countedDates,
    excludedDates: calc.excludedDates,
    reason: cleanReason,
    status: body.submitAs === "Draft" ? "Draft" : "Pending",
    createdAt: nowIso,
    updatedAt: nowIso,
    modifiedBy: auth.session.name,
  };

  const auditEntry = createAuditEntry(
    auth.session,
    leaveRequest.status === "Draft" ? "LEAVE_DRAFT_CREATE" : "LEAVE_SUBMIT",
    "LeaveRequest",
    leaveRequest.id,
    `${targetEmp.name} created ${leaveRequest.status} ${leaveRequest.leaveType} Leave (${leaveRequest.durationDays}d: ${leaveRequest.startDate} to ${leaveRequest.endDate})`
  );

  if (useDb) {
    try {
      await createLeaveRequestDb(leaveRequest, auditEntry);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Failed to save leave request." },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({ leaveRequest, auditEntry }, { status: 201 });
}

export async function PATCH(req: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  const parsed = await parseJsonBody<TransitionLeaveBody>(req);
  if (parsed.errorResponse) return parsed.errorResponse;

  const body = parsed.data;
  const useDb = isSupabaseDbConfigured();
  let dbState: Awaited<ReturnType<typeof loadFullStateFromDb>> | null = null;
  if (useDb) {
    try {
      dbState = await loadFullStateFromDb();
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Database read failed." },
        { status: 500 }
      );
    }
  }

  const effectiveRequests = dbState ? dbState.leaveRequests : body.existingRequests ?? [];
  const effectiveEntitlements = dbState ? dbState.leaveEntitlements : body.entitlements ?? [];
  const effectiveAttendance = dbState ? dbState.attendanceRecords : body.attendanceRecords ?? [];
  const effectivePolicy = dbState ? dbState.workingDayPolicy : body.policy;
  const effectiveHolidays = dbState ? dbState.publicHolidays : body.holidays;

  const current = effectiveRequests.find((r) => r.id === body.leaveId);
  if (!current) {
    return NextResponse.json({ error: "Leave request not found." }, { status: 404 });
  }
  const targetEmp = dbState
    ? dbState.employees.find((e) => e.id === current.employeeId)
    : body.employee;
  if (!targetEmp || current.employeeId !== targetEmp.id) {
    return NextResponse.json(
      { error: "Leave request does not belong to the specified employee." },
      { status: 400 }
    );
  }

  if (!canTransitionLeaveStatus(current.status, body.targetStatus)) {
    return NextResponse.json(
      {
        error: `Invalid state transition: cannot move leave from ${current.status} to ${body.targetStatus}.`,
      },
      { status: 400 }
    );
  }

  if (body.targetStatus === "Approved" || body.targetStatus === "Rejected") {
    if (auth.session.role === "EMPLOYEE") {
      return NextResponse.json(
        { error: "Forbidden: Employees cannot approve or reject leave requests." },
        { status: 403 }
      );
    }
    if (
      auth.session.role === "MANAGER" &&
      (auth.session.departmentId !== targetEmp.departmentId ||
        auth.session.employeeId === targetEmp.id)
    ) {
      return NextResponse.json(
        {
          error:
            "Forbidden: Managers can only approve/reject subordinate requests within their own department.",
        },
        { status: 403 }
      );
    }
  } else {
    if (!canViewOrActOnEmployee(auth.session, targetEmp)) {
      return NextResponse.json(
        { error: "Forbidden: You cannot modify this leave request." },
        { status: 403 }
      );
    }
  }

  // Re-verify available balance when moving from Draft->Pending or Pending->Approved
  if (
    (current.status === "Draft" && body.targetStatus === "Pending") ||
    body.targetStatus === "Approved"
  ) {
    const otherRequests = effectiveRequests.filter((r) => r.id !== current.id);
    const balances = getEmployeeLeaveBalances(
      current.employeeId,
      effectiveEntitlements,
      otherRequests
    );
    const available =
      balances.find((b) => b.leaveType === current.leaveType)?.available ?? 0;
    if (current.durationDays > available) {
      return NextResponse.json(
        {
          error: `Insufficient ${current.leaveType} Leave balance (${available}d remaining) for ${current.durationDays}d request.`,
        },
        { status: 400 }
      );
    }

    const overlaps = findCapacityConflicts({
      employeeId: current.employeeId,
      countedDates: current.countedDates ?? [],
      isHalfDay: current.isHalfDay,
      existingRequests: effectiveRequests,
      excludeRequestId: current.id,
    });
    if (overlaps.length > 0) {
      return NextResponse.json(
        {
          error: `Overlapping Pending/Approved leave already fills capacity for: ${overlaps.join(", ")}.`,
        },
        { status: 409 }
      );
    }
  }

  const nowIso = new Date().toISOString();
  const updatedLeave: LeaveRequest = {
    ...current,
    status: body.targetStatus,
    reviewerComment: body.reviewerComment
      ? sanitizeTextInput(body.reviewerComment, 200)
      : current.reviewerComment,
    reviewedBy:
      body.targetStatus === "Approved" || body.targetStatus === "Rejected"
        ? auth.session.name
        : current.reviewedBy,
    updatedAt: nowIso,
    modifiedBy: auth.session.name,
  };

  let syncAction: "apply" | "revert" | "none" = "none";
  let updatedAttendanceRecords = effectiveAttendance;
  if (body.targetStatus === "Approved") {
    syncAction = "apply";
    updatedAttendanceRecords = syncApprovedLeaveToAttendance({
      leave: updatedLeave,
      mode: "apply",
      records: effectiveAttendance,
      policy: effectivePolicy,
      holidays: effectiveHolidays,
      actorName: auth.session.name,
    });
  } else if (current.status === "Approved" && body.targetStatus === "Cancelled") {
    syncAction = "revert";
    updatedAttendanceRecords = syncApprovedLeaveToAttendance({
      leave: updatedLeave,
      mode: "revert",
      records: effectiveAttendance,
      policy: effectivePolicy,
      holidays: effectiveHolidays,
      actorName: auth.session.name,
    });
  }

  const auditEntry = createAuditEntry(
    auth.session,
    `LEAVE_${body.targetStatus.toUpperCase()}`,
    "LeaveRequest",
    updatedLeave.id,
    `${updatedLeave.id} (${targetEmp.name}) transitioned ${current.status} -> ${body.targetStatus}`
  );

  const nextEmployeeRequests = effectiveRequests
    .filter((r) => r.employeeId === targetEmp.id)
    .map((r) => (r.id === updatedLeave.id ? updatedLeave : r));

  if (useDb && dbState) {
    try {
      await updateLeaveAndSyncDb({
        leaveRequest: updatedLeave,
        syncAction,
        affectedDates: updatedLeave.countedDates ?? [],
        updatedRecords: updatedAttendanceRecords,
        allEmployeeRequests: nextEmployeeRequests,
        auditEntry,
      });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Failed to update leave request." },
        { status: 500 }
      );
    }
  }

  const scopedAttendanceRecords =
    useDb && dbState
      ? scopeWorkspaceForSession(
          { ...dbState, attendanceRecords: updatedAttendanceRecords },
          auth.session
        ).attendanceRecords
      : updatedAttendanceRecords;

  return NextResponse.json({
    leaveRequest: updatedLeave,
    attendanceRecords: scopedAttendanceRecords,
    auditEntry,
  });
}
