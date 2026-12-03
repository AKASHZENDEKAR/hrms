import { NextResponse } from "next/server";
import { createAuditEntry, parseJsonBody, requireAuth } from "@/lib/api-guards";
import { canViewOrActOnEmployee } from "@/lib/auth";
import {
  deriveRecordFromEvents,
  getPublicHoliday,
  isWeeklyOff,
  timeStringToMinutes,
} from "@/lib/hrms-engine";
import { getIdempotentResponse, saveIdempotentResponse } from "@/lib/idempotency";
import {
  getDbIdempotentResponse,
  loadFullStateFromDb,
  saveAttendanceEventDb,
  saveDbIdempotentResponse,
  saveManualAttendanceDb,
  scopeWorkspaceForSession,
} from "@/lib/supabase/repository";
import { isSupabaseDbConfigured } from "@/lib/supabase/server";
import { sanitizeTextInput, validateAttendanceCheckInput } from "@/lib/validators";
import type {
  AttendanceEvent,
  AttendanceRecord,
  AttendanceStatus,
  CheckSource,
  Employee,
  PublicHoliday,
  WorkingDayPolicy,
} from "@/types/hrms";

type AttendanceBody =
  | {
      action: "check_event";
      employee: Pick<Employee, "id" | "name" | "departmentId">;
      date: string;
      type: "check_in" | "check_out";
      timeLocal: string;
      source: CheckSource;
      existingEvents: AttendanceEvent[];
      existingRecord?: AttendanceRecord;
      policy: WorkingDayPolicy;
      holidays: PublicHoliday[];
    }
  | {
      action: "manual_mark";
      updates: Array<{
        employee: Pick<Employee, "id" | "name" | "departmentId">;
        date: string;
        status: AttendanceStatus;
        note?: string;
        confirmWeekendOverride?: boolean;
      }>;
      existingRecords: AttendanceRecord[];
      policy: WorkingDayPolicy;
      holidays: PublicHoliday[];
    };

