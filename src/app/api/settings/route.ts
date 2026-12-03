import { NextResponse } from "next/server";
import { createAuditEntry, parseJsonBody, requireAuth } from "@/lib/api-guards";
import { saveSettingsDb } from "@/lib/supabase/repository";
import { isSupabaseDbConfigured } from "@/lib/supabase/server";
import { sanitizeTextInput, validatePayrollConfig } from "@/lib/validators";
import type { PayrollConfig, PublicHoliday, WorkingDayPolicy } from "@/types/hrms";

type SettingsBody =
  | {
      kind: "working_policy";
      policy: WorkingDayPolicy;
    }
  | {
      kind: "holidays";
      holidays: PublicHoliday[];
    }
  | {
      kind: "payroll_config";
      config: PayrollConfig;
    };

export async function POST(req: Request) {
  const auth = await requireAuth(["HR_ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  const parsed = await parseJsonBody<SettingsBody>(req);
  if (parsed.errorResponse) return parsed.errorResponse;

  const body = parsed.data;

  if (body.kind === "working_policy") {
    const p = body.policy;
    if (!Array.isArray(p.weeklyOffDays) || p.weeklyOffDays.length === 0) {
      return NextResponse.json(
        { error: "At least one weekly off day must be selected." },
        { status: 400 }
      );
    }
    if (
      !Number.isFinite(p.graceMinutes) ||
      p.graceMinutes < 0 ||
      p.graceMinutes > 120
    ) {
      return NextResponse.json(
        { error: "Late grace period must be between 0 and 120 minutes." },
        { status: 400 }
      );
    }
    const cleanPolicy: WorkingDayPolicy = {
      ...p,
      name: sanitizeTextInput(p.name, 80),
    };
    const auditEntry = createAuditEntry(
      auth.session,
      "POLICY_UPDATE",
      "WorkingDayPolicy",
      cleanPolicy.id,
      `Updated working day policy (${cleanPolicy.name}, grace ${cleanPolicy.graceMinutes}m)`
    );
    if (isSupabaseDbConfigured()) {
      try {
        await saveSettingsDb({ policy: cleanPolicy, auditEntry });
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "Failed to save working policy." },
          { status: 500 }
        );
      }
    }
    return NextResponse.json({ policy: cleanPolicy, auditEntry });
  }

  if (body.kind === "holidays") {
    const uniqueByDate = new Map<string, PublicHoliday>();
    for (const h of body.holidays ?? []) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(h.date) && h.name.trim().length > 0) {
        uniqueByDate.set(h.date, {
          id: h.id,
          date: h.date,
          name: sanitizeTextInput(h.name, 80),
        });
      }
    }
    const cleanHolidays = Array.from(uniqueByDate.values());
    const auditEntry = createAuditEntry(
      auth.session,
      "HOLIDAY_UPDATE",
      "PublicHoliday",
      "calendar",
      `Updated public holiday list (${cleanHolidays.length} holiday(s))`
    );
    if (isSupabaseDbConfigured()) {
      try {
        await saveSettingsDb({ holidays: cleanHolidays, auditEntry });
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "Failed to save public holidays." },
          { status: 500 }
        );
      }
    }
    return NextResponse.json({ holidays: cleanHolidays, auditEntry });
  }

  if (body.kind === "payroll_config") {
    const errors = validatePayrollConfig(body.config);
    if (Object.keys(errors).length > 0) {
      return NextResponse.json(
        { error: "Invalid payroll configuration.", fieldErrors: errors },
        { status: 400 }
      );
    }
    const auditEntry = createAuditEntry(
      auth.session,
      "PAYROLL_CONFIG_UPDATE",
      "PayrollConfig",
      "demo-rates",
      `Updated Demo Payroll statutory rates (PF ${(body.config.pfEmployeeRate * 100).toFixed(1)}%, LOP /${body.config.lopDivisor})`
    );
    if (isSupabaseDbConfigured()) {
      try {
        await saveSettingsDb({ payrollConfig: body.config, auditEntry });
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "Failed to save payroll configuration." },
          { status: 500 }
        );
      }
    }
    return NextResponse.json({ config: body.config, auditEntry });
  }

  return NextResponse.json({ error: "Unsupported settings update." }, { status: 400 });
}
