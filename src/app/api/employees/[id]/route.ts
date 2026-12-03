import { NextResponse } from "next/server";
import { createAuditEntry, parseJsonBody, requireAuth } from "@/lib/api-guards";
import { generateDemoPortalPasscode } from "@/lib/hrms-engine";
import {
  deleteEmployeesInDb,
  loadFullStateFromDb,
  updateEmployeeInDb,
} from "@/lib/supabase/repository";
import { isSupabaseDbConfigured } from "@/lib/supabase/server";
import {
  type EmployeePayloadInput,
  sanitizeTextInput,
  validateEmployeeInput,
} from "@/lib/validators";
import type { Employee } from "@/types/hrms";

interface UpdateEmployeeBody {
  input: EmployeePayloadInput;
  existingEmployees: Employee[];
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(["HR_ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const parsed = await parseJsonBody<UpdateEmployeeBody>(req);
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
  const current = existingEmployees.find((e) => e.id === id);
  if (!current) {
    return NextResponse.json({ error: "Employee record not found." }, { status: 404 });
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

  const errors = validateEmployeeInput(sanitizedInput, existingEmployees, id);
  if (Object.keys(errors).length > 0) {
    return NextResponse.json(
      { error: "Validation failed.", fieldErrors: errors },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();
  const updated: Employee = {
    ...current,
    employeeCode: sanitizedInput.employeeCode,
    name: sanitizedInput.name,
    gender: sanitizedInput.gender,
    designation: sanitizedInput.designation,
    departmentId: sanitizedInput.departmentId,
    joiningDate: sanitizedInput.joiningDate,
    exitDate: sanitizedInput.exitDate || undefined,
    email: sanitizedInput.email,
    phone: sanitizedInput.phone,
    employmentType: sanitizedInput.employmentType,
    status: sanitizedInput.status,
    bankAccountMasked: current.bankAccountMasked,
    demoPortalPasscode:
      sanitizedInput.employeeCode.toLowerCase() !== current.employeeCode.toLowerCase()
        ? generateDemoPortalPasscode(sanitizedInput.employeeCode)
        : current.demoPortalPasscode,
    salaryStructure: {
      basic: Math.round(sanitizedInput.basic),
      hra: Math.round(sanitizedInput.hra),
      otherAllowances: Math.round(sanitizedInput.otherAllowances),
    },
    updatedAt: nowIso,
    modifiedBy: auth.session.name,
  };

  const auditEntry = createAuditEntry(
    auth.session,
    "EMPLOYEE_UPDATE",
    "Employee",
    id,
    `Updated profile for ${updated.employeeCode} (${updated.name})`
  );

  if (useDb) {
    try {
      await updateEmployeeInDb(updated, auditEntry);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Database update failed." },
        { status: 409 }
      );
    }
  }

  return NextResponse.json({ employee: updated, auditEntry });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(["HR_ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  if (id === auth.session.employeeId) {
    return NextResponse.json(
      { error: "You cannot delete your own active HR Admin account." },
      { status: 400 }
    );
  }

  const auditEntry = createAuditEntry(
    auth.session,
    "EMPLOYEE_DELETE",
    "Employee",
    id,
    `Deleted demo employee record (${id})`
  );

  if (isSupabaseDbConfigured()) {
    try {
      await deleteEmployeesInDb([id], auditEntry);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Database delete failed." },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({ deletedId: id, auditEntry });
}
