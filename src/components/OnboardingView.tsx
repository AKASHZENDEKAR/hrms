"use client";

import React, { useMemo, useState } from "react";
import { ClipboardList, Copy, FileCheck, Key, Mail, Square, SquareCheck, UserPlus } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useHrms } from "@/context/HrmsContext";
import type { OnboardingDocument } from "@/types/hrms";

export function OnboardingView() {
  const {
    sessionUser,
    state,
    visibleEmployees,
    updateOnboardingDoc,
    toggleInductionTask,
    sendMockWelcomeEmails,
    notify,
    actionLoading,
  } = useHrms();

  const isAdmin = sessionUser?.role === "HR_ADMIN";
  const isManager = sessionUser?.role === "MANAGER";
  const [subTab, setSubTab] = useState<"documents" | "induction">("documents");

  const onboardedEmployees = useMemo(() => {
    const idsWithItems = new Set([
      ...state.onboardingDocs.map((d) => d.employeeId),
      ...state.inductionTasks.map((t) => t.employeeId),
    ]);
    return visibleEmployees.filter((e) => idsWithItems.has(e.id));
  }, [state.inductionTasks, state.onboardingDocs, visibleEmployees]);

  const [selectedEmpId, setSelectedEmpId] = useState(
    () => onboardedEmployees[0]?.id ?? visibleEmployees[0]?.id ?? ""
  );

  const activeEmployee =
    onboardedEmployees.find((e) => e.id === selectedEmpId) ?? onboardedEmployees[0];

  const empDocs = useMemo(
    () => state.onboardingDocs.filter((d) => d.employeeId === activeEmployee?.id),
    [activeEmployee?.id, state.onboardingDocs]
  );

  const empTasks = useMemo(
    () => state.inductionTasks.filter((t) => t.employeeId === activeEmployee?.id),
    [activeEmployee?.id, state.inductionTasks]
  );

  const docProgress = useMemo(() => {
    if (empDocs.length === 0) return 0;
    const done = empDocs.filter((d) => d.status !== "Pending").length;
    return Math.round((done / empDocs.length) * 100);
  }, [empDocs]);

  const inductionProgress = useMemo(() => {
    if (empTasks.length === 0) return 0;
    const done = empTasks.filter((t) => t.completed).length;
    return Math.round((done / empTasks.length) * 100);
  }, [empTasks]);

  const overallCompletionStatus = useMemo(() => {
    if (empDocs.length === 0 && empTasks.length === 0) return "Not Started";
    const docsComplete = empDocs.length > 0 && docProgress === 100;
    const tasksComplete = empTasks.length === 0 || inductionProgress === 100;
    if (docsComplete && tasksComplete) return "Completed";
    if (docProgress > 0 || inductionProgress > 0) return "In Progress";
    return "Not Started";
  }, [docProgress, empDocs.length, empTasks.length, inductionProgress]);

  return (
    <div className="space-y-5">
      {/* Sub-navigation & Employee selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab("documents")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              subTab === "documents"
                ? "bg-gradient-to-r from-[#064e3b] to-[#0d9488] text-white shadow-sm"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            }`}
          >
            <FileCheck className="h-4 w-4" />
            Onboarding Documents
          </button>
          <button
            type="button"
            onClick={() => setSubTab("induction")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              subTab === "induction"
                ? "bg-gradient-to-r from-[#064e3b] to-[#0d9488] text-white shadow-sm"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            Employee Induction Checklist
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge
            label={`Onboarding: ${overallCompletionStatus}`}
            tone={
              overallCompletionStatus === "Completed"
                ? "green"
                : overallCompletionStatus === "In Progress"
                  ? "teal"
                  : "amber"
            }
          />
          <label htmlFor="onb-emp-select" className="text-xs font-medium text-slate-500">
            New Hire:
          </label>
          <select
            id="onb-emp-select"
            value={activeEmployee?.id ?? ""}
            onChange={(e) => setSelectedEmpId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
          >
            {onboardedEmployees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name} ({emp.employeeCode})
              </option>
            ))}
          </select>
        </div>
      </div>

      {!activeEmployee ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          No active onboarding checklists found for your current RBAC scope. Add a new employee
          in Employees to auto-generate an onboarding bundle.
        </div>
      ) : (
        <>
          {(isAdmin || activeEmployee.id === sessionUser?.employeeId) && (
            <div className="saas-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-teal-200 bg-teal-50/70 p-4 text-xs dark:border-teal-900/60 dark:bg-teal-950/30">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white">
                  <Key className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-semibold text-teal-950 dark:text-teal-100">
                    Self-Service Portal Credentials (Demo) — {activeEmployee.name}
                  </p>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                    Login Email:{" "}
                    <code className="rounded bg-white px-1.5 py-0.5 font-mono font-semibold dark:bg-slate-900">
                      {activeEmployee.email}
                    </code>{" "}
                    · Demo Passcode:{" "}
                    <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                      {activeEmployee.demoPortalPasscode ?? "DEMO-EMP-2026"}
                    </code>
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const txt = `Email: ${activeEmployee.email} | Passcode: ${activeEmployee.demoPortalPasscode ?? "DEMO-EMP-2026"}`;
                    try {
                      await navigator.clipboard.writeText(txt);
                    } catch {
                      // clipboard fallback handled by toast
                    }
                    notify("Credentials copied", "success", txt);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-teal-300 bg-white px-3 py-1.5 font-semibold text-teal-900 hover:bg-teal-100 dark:border-teal-800 dark:bg-slate-900 dark:text-teal-200 dark:hover:bg-teal-950"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy Login
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => sendMockWelcomeEmails([activeEmployee.id])}
                    className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#064e3b] to-[#0d9488] px-3 py-1.5 font-semibold text-white shadow-xs"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Send Demo Welcome Email
                  </button>
                )}
              </div>
            </div>
          )}

          {subTab === "documents" ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <UserPlus className="h-4 w-4 text-teal-600" />
                Document Verification — {activeEmployee.name}
              </h2>
              <p className="text-xs text-slate-500">
                Joining Date: {activeEmployee.joiningDate} · {docProgress}% documents submitted/verified
              </p>
            </div>
            <div className="h-2.5 w-44 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-teal-500 transition-all"
                style={{ width: `${docProgress}%` }}
              />
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {empDocs.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">{doc.docType}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {doc.fileName ? `Mock file: ${doc.fileName}` : "Awaiting demo upload"}
                    </p>
                  </div>
                  <StatusBadge label={doc.status} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] dark:border-slate-800">
                  <span className="text-slate-400">Updated by {doc.modifiedBy}</span>
                  <div className="flex gap-1.5">
                    {(["Pending", "Received", "Verified"] as OnboardingDocument["status"][]).map(
                      (st) => {
                        const disabled =
                          actionLoading ||
                          isManager ||
                          doc.status === st ||
                          (doc.status === "Verified" && !isAdmin) ||
                          (st === "Verified" && !isAdmin);
                        return (
                          <button
                            key={st}
                            type="button"
                            disabled={disabled}
                            onClick={() =>
                              updateOnboardingDoc({
                                docId: doc.id,
                                employee: activeEmployee,
                                status: st,
                                fileName:
                                  st === "Pending"
                                    ? undefined
                                    : doc.fileName ??
                                      `${activeEmployee.employeeCode}_${doc.docType
                                        .toLowerCase()
                                        .replace(/[^a-z0-9]+/g, "_")}_demo.pdf`,
                              })
                            }
                            className={`rounded-lg px-2.5 py-1 font-medium transition ${
                              doc.status === st
                                ? "bg-teal-700 text-white"
                                : "border border-slate-200 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                            }`}
                          >
                            {st}
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">
                Induction Tasks — {activeEmployee.name}
              </h2>
              <p className="text-xs text-slate-500">
                Orientation & training workflow ({inductionProgress}% complete). Demonstration only — does not affect payroll.
              </p>
            </div>
            <StatusBadge
              label={`${empTasks.filter((t) => t.completed).length}/${empTasks.length} Done`}
              tone={inductionProgress === 100 ? "green" : "amber"}
            />
          </div>

          <div className="space-y-2.5">
            {empTasks.map((task) => (
              <button
                key={task.id}
                type="button"
                disabled={actionLoading || isManager}
                onClick={() => toggleInductionTask({ task, employee: activeEmployee })}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 p-4 text-left transition hover:bg-slate-50 disabled:cursor-default disabled:opacity-80 dark:border-slate-800 dark:hover:bg-slate-800/40"
              >
                <div className="flex items-center gap-3">
                  {task.completed ? (
                    <SquareCheck className="h-5 w-5 shrink-0 text-emerald-600" />
                  ) : (
                    <Square className="h-5 w-5 shrink-0 text-slate-400" />
                  )}
                  <div>
                    <p
                      className={`text-sm font-medium ${
                        task.completed ? "line-through opacity-70" : ""
                      }`}
                    >
                      {task.taskTitle}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Category: {task.category} · Last updated by {task.modifiedBy}
                    </p>
                  </div>
                </div>
                <StatusBadge
                  label={task.completed ? "Completed" : "Pending"}
                  tone={task.completed ? "green" : "amber"}
                />
              </button>
            ))}
          </div>
        </div>
          )}
        </>
      )}
    </div>
  );
}
