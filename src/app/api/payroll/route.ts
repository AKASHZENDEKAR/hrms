import { NextResponse } from "next/server";
import { createAuditEntry, parseJsonBody, requireAuth } from "@/lib/api-guards";
import { calculatePayrollEntry } from "@/lib/hrms-engine";
import {
  loadFullStateFromDb,
  savePayrollEntriesDb,
  scopeWorkspaceForSession,
} from "@/lib/supabase/repository";
import { isSupabaseDbConfigured } from "@/lib/supabase/server";
import { validatePayrollConfig } from "@/lib/validators";
import type {
  AttendanceRecord,
  Employee,
  PayrollConfig,
  PayrollEntry,
} from "@/types/hrms";

type PayrollBody =
  | {
      action: "calculate";
      month: string;
      employees: Employee[];
      attendanceRecords: AttendanceRecord[];
      existingEntries: PayrollEntry[];
      config: PayrollConfig;
      lopOverrides?: Record<string, number>;
    }
  | {
      action: "finalize" | "unlock";
      month: string;
      existingEntries: PayrollEntry[];
    };

export async function GET() {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  if (auth.session.role === "MANAGER") {
    return NextResponse.json(
      { error: "Forbidden: Payroll records are restricted by RBAC." },
      { status: 403 }
    );
  }
  if (!isSupabaseDbConfigured()) {
    return NextResponse.json({ entries: [], storage: "local_fallback" });
  }
  try {
    const full = await loadFullStateFromDb();
    const scoped = scopeWorkspaceForSession(full, auth.session);
    return NextResponse.json({ entries: scoped.payrollEntries, storage: "supabase" });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load payroll records." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const auth = await requireAuth(["HR_ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  const parsed = await parseJsonBody<PayrollBody>(req);
  if (parsed.errorResponse) return parsed.errorResponse;

  const body = parsed.data;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(body.month ?? ""))) {
    return NextResponse.json(
      { error: "Valid payroll period (YYYY-MM) is required." },
      { status: 400 }
    );
  }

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
  const effectiveEntries = dbState ? dbState.payrollEntries : body.existingEntries ?? [];
  const monthEntries = effectiveEntries.filter((e) => e.month === body.month);

  if (body.action === "calculate") {
    const effectiveConfig = dbState ? dbState.payrollConfig : body.config;
    const effectiveEmployees = dbState
      ? dbState.employees
      : Array.isArray(body.employees)
        ? body.employees
        : [];
    const effectiveAttendance = dbState ? dbState.attendanceRecords : body.attendanceRecords ?? [];

    const cfgErrors = validatePayrollConfig(effectiveConfig);
    if (Object.keys(cfgErrors).length > 0) {
      return NextResponse.json(
        { error: "Invalid Demo Payroll rate configuration.", fieldErrors: cfgErrors },
        { status: 400 }
      );
    }

    if (monthEntries.some((e) => e.status === "Finalized")) {
      return NextResponse.json(
        {
          error: `Payroll for ${body.month} is already Finalized and locked. Unlock first as HR Admin to recalculate.`,
        },
        { status: 409 }
      );
    }

    const entries: PayrollEntry[] = effectiveEmployees
      .filter((emp) => {
        if (emp.status === "Active") return true;
        if (emp.status === "Exited") {
          return !emp.exitDate || emp.exitDate >= `${body.month}-01`;
        }
        return false;
      })
      .map((emp) => {
        const existing = monthEntries.find((e) => e.employeeId === emp.id);
        const attendanceLop = effectiveAttendance.filter(
          (r) => r.employeeId === emp.id && r.date.startsWith(body.month) && r.status === "A"
        ).length;
        const overrideVal = body.lopOverrides?.[emp.id];
        const lopDays =
          typeof overrideVal === "number" && Number.isFinite(overrideVal)
            ? Math.min(31, Math.max(0, overrideVal))
            : attendanceLop;

        return calculatePayrollEntry({
          employee: emp,
          month: body.month,
          lopDays,
          config: effectiveConfig,
          actorName: auth.session.name,
          existing,
        });
      });

    const auditEntry = createAuditEntry(
      auth.session,
      "PAYROLL_CALCULATE",
      "PayrollRun",
      body.month,
      `Calculated Demo Payroll for ${entries.length} employee(s) for ${body.month}`
    );

    if (useDb) {
      try {
        await savePayrollEntriesDb(entries, auditEntry);
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "Failed to save payroll draft." },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({ entries, auditEntry });
  }

  if (body.action === "finalize") {
    if (monthEntries.length === 0) {
      return NextResponse.json(
        { error: `No payroll entries found for ${body.month}. Calculate payroll first.` },
        { status: 400 }
      );
    }
    const nowIso = new Date().toISOString();
    const finalizedEntries: PayrollEntry[] = monthEntries.map((entry) => ({
      ...entry,
      status: "Finalized",
      finalizedBy: auth.session.name,
      finalizedAt: nowIso,
      updatedAt: nowIso,
      modifiedBy: auth.session.name,
    }));

    const auditEntry = createAuditEntry(
      auth.session,
      "PAYROLL_FINALIZE",
      "PayrollRun",
      body.month,
      `Finalized & locked Demo Payroll for ${body.month} (${finalizedEntries.length} payslips)`
    );

    if (useDb) {
      try {
        await savePayrollEntriesDb(finalizedEntries, auditEntry);
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "Failed to finalize payroll." },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({ entries: finalizedEntries, auditEntry });
  }

  if (body.action === "unlock") {
    if (monthEntries.length === 0) {
      return NextResponse.json(
        { error: `No payroll entries found for ${body.month} to unlock.` },
        { status: 400 }
      );
    }
    const nowIso = new Date().toISOString();
    const unlockedEntries: PayrollEntry[] = monthEntries.map((entry) => ({
      ...entry,
      status: "Draft",
      finalizedBy: undefined,
      finalizedAt: undefined,
      updatedAt: nowIso,
      modifiedBy: auth.session.name,
    }));

    const auditEntry = createAuditEntry(
      auth.session,
      "PAYROLL_UNLOCK",
      "PayrollRun",
      body.month,
      `Unlocked Demo Payroll for ${body.month} back to Draft`
    );

    if (useDb) {
      try {
        await savePayrollEntriesDb(unlockedEntries, auditEntry);
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "Failed to unlock payroll." },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({ entries: unlockedEntries, auditEntry });
  }

  return NextResponse.json({ error: "Unsupported payroll action." }, { status: 400 });
}
