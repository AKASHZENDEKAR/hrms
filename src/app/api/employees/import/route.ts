import { NextResponse } from "next/server";
import { createAuditEntry, parseJsonBody, requireAuth } from "@/lib/api-guards";
import {
  createOnboardingBundleForEmployee,
  generateDemoPortalPasscode,
} from "@/lib/hrms-engine";
import { importEmployeesInDb, loadFullStateFromDb } from "@/lib/supabase/repository";
import { isSupabaseDbConfigured } from "@/lib/supabase/server";
import {
  type EmployeePayloadInput,
  sanitizeTextInput,
  validateEmployeeInput,
} from "@/lib/validators";
import type {
  Employee,
  InductionTask,
  LeaveEntitlement,
  OnboardingDocument,
} from "@/types/hrms";

interface ImportEmployeesBody {
  rows: EmployeePayloadInput[];
  existingEmployees: Employee[];
}

export async function POST(req: Request) {
  const auth = await requireAuth(["HR_ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  const parsed = await parseJsonBody<ImportEmployeesBody>(req);
  if (parsed.errorResponse) return parsed.errorResponse;

  const { rows = [] } = parsed.data;
  if (!Array.isArray(rows) || rows.length === 0) {
    return NextResponse.json({ error: "No rows provided for import." }, { status: 400 });
  }
  if (rows.length > 200) {
    return NextResponse.json(
      { error: "Demo import limit is 200 rows per batch." },
      { status: 400 }
    );
  }

  const useDb = isSupabaseDbConfigured();
  let existingEmployees: Employee[] = parsed.data.existingEmployees ?? [];
  if (useDb) {
    try {
      existingEmployees = (await loadFullStateFromDb()).employees;
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Database read failed." },
        { status: 500 }
      );
    }
  }
  const cumulative = [...existingEmployees];
  const imported: Employee[] = [];
  const onboardingDocs: OnboardingDocument[] = [];
  const inductionTasks: InductionTask[] = [];
  const leaveEntitlements: LeaveEntitlement[] = [];
  const rowErrors: Array<{ rowNumber: number; errors: Record<string, string> }> = [];
  const nowIso = new Date().toISOString();

  rows.forEach((raw, idx) => {
    const clean: EmployeePayloadInput = {
      ...raw,
      employeeCode: sanitizeTextInput(String(raw.employeeCode ?? ""), 30),
      name: sanitizeTextInput(String(raw.name ?? ""), 80),
      designation: sanitizeTextInput(String(raw.designation ?? ""), 80),
      email: sanitizeTextInput(String(raw.email ?? ""), 100).toLowerCase(),
      phone: sanitizeTextInput(String(raw.phone ?? ""), 30),
      basic: Number(raw.basic ?? 0),
      hra: Number(raw.hra ?? 0),
      otherAllowances: Number(raw.otherAllowances ?? 0),
    };

    const errs = validateEmployeeInput(clean, cumulative);
    if (Object.keys(errs).length > 0) {
      rowErrors.push({ rowNumber: idx + 1, errors: errs });
      return;
    }

    const id = `emp-imp-${Date.now().toString(36)}-${idx + 1}`;
    const suffix = String(1200 + idx).slice(-4);
    const emp: Employee = {
      id,
      employeeCode: clean.employeeCode,
      name: clean.name.includes("DEMO") ? clean.name : `${clean.name} (DEMO)`,
      gender: clean.gender || "Prefer not to say",
      designation: clean.designation,
      departmentId: clean.departmentId,
      joiningDate: clean.joiningDate,
      exitDate: clean.exitDate || undefined,
      email: clean.email,
      phone: clean.phone,
      employmentType: clean.employmentType || "Full-Time",
      status: clean.status || "Active",
      aadhaarMasked: `XXXX XXXX ${suffix}`,
      panMasked: `DEMOXX${suffix}M`,
      bankAccountMasked: `XXXX-XXXX-${suffix}`,
      demoPortalPasscode: generateDemoPortalPasscode(clean.employeeCode),
      salaryStructure: {
        basic: Math.round(clean.basic),
        hra: Math.round(clean.hra),
        otherAllowances: Math.round(clean.otherAllowances),
      },
      isDemoRecord: true,
      createdAt: nowIso,
      updatedAt: nowIso,
      modifiedBy: auth.session.name,
    };

    cumulative.push(emp);
    imported.push(emp);

    const bundle = createOnboardingBundleForEmployee(emp.id, auth.session.name);
    onboardingDocs.push(...bundle.docs);
    inductionTasks.push(...bundle.tasks);
    leaveEntitlements.push({
      employeeId: emp.id,
      Casual: 5,
      Sick: 8,
      Earned: 15,
    });
  });

  if (rowErrors.length > 0 && imported.length === 0) {
    return NextResponse.json(
      {
        error: "All rows failed validation. Please fix highlighted errors.",
        rowErrors,
      },
      { status: 400 }
    );
  }

  const auditEntry = createAuditEntry(
    auth.session,
    "EMPLOYEE_IMPORT",
    "Employee",
    "bulk-import",
    `Imported ${imported.length} employee record(s) (${rowErrors.length} skipped)`
  );

  if (useDb) {
    try {
      await importEmployeesInDb({
        employees: imported,
        onboardingDocs,
        inductionTasks,
        leaveEntitlements,
        auditEntry,
      });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Database import failed." },
        { status: 409 }
      );
    }
  }

  return NextResponse.json(
    {
      imported,
      onboardingDocs,
      inductionTasks,
      leaveEntitlements,
      rowErrors,
      auditEntry,
    },
    { status: 201 }
  );
}
