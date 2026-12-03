import { NextResponse } from "next/server";
import { createAuditEntry, parseJsonBody, requireAuth } from "@/lib/api-guards";
import { canViewOrActOnEmployee } from "@/lib/auth";
import {
  loadFullStateFromDb,
  scopeWorkspaceForSession,
  updateOnboardingChecklistInDb,
} from "@/lib/supabase/repository";
import { isSupabaseDbConfigured } from "@/lib/supabase/server";
import { sanitizeTextInput } from "@/lib/validators";
import type { Employee, OnboardingDocument } from "@/types/hrms";

type OnboardingBody =
  | {
      kind: "document";
      docId: string;
      status: OnboardingDocument["status"];
      fileName?: string;
      employee: Pick<Employee, "id" | "name" | "departmentId">;
    }
  | {
      kind: "induction";
      taskId: string;
      completed: boolean;
      taskTitle: string;
      employee: Pick<Employee, "id" | "name" | "departmentId">;
    };

export async function GET() {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;
  if (!isSupabaseDbConfigured()) {
    return NextResponse.json({ docs: [], tasks: [], storage: "local_fallback" });
  }
  try {
    const full = await loadFullStateFromDb();
    const scoped = scopeWorkspaceForSession(full, auth.session);
    return NextResponse.json({
      docs: scoped.onboardingDocs,
      tasks: scoped.inductionTasks,
      storage: "supabase",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load onboarding checklists." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  const parsed = await parseJsonBody<OnboardingBody>(req);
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

  if (!targetEmp || typeof targetEmp.id !== "string") {
    return NextResponse.json({ error: "Valid employee record not found." }, { status: 404 });
  }
  if (!canViewOrActOnEmployee(auth.session, targetEmp)) {
    return NextResponse.json(
      { error: "Forbidden: You cannot modify onboarding tasks for this employee." },
      { status: 403 }
    );
  }
  if (auth.session.role === "MANAGER") {
    return NextResponse.json(
      { error: "Forbidden: Managers have read-only visibility into department onboarding." },
      { status: 403 }
    );
  }

  if (body.kind === "document") {
    if (
      body.status !== "Pending" &&
      body.status !== "Received" &&
      body.status !== "Verified"
    ) {
      return NextResponse.json({ error: "Invalid onboarding document status." }, { status: 400 });
    }
    if (
      typeof body.docId !== "string" ||
      !body.docId.startsWith(`onb-${targetEmp.id}-`)
    ) {
      return NextResponse.json(
        { error: "Forbidden: Document does not belong to this employee." },
        { status: 403 }
      );
    }
    const currentDoc = dbState
      ? dbState.onboardingDocs.find(
          (d) => d.id === body.docId && d.employeeId === targetEmp.id
        )
      : undefined;
    if (currentDoc?.status === "Verified" && auth.session.role !== "HR_ADMIN") {
      return NextResponse.json(
        { error: "Forbidden: Only HR Admin can modify an already-Verified document." },
        { status: 403 }
      );
    }
    if (body.status === "Verified" && auth.session.role !== "HR_ADMIN") {
      return NextResponse.json(
        { error: "Forbidden: Only HR Admin can mark onboarding documents as Verified." },
        { status: 403 }
      );
    }
    const nowIso = new Date().toISOString();
    const cleanFileName = body.fileName ? sanitizeTextInput(body.fileName, 120) : undefined;
    const resolvedFileName =
      body.status === "Pending" ? undefined : (cleanFileName ?? currentDoc?.fileName);
    const auditEntry = createAuditEntry(
      auth.session,
      "ONBOARDING_DOC_UPDATE",
      "OnboardingDocument",
      body.docId,
      `Marked document ${body.docId} for ${targetEmp.name} as ${body.status}`
    );

    if (useDb) {
      try {
        await updateOnboardingChecklistInDb({
          employeeId: targetEmp.id,
          actorName: auth.session.name,
          kind: "document",
          itemId: body.docId,
          docStatus: body.status,
          fileName: resolvedFileName,
          updatedAt: nowIso,
          auditEntry,
        });
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "Failed to update onboarding document." },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({
      docId: body.docId,
      status: body.status,
      fileName: resolvedFileName,
      updatedAt: nowIso,
      modifiedBy: auth.session.name,
      auditEntry,
    });
  }

  if (body.kind === "induction") {
    if (
      typeof body.taskId !== "string" ||
      !body.taskId.startsWith(`ind-${targetEmp.id}-`)
    ) {
      return NextResponse.json(
        { error: "Forbidden: Induction task does not belong to this employee." },
        { status: 403 }
      );
    }
    const nowIso = new Date().toISOString();
    const auditEntry = createAuditEntry(
      auth.session,
      "INDUCTION_TASK_TOGGLE",
      "InductionTask",
      body.taskId,
      `${body.completed ? "Completed" : "Reopened"} induction task "${body.taskTitle}" for ${targetEmp.name}`
    );

    if (useDb) {
      try {
        await updateOnboardingChecklistInDb({
          employeeId: targetEmp.id,
          actorName: auth.session.name,
          kind: "induction",
          itemId: body.taskId,
          completed: Boolean(body.completed),
          updatedAt: nowIso,
          auditEntry,
        });
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "Failed to update induction task." },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({
      taskId: body.taskId,
      completed: Boolean(body.completed),
      completedAt: body.completed ? nowIso : undefined,
      modifiedBy: auth.session.name,
      auditEntry,
    });
  }

  return NextResponse.json({ error: "Invalid onboarding update request." }, { status: 400 });
}