export async function GET() {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  if (!isSupabaseDbConfigured()) {
    return NextResponse.json({ records: [], events: [], storage: "local_fallback" });
  }
  try {
    const full = await loadFullStateFromDb();
    const scoped = scopeWorkspaceForSession(full, auth.session);
    return NextResponse.json({
      records: scoped.attendanceRecords,
      events: scoped.attendanceEvents,
      storage: "supabase",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load attendance records." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  const useDb = isSupabaseDbConfigured();
  const idempotencyKey = req.headers.get("idempotency-key");
  const scopeKey = `${auth.session.id}:attendance`;
  let cached: { status: number; body: unknown } | null = null;
  if (useDb) {
    try {
      cached = await getDbIdempotentResponse(scopeKey, idempotencyKey);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Database idempotency lookup failed." },
        { status: 500 }
      );
    }
  } else {
    cached = getIdempotentResponse(scopeKey, idempotencyKey);
  }
  if (cached) {
    return NextResponse.json(cached.body, { status: cached.status });
  }

  const parsed = await parseJsonBody<AttendanceBody>(req);
  if (parsed.errorResponse) return parsed.errorResponse;

  const body = parsed.data;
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

  if (body.action === "check_event") {
    const targetEmp = dbState
      ? dbState.employees.find((e) => e.id === body.employee?.id)
      : body.employee;
    if (!targetEmp) {
      return NextResponse.json({ error: "Employee record not found." }, { status: 404 });
    }
    if (!canViewOrActOnEmployee(auth.session, targetEmp)) {
      return NextResponse.json(
        { error: "Forbidden: You cannot record attendance events for this employee." },
        { status: 403 }
      );
    }

    const fieldErrors = validateAttendanceCheckInput({
      date: body.date,
      timeLocal: body.timeLocal,
    });
    if (Object.keys(fieldErrors).length > 0) {
      return NextResponse.json(
        { error: "Invalid attendance check-in/out time.", fieldErrors },
        { status: 400 }
      );
    }

    const existingEventsSource = dbState ? dbState.attendanceEvents : body.existingEvents ?? [];
    const existingRecordSource = dbState
      ? dbState.attendanceRecords.find(
          (r) => r.employeeId === targetEmp.id && r.date === body.date
        )
      : body.existingRecord;
    const effectivePolicy = dbState ? dbState.workingDayPolicy : body.policy;
    const effectiveHolidays = dbState ? dbState.publicHolidays : body.holidays;

    const sameDayEvents = existingEventsSource.filter(
      (e) => e.employeeId === targetEmp.id && e.date === body.date
    );
    const hasCheckIn =
      sameDayEvents.some((e) => e.type === "check_in") ||
      Boolean(existingRecordSource?.checkIn);
    const hasCheckOut =
      sameDayEvents.some((e) => e.type === "check_out") ||
      Boolean(existingRecordSource?.checkOut);

    if (body.type === "check_in" && hasCheckIn) {
      const payload = {
        error: `Idempotency guard: ${targetEmp.name} already checked in on ${body.date}. Double check-in is blocked.`,
      };
      if (useDb) await saveDbIdempotentResponse(scopeKey, idempotencyKey, 409, payload).catch(() => {});
      else saveIdempotentResponse(scopeKey, idempotencyKey, 409, payload);
      return NextResponse.json(payload, { status: 409 });
    }

    if (body.type === "check_out") {
      if (!hasCheckIn) {
        return NextResponse.json(
          { error: `Cannot check out on ${body.date} without an active check-in.` },
          { status: 400 }
        );
      }
      if (hasCheckOut) {
        const payload = {
          error: `Idempotency guard: ${targetEmp.name} already checked out on ${body.date}.`,
        };
        if (useDb) await saveDbIdempotentResponse(scopeKey, idempotencyKey, 409, payload).catch(() => {});
        else saveIdempotentResponse(scopeKey, idempotencyKey, 409, payload);
        return NextResponse.json(payload, { status: 409 });
      }
      const existingCheckInTime =
        sameDayEvents.find((e) => e.type === "check_in")?.timeLocal ??
        existingRecordSource?.checkIn;
      if (
        existingCheckInTime &&
        timeStringToMinutes(body.timeLocal) < timeStringToMinutes(existingCheckInTime)
      ) {
        return NextResponse.json(
          {
            error: `Check-out time (${body.timeLocal}) cannot be earlier than check-in (${existingCheckInTime}).`,
          },
          { status: 400 }
        );
      }
    }

    const event: AttendanceEvent = {
      id: `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      employeeId: targetEmp.id,
      date: body.date,
      type: body.type,
      timestamp: new Date().toISOString(),
      timeLocal: body.timeLocal,
      source: body.source || "Web Portal",
      idempotencyKey: idempotencyKey || `evt-${targetEmp.id}-${body.date}-${body.type}`,
      recordedBy: auth.session.name,
    };

    const nextEvents = [...existingEventsSource, event];
    const derivedRecord = deriveRecordFromEvents({
      employeeId: targetEmp.id,
      date: body.date,
      events: nextEvents,
      policy: effectivePolicy,
      holidays: effectiveHolidays,
      existing: existingRecordSource,
      actorName: auth.session.name,
    });

    const auditEntry = createAuditEntry(
      auth.session,
      body.type === "check_in" ? "ATTENDANCE_CHECK_IN" : "ATTENDANCE_CHECK_OUT",
      "AttendanceEvent",
      event.id,
      `${targetEmp.name} ${body.type.replace("_", "-")} at ${body.timeLocal} on ${body.date} (${event.source})`
    );

    const responsePayload = { event, record: derivedRecord, auditEntry };
    if (useDb) {
      try {
        await saveAttendanceEventDb({ event, record: derivedRecord, auditEntry });
        await saveDbIdempotentResponse(scopeKey, idempotencyKey, 201, responsePayload);
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "Failed to save attendance event." },
          { status: 500 }
        );
      }
    } else {
      saveIdempotentResponse(scopeKey, idempotencyKey, 201, responsePayload);
    }
    return NextResponse.json(responsePayload, { status: 201 });
  }

  if (body.action === "manual_mark") {
    if (auth.session.role === "EMPLOYEE") {
      return NextResponse.json(
        { error: "Forbidden: Employees cannot manually alter the Attendance Register." },
        { status: 403 }
      );
    }

    const updates = Array.isArray(body.updates) ? body.updates : [];
    if (updates.length === 0) {
      return NextResponse.json({ error: "No attendance updates supplied." }, { status: 400 });
    }

    const effectivePolicy = dbState ? dbState.workingDayPolicy : body.policy;
    const effectiveHolidays = dbState ? dbState.publicHolidays : body.holidays;
    const effectiveRecords = dbState ? dbState.attendanceRecords : body.existingRecords ?? [];
    const nowIso = new Date().toISOString();
    const updatedRecords: AttendanceRecord[] = [];

    for (const item of updates) {
      const targetEmp = dbState
        ? dbState.employees.find((e) => e.id === item.employee?.id)
        : item.employee;
      if (!targetEmp) {
        return NextResponse.json(
          { error: `Employee record not found (${item.employee?.id ?? "unknown"}).` },
          { status: 404 }
        );
      }
      if (!canViewOrActOnEmployee(auth.session, targetEmp)) {
        return NextResponse.json(
          {
            error: `Forbidden: Manager can only mark attendance for their own department (${targetEmp.name}).`,
          },
          { status: 403 }
        );
      }

      const offOrHol =
        isWeeklyOff(item.date, effectivePolicy) ||
        Boolean(getPublicHoliday(item.date, effectiveHolidays));

      let resolvedStatus = item.status;
      let approvedOverride = false;
      if (offOrHol && (item.status === "P" || item.status === "P_WO" || item.status === "L")) {
        if (!item.confirmWeekendOverride) {
          return NextResponse.json(
            {
              error: `Weekend/Holiday override confirmation required to mark ${item.date} as Present.`,
            },
            { status: 400 }
          );
        }
        resolvedStatus = "P_WO";
        approvedOverride = true;
      }

      const existing = effectiveRecords.find(
        (r) => r.employeeId === targetEmp.id && r.date === item.date
      );
      const isLate = resolvedStatus === "L";

      updatedRecords.push({
        id: existing?.id ?? `att-${targetEmp.id}-${item.date}`,
        employeeId: targetEmp.id,
        date: item.date,
        status: resolvedStatus,
        checkIn:
          resolvedStatus === "P" || resolvedStatus === "P_WO"
            ? existing?.checkIn ?? effectivePolicy.shiftStart
            : resolvedStatus === "L"
              ? existing?.checkIn ?? "09:50"
              : undefined,
        checkOut:
          resolvedStatus === "P" || resolvedStatus === "L" || resolvedStatus === "P_WO"
            ? existing?.checkOut ?? effectivePolicy.shiftEnd
            : undefined,
        workedHours:
          resolvedStatus === "HD" || resolvedStatus === "HD_LE"
            ? 4.5
            : resolvedStatus === "P" || resolvedStatus === "L" || resolvedStatus === "P_WO"
              ? 9
              : 0,
        minutesLate: isLate ? Math.max(20, existing?.minutesLate ?? 20) : 0,
        isLate,
        approvedOverride,
        note: item.note ? sanitizeTextInput(item.note, 160) : existing?.note,
        createdAt: existing?.createdAt ?? nowIso,
        updatedAt: nowIso,
        modifiedBy: auth.session.name,
      });
    }

    const auditEntry = createAuditEntry(
      auth.session,
      updates.length > 1 ? "ATTENDANCE_BULK_MARK" : "ATTENDANCE_UPDATE",
      "AttendanceRecord",
      updates.map((u) => `${u.employee.id}:${u.date}`).slice(0, 3).join(","),
      `Marked ${updates.length} attendance cell(s) by ${auth.session.name}`
    );

    const responsePayload = { records: updatedRecords, auditEntry };
    if (useDb) {
      try {
        await saveManualAttendanceDb(updatedRecords, auditEntry);
        await saveDbIdempotentResponse(scopeKey, idempotencyKey, 200, responsePayload);
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "Failed to save manual attendance." },
          { status: 500 }
        );
      }
    } else {
      saveIdempotentResponse(scopeKey, idempotencyKey, 200, responsePayload);
    }
    return NextResponse.json(responsePayload);
  }

  return NextResponse.json({ error: "Unsupported attendance action." }, { status: 400 });
}
