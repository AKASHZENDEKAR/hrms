"use client";

import React, { useState } from "react";
import { Award, Download, Save, ShieldCheck } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useHrms } from "@/context/HrmsContext";
import { downloadCsvFile } from "@/lib/export";

const RBAC_MATRIX = [
  {
    capability: "Employee CRUD & CSV/XLSX Import",
    admin: "Full Access",
    manager: "Read Dept Roster (Salary Masked)",
    employee: "Self Profile Only",
  },
  {
    capability: "Attendance Marking & Check-In/Out",
    admin: "Full Register + Policy",
    manager: "Dept Register + Team Check-In",
    employee: "Self Check-In/Out Only",
  },
  {
    capability: "Leave Workflow Approval",
    admin: "Approve/Reject All",
    manager: "Approve/Reject Dept Subordinates",
    employee: "Apply / Cancel Own",
  },
  {
    capability: "Payroll Processing & Finalization",
    admin: "Calculate, Configure Rates, Finalize",
    manager: "Restricted (No Salary Access)",
    employee: "View & Print Own Demo Payslip",
  },
  {
    capability: "Onboarding Verification & System Settings",
    admin: "Full Verification & Settings",
    manager: "View Dept Onboarding",
    employee: "Own Induction Tasks",
  },
];

export function EvaluationView() {
  const { sessionUser, state, visibleEmployees, updateEvaluation, notify, actionLoading } =
    useHrms();
  const canGrade = sessionUser?.role === "HR_ADMIN" || sessionUser?.role === "MANAGER";

  const scopedAuditLogs = React.useMemo(() => {
    if (sessionUser?.role === "HR_ADMIN") return state.auditLogs;
    const visibleIds = new Set(visibleEmployees.map((e) => e.id));
    return state.auditLogs.filter(
      (log) =>
        log.actorId === sessionUser?.employeeId || visibleIds.has(log.entityId)
    );
  }, [sessionUser?.employeeId, sessionUser?.role, state.auditLogs, visibleEmployees]);

  const [drafts, setDrafts] = useState<
    Record<string, { response: string; reviewerScore: number; reviewerNotes: string }>
  >({});

  const getDraft = (item: (typeof state.evaluations)[number]) =>
    drafts[item.id] ?? {
      response: item.response,
      reviewerScore: item.reviewerScore,
      reviewerNotes: item.reviewerNotes,
    };

  const totalScore = state.evaluations.reduce((a, e) => a + e.reviewerScore, 0);
  const maxTotal = state.evaluations.reduce((a, e) => a + e.maxScore, 0);

  const handleSaveItem = async (item: (typeof state.evaluations)[number]) => {
    const d = getDraft(item);
    await updateEvaluation({
      id: item.id,
      response: d.response,
      reviewerScore: canGrade ? d.reviewerScore : undefined,
      reviewerNotes: canGrade ? d.reviewerNotes : undefined,
      maxScore: item.maxScore,
    });
  };

  const exportEvaluation = () => {
    downloadCsvFile(
      "hrms-candidate-assessment.csv",
      ["Category", "Prompt", "Candidate Response", "Score", "Max", "Reviewer Notes", "Updated By"],
      state.evaluations.map((e) => [
        e.category,
        e.prompt,
        e.response,
        e.reviewerScore,
        e.maxScore,
        e.reviewerNotes,
        e.modifiedBy,
      ])
    );
    notify("Assessment rubric exported to CSV", "success");
  };

  return (
    <div className="space-y-6">
      {/* Evaluation Workspace Header */}
      <div className="saas-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-teal-600" />
            <h2 className="text-base font-semibold">
              Candidate Assessment & Evaluation Workspace
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Record practical HR & engineering responses for review. Total Score:{" "}
            <strong className="text-teal-700 dark:text-teal-400">
              {totalScore} / {maxTotal}
            </strong>
          </p>
        </div>

        <button
          type="button"
          onClick={exportEvaluation}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          <Download className="h-4 w-4" />
          Export Assessment CSV
        </button>
      </div>

      {/* Prompt Cards */}
      <div className="space-y-4">
        {state.evaluations.map((item) => {
          const d = getDraft(item);
          return (
            <div
              key={item.id}
              className="saas-card rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge label={item.category} tone="teal" />
                <span className="text-xs font-semibold tabular-nums">
                  Score: {item.reviewerScore} / {item.maxScore}
                </span>
              </div>
              <h3 className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                {item.prompt}
              </h3>

              <div className="mt-3 space-y-3 text-xs">
                <div>
                  <label
                    htmlFor={`eval-resp-${item.id}`}
                    className="block font-medium text-slate-600 dark:text-slate-300"
                  >
                    Candidate / System Architecture Response
                  </label>
                  <textarea
                    id={`eval-resp-${item.id}`}
                    rows={3}
                    value={d.response}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [item.id]: { ...d, response: e.target.value },
                      }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-4">
                  <div>
                    <label
                      htmlFor={`eval-score-${item.id}`}
                      className="block font-medium text-slate-600 dark:text-slate-300"
                    >
                      Reviewer Score (0–{item.maxScore})
                    </label>
                    <input
                      id={`eval-score-${item.id}`}
                      type="number"
                      min={0}
                      max={item.maxScore}
                      disabled={!canGrade}
                      value={d.reviewerScore}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const parsed = raw === "" ? 0 : Number(raw);
                        if (!Number.isFinite(parsed)) return;
                        const clamped = Math.min(item.maxScore, Math.max(0, parsed));
                        setDrafts((prev) => ({
                          ...prev,
                          [item.id]: {
                            ...(prev[item.id] ?? {
                              response: item.response,
                              reviewerScore: item.reviewerScore,
                              reviewerNotes: item.reviewerNotes,
                            }),
                            reviewerScore: clamped,
                          },
                        }));
                      }}
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950 disabled:opacity-60"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label
                      htmlFor={`eval-notes-${item.id}`}
                      className="block font-medium text-slate-600 dark:text-slate-300"
                    >
                      Reviewer Notes {canGrade ? "" : "(Read-only for Employee)"}
                    </label>
                    <input
                      id={`eval-notes-${item.id}`}
                      type="text"
                      disabled={!canGrade}
                      value={d.reviewerNotes}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [item.id]: { ...d, reviewerNotes: e.target.value },
                        }))
                      }
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950 disabled:opacity-60"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-slate-400">
                    Last saved by {item.modifiedBy}
                  </span>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => handleSaveItem(item)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#064e3b] via-[#0f766e] to-[#0d9488] px-3.5 py-2 font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save Evaluation
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* RBAC Matrix & Audit Log */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="saas-card overflow-hidden rounded-2xl border border-slate-200/80 bg-white lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
            <ShieldCheck className="h-4 w-4 text-teal-600" />
            <h3 className="text-sm font-semibold">RBAC Least-Privilege Matrix</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Module / Action</th>
                  <th className="px-4 py-2.5 font-semibold">HR Admin</th>
                  <th className="px-4 py-2.5 font-semibold">Manager</th>
                  <th className="px-4 py-2.5 font-semibold">Employee</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {RBAC_MATRIX.map((row) => (
                  <tr key={row.capability}>
                    <td className="px-4 py-2.5 font-medium">{row.capability}</td>
                    <td className="px-4 py-2.5 text-emerald-700 dark:text-emerald-400">
                      {row.admin}
                    </td>
                    <td className="px-4 py-2.5 text-teal-700 dark:text-teal-400">
                      {row.manager}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400">
                      {row.employee}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
            <h3 className="text-sm font-semibold">Live Audit Log ({scopedAuditLogs.length})</h3>
          </div>
          <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto px-4 dark:divide-slate-800">
            {scopedAuditLogs.slice(0, 20).map((log) => (
              <div key={log.id} className="py-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{log.action}</span>
                  <span className="tabular-nums text-[10px] text-slate-400">
                    {log.timestamp.slice(0, 19).replace("T", " ")}
                  </span>
                </div>
                <p className="mt-0.5 text-slate-600 dark:text-slate-300">{log.summary}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
