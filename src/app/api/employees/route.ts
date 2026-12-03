import { NextResponse } from "next/server";
import { createAuditEntry, parseJsonBody, requireAuth } from "@/lib/api-guards";
import {
  createOnboardingBundleForEmployee,
  generateDemoPortalPasscode,
} from "@/lib/hrms-engine";
import {
  createEmployeeInDb,
  deleteEmployeesInDb,
  loadFullStateFromDb,
  scopeWorkspaceForSession,
} from "@/lib/supabase/repository";
import { isSupabaseDbConfigured } from "@/lib/supabase/server";
import {
  type EmployeePayloadInput,
  sanitizeTextInput,
  validateEmployeeInput,
} from "@/lib/validators";
import type { Employee, LeaveEntitlement } from "@/types/hrms";

interface CreateEmployeeBody {
  input: EmployeePayloadInput;
  existingEmployees: Employee[];
}

interface BulkDeleteBody {
  ids: string[];
}

export async function GET() {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  if (!isSupabaseDbConfigured()) {
    return NextResponse.json({ employees: [], storage: "local_fallback" });
  }
  try {
    const full = await loadFullStateFromDb();
    const scoped = scopeWorkspaceForSession(full, auth.session);
    return NextResponse.json({ employees: scoped.employees, storage: "supabase" });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load employees." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const auth = await requireAuth(["HR_ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  const parsed = await parseJsonBody<CreateEmployeeBody>(req);
  if (parsed.errorResponse) return parsed.errorResponse;

  const { input } = parsed.data;
  if (!input) {
    return NextResponse.json({ error: "Employee input payload is required." }, { status: 400 });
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

  const sanitizedInput: EmployeePayloadInput = {
    ...input,
    employeeCode: sanitizeTextInput(input.employeeCode, 30),
    name: sanitizeTextInput(input.name, 80),
    designation: sanitizeTextInput(input.designation, 80),
    email: sanitizeTextInput(input.email, 100).toLowerCase(),
    phone: sanitizeTextInput(input.phone, 30),
    basic: Number(input.basic),
    hra: Number(input.hra),
    otherAllowances: Number(input.otherAllowances),
  };

  const errors = validateEmployeeInput(sanitizedInput, existingEmployees);
  if (Object.keys(errors).length > 0) {
    return NextResponse.json(
      { error: "Validation failed.", fieldErrors: errors },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();
  const id = `emp-${Date.now().toString(36)}`;
  const suffixDigits = String(Math.floor(1000 + Math.random() * 9000));

  const employee: Employee = {
    id,
    employeeCode: sanitizedInput.employeeCode,
    name: sanitizedInput.name.includes("DEMO")
      ? sanitizedInput.name
      : `${sanitizedInput.name} (DEMO)`,
    gender: sanitizedInput.gender,
    designation: sanitizedInput.designation,
    departmentId: sanitizedInput.departmentId,
    joiningDate: sanitizedInput.joiningDate,
    exitDate: sanitizedInput.exitDate || undefined,
    email: sanitizedInput.email,
    phone: sanitizedInput.phone,
    employmentType: sanitizedInput.employmentType,
    status: sanitizedInput.status,
    aadhaarMasked: `XXXX XXXX ${suffixDigits}`,
    panMasked: `DEMOXX${suffixDigits}Z`,
    bankAccountMasked: `XXXX-XXXX-${suffixDigits}`,
    demoPortalPasscode: generateDemoPortalPasscode(sanitizedInput.employeeCode),
    salaryStructure: {
      basic: Math.round(sanitizedInput.basic),
      hra: Math.round(sanitizedInput.hra),
      otherAllowances: Math.round(sanitizedInput.otherAllowances),
    },
    isDemoRecord: true,
    createdAt: nowIso,
    updatedAt: nowIso,
    modifiedBy: auth.session.name,
  };

  const onboarding = createOnboardingBundleForEmployee(employee.id, auth.session.name);
  const leaveEntitlement: LeaveEntitlement = {
    employeeId: employee.id,
    Casual: 5,
    Sick: 8,
    Earned: 15,
  };

  const auditEntry = createAuditEntry(
    auth.session,
    "EMPLOYEE_CREATE",
    "Employee",
    employee.id,
    `Created demo employee ${employee.employeeCode} (${employee.name})`
  );

  if (useDb) {
    try {
      await createEmployeeInDb({
        employee,
        onboardingDocs: onboarding.docs,
        inductionTasks: onboarding.tasks,
        leaveEntitlement,
        auditEntry,
      });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Database insert failed." },
        { status: 409 }
      );
    }
  }

  return NextResponse.json(
    {
      employee,
      onboardingDocs: onboarding.docs,
      inductionTasks: onboarding.tasks,
      leaveEntitlement,
      auditEntry,
      storage: useDb ? "supabase" : "local_fallback",
    },
    { status: 201 }
  );
}

export async function DELETE(req: Request) {
  const auth = await requireAuth(["HR_ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  const parsed = await parseJsonBody<BulkDeleteBody>(req);
  if (parsed.errorResponse) return parsed.errorResponse;

  const ids = Array.isArray(parsed.data.ids) ? parsed.data.ids.filter(Boolean) : [];
  if (ids.length === 0) {
    return NextResponse.json({ error: "No employee IDs specified." }, { status: 400 });
  }
  if (ids.includes(auth.session.employeeId)) {
    return NextResponse.json(
      { error: "Cannot delete the currently signed-in HR Admin profile." },
      { status: 400 }
    );
  }

  const auditEntry = createAuditEntry(
    auth.session,
    "EMPLOYEE_BULK_DELETE",
    "Employee",
    ids.join(","),
    `Deleted ${ids.length} demo employee record(s)`
  );

  if (isSupabaseDbConfigured()) {
    try {
      await deleteEmployeesInDb(ids, auditEntry);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Database delete failed." },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({ deletedIds: ids, auditEntry });
}
