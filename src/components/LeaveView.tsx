"use client";

import React, { useMemo, useState } from "react";
import {
  CalendarClock,
  Check,
  Download,
  FileSpreadsheet,
  Plus,
  Printer,
  X,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useHrms } from "@/context/HrmsContext";
import { downloadCsvFile, downloadXlsxFile } from "@/lib/export";
import {
  calculateLeaveBusinessDays,
  formatIsoMonthLabel,
  getEmployeeLeaveBalances,
  getMonthDates,
  getPublicHoliday,
  isWeeklyOff,
} from "@/lib/hrms-engine";
import { DEMO_ACTIVE_MONTH } from "@/lib/seed-data";
import { validateLeaveInput } from "@/lib/validators";
import type { LeaveStatus, LeaveType } from "@/types/hrms";

export function LeaveView() {
  const {
    sessionUser,
    state,
    visibleEmployees,
    applyLeave,
    transitionLeave,
    confirm,
    notify,
    actionLoading,
  } = useHrms();

  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [summaryMonth, setSummaryMonth] = useState(DEMO_ACTIVE_MONTH);
  const [applyOpen, setApplyOpen] = useState(false);

  // Form state
  const [empId, setEmpId] = useState(
    () => sessionUser?.employeeId ?? visibleEmployees[0]?.id ?? "emp-003"
  );
  const [leaveType, setLeaveType] = useState<LeaveType>("Casual");
  const [startDate, setStartDate] = useState("2026-12-10");
  const [endDate, setEndDate] = useState("2026-12-11");
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [reason, setReason] = useState("");
  const [submitAs, setSubmitAs] = useState<"Pending" | "Draft">("Pending");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const empMap = useMemo(
    () => new Map(state.employees.map((e) => [e.id, e])),
    [state.employees]
  );

  const visibleIds = useMemo(
    () => new Set(visibleEmployees.map((e) => e.id)),
    [visibleEmployees]
  );

  const scopedRequests = useMemo(() => {
    return state.leaveRequests.filter((r) => {
      if (!visibleIds.has(r.employeeId)) return false;
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      return true;
    });
  }, [state.leaveRequests, statusFilter, visibleIds]);

  const liveBusinessCalc = useMemo(
    () =>
      calculateLeaveBusinessDays({
        startDate,
        endDate,
        isHalfDay,
        policy: state.workingDayPolicy,
        holidays: state.publicHolidays,
      }),
    [endDate, isHalfDay, startDate, state.publicHolidays, state.workingDayPolicy]
  );

  const selectedApplicantBalances = useMemo(
    () =>
      getEmployeeLeaveBalances(
        empId,
        state.leaveEntitlements,
        state.leaveRequests
      ),
    [empId, state.leaveEntitlements, state.leaveRequests]
  );

  const selectedTypeAvailable =
    selectedApplicantBalances.find((b) => b.leaveType === leaveType)?.available ?? 0;

  const monthlySummaryRows = useMemo(() => {
    return visibleEmployees.map((emp) => {
      const balances = getEmployeeLeaveBalances(
        emp.id,
        state.leaveEntitlements,
        state.leaveRequests
      );
      const monthApproved = state.leaveRequests.filter(
        (r) =>
          r.employeeId === emp.id &&
          r.status === "Approved" &&
          r.countedDates.some((d) => d.startsWith(summaryMonth))
      );
      const clTaken = monthApproved
        .filter((r) => r.leaveType === "Casual")
        .reduce(
          (acc, r) =>
            acc +
            (r.isHalfDay
              ? 0.5
              : r.countedDates.filter((d) => d.startsWith(summaryMonth)).length),
          0
        );
      const slTaken = monthApproved
        .filter((r) => r.leaveType === "Sick")
        .reduce(
          (acc, r) =>
            acc +
            (r.isHalfDay
              ? 0.5
              : r.countedDates.filter((d) => d.startsWith(summaryMonth)).length),
          0
        );
      const elTaken = monthApproved
        .filter((r) => r.leaveType === "Earned")
        .reduce(
          (acc, r) =>
            acc +
            (r.isHalfDay
              ? 0.5
              : r.countedDates.filter((d) => d.startsWith(summaryMonth)).length),
          0
        );
      return {
        emp,
        clTaken,
        slTaken,
        elTaken,
        clRem: balances.find((b) => b.leaveType === "Casual")?.available ?? 0,
        slRem: balances.find((b) => b.leaveType === "Sick")?.available ?? 0,
        elRem: balances.find((b) => b.leaveType === "Earned")?.available ?? 0,
        balances,
      };
    });
  }, [
    state.leaveEntitlements,
    state.leaveRequests,
    summaryMonth,
    visibleEmployees,
  ]);

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmp = state.employees.find((emp) => emp.id === empId);
    if (!targetEmp) return;

    const clientErrs = validateLeaveInput({
      employeeId: empId,
      leaveType,
      startDate,
      endDate,
      isHalfDay,
      reason,
      durationDays: liveBusinessCalc.durationDays,
      availableBalance: selectedTypeAvailable,
    });
    if (Object.keys(clientErrs).length > 0) {
      setFormErrors(clientErrs);
      return;
    }

    const res = await applyLeave({
      employee: targetEmp,
      leaveType,
      startDate,
      endDate,
      isHalfDay,
      reason,
      submitAs,
    });
    if (!res.ok) {
      if (res.fieldErrors) setFormErrors(res.fieldErrors);
      setSubmitError(res.error ?? "Leave request could not be saved.");
      return;
    }
    setApplyOpen(false);
    setReason("");
    setFormErrors({});
    setSubmitError(null);
  };

  const handleTransition = async (leaveId: string, currentStatus: LeaveStatus, targetStatus: LeaveStatus) => {
    if (currentStatus === "Approved" && targetStatus === "Cancelled") {
      const ok = await confirm({
        title: "Cancel Approved Leave?",
        message:
          "Cancelling an approved leave restores the deducted balance and reverts synced LE markers in the Attendance Register.",
        confirmLabel: "Cancel & Restore Balance",
        tone: "warning",
      });
      if (!ok) return;
    }
    await transitionLeave({ leaveId, targetStatus });
  };

  const handleExportSummary = (format: "csv" | "xlsx") => {
    const headers = [
      "Emp ID",
      "Employee",
      "Month",
      "Casual Taken",
      "Casual Remaining",
      "Sick Taken",
      "Sick Remaining",
      "Earned Taken",
      "Earned Remaining",
    ];
    const rows = monthlySummaryRows.map((r) => [
      r.emp.employeeCode,
      r.emp.name,
      summaryMonth,
      r.clTaken,
      r.clRem,
      r.slTaken,
      r.slRem,
      r.elTaken,
      r.elRem,
    ]);
    if (format === "csv") {
      downloadCsvFile(`leave-summary-${summaryMonth}.csv`, headers, rows);
    } else {
      downloadXlsxFile(`leave-summary-${summaryMonth}.xlsx`, "LeaveSummary", headers, rows);
    }
    notify(`Exported Leave Summary (${summaryMonth})`, "success");
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter leave status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="ALL">All Workflow States</option>
            <option value="Draft">Draft</option>
            <option value="Pending">Pending Approval</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          <input
            type="month"
            aria-label="Summary month"
            value={summaryMonth}
            onChange={(e) => setSummaryMonth(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleExportSummary("csv")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => handleExportSummary("xlsx")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5" />
            PDF
          </button>
          <button
            type="button"
            onClick={() => {
              setEmpId(sessionUser?.employeeId ?? visibleEmployees[0]?.id ?? "emp-003");
              setStartDate("2026-12-10");
              setEndDate("2026-12-11");
              setIsHalfDay(false);
              setReason("");
              setSubmitAs("Pending");
              setFormErrors({});
              setSubmitError(null);
              setApplyOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#064e3b] via-[#0f766e] to-[#0d9488] px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-teal-700/20 transition hover:-translate-y-0.5"
          >
            <Plus className="h-4 w-4" />
            Apply Leave
          </button>
        </div>
      </div>

      {/* Leave Requests Workflow Queue */}
      <div className="saas-card overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <CalendarClock className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            Leave Requests & Approval Workflow ({scopedRequests.length})
          </h2>
          <p className="text-[11px] text-slate-500">
            Workflow: Draft → Pending (Balance Held) → Approved (Deducted & Synced to Attendance) / Rejected / Cancelled.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3 font-semibold">Employee</th>
                <th className="px-4 py-3 font-semibold">Type</th>
                <th className="px-4 py-3 font-semibold">Period & Excluded Holidays</th>
                <th className="px-4 py-3 font-semibold">Days</th>
                <th className="px-4 py-3 font-semibold">Reason</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="no-print px-4 py-3 text-right font-semibold">Workflow Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {scopedRequests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-slate-500">
                    No leave requests match this filter.
                  </td>
                </tr>
              ) : (
                scopedRequests.map((req) => {
                  const emp = empMap.get(req.employeeId);
                  const canApprove =
                    sessionUser?.role === "HR_ADMIN" ||
                    (sessionUser?.role === "MANAGER" &&
                      emp?.departmentId === sessionUser.departmentId &&
                      emp?.id !== sessionUser.employeeId);
                  const canModifyOwn =
                    sessionUser?.role === "HR_ADMIN" ||
                    emp?.id === sessionUser?.employeeId;

                  return (
                    <tr key={req.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/20">
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {emp?.name ?? req.employeeId}
                        </p>
                        <p className="text-[11px] text-slate-400">{req.id}</p>
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {req.leaveType}
                        {req.isHalfDay && (
                          <span className="ml-1 text-[10px] text-sky-600">(Half)</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="tabular-nums font-medium">
                          {req.startDate} → {req.endDate}
                        </p>
                        {req.excludedDates.length > 0 && (
                          <p className="text-[10px] text-emerald-600 dark:text-emerald-400">
                            Excluded off/holiday: {req.excludedDates.join(", ")}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums font-semibold">
                        {req.durationDays}d
                      </td>
                      <td className="max-w-[220px] truncate px-4 py-3 text-slate-600 dark:text-slate-300">
                        {req.reason}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge label={req.status} />
                      </td>
                      <td className="no-print px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {req.status === "Draft" && canModifyOwn && (
                            <button
                              type="button"
                              onClick={() => handleTransition(req.id, req.status, "Pending")}
                              className="rounded-lg bg-teal-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-800"
                            >
                              Submit
                            </button>
                          )}
                          {req.status === "Pending" && canApprove && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleTransition(req.id, req.status, "Approved")}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                              >
                                <Check className="h-3 w-3" />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => handleTransition(req.id, req.status, "Rejected")}
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
                              >
                                <X className="h-3 w-3" />
                                Reject
                              </button>
                            </>
                          )}
                          {(req.status === "Draft" ||
                            req.status === "Pending" ||
                            req.status === "Approved") &&
                            canModifyOwn && (
                              <button
                                type="button"
                                onClick={() => handleTransition(req.id, req.status, "Cancelled")}
                                className="rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                              >
                                Cancel
                              </button>
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Balances & Monthly Leave Summary Report */}
      <div
        id="hrms-print-area"
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h3 className="text-sm font-semibold">
            Leave Balances & Monthly Summary — {formatIsoMonthLabel(summaryMonth)}
          </h3>
          <p className="text-[11px] text-slate-500">
            Available Balance = Initial Entitlement − Approved Used − Pending Holds (prevents overbooking).
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3 font-semibold">Employee</th>
                <th className="px-4 py-3 font-semibold">Casual (Taken / Rem)</th>
                <th className="px-4 py-3 font-semibold">Sick (Taken / Rem)</th>
                <th className="px-4 py-3 font-semibold">Earned (Taken / Rem)</th>
                <th className="px-4 py-3 font-semibold">Monthly Narrative</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {monthlySummaryRows.map((row) => {
                const cl = row.balances.find((b) => b.leaveType === "Casual")!;
                const sl = row.balances.find((b) => b.leaveType === "Sick")!;
                const el = row.balances.find((b) => b.leaveType === "Earned")!;

                return (
                  <tr key={row.emp.id}>
                    <td className="px-4 py-3 font-medium">
                      {row.emp.name}
                      <span className="block text-[10px] text-slate-400">
                        {row.emp.employeeCode}
                      </span>
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      <span className="font-semibold">{row.clTaken}d</span> taken ·{" "}
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {cl.available}d avail
                      </span>
                      {cl.pendingHold > 0 && (
                        <span className="ml-1 text-[10px] text-amber-600">
                          ({cl.pendingHold}d hold)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      <span className="font-semibold">{row.slTaken}d</span> taken ·{" "}
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {sl.available}d avail
                      </span>
                      {sl.pendingHold > 0 && (
                        <span className="ml-1 text-[10px] text-amber-600">
                          ({sl.pendingHold}d hold)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      <span className="font-semibold">{row.elTaken}d</span> taken ·{" "}
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {el.available}d avail
                      </span>
                      {el.pendingHold > 0 && (
                        <span className="ml-1 text-[10px] text-amber-600">
                          ({el.pendingHold}d hold)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {row.emp.name.replace(" (DEMO)", "")} took {row.clTaken} CL, {row.slTaken} SL,
                      and {row.elTaken} EL in {summaryMonth}; {cl.available} CL / {sl.available} SL /{" "}
                      {el.available} EL remaining.
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Monthly Leave Calendar Grid */}
      <div className="no-print overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-semibold">
              Monthly Leave Calendar — {formatIsoMonthLabel(summaryMonth)}
            </h3>
            <p className="text-[11px] text-slate-500">
              Visualizes Approved (teal) and Pending (amber) leaves alongside Weekly Offs &amp; Holidays.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-[10px] font-medium">
            <span className="rounded bg-teal-100 px-2 py-0.5 text-teal-900 dark:bg-teal-950/70 dark:text-teal-300">
              Approved (CL/SL/EL)
            </span>
            <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
              Pending Hold
            </span>
            <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              WO / Holiday
            </span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[11px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                <th className="sticky left-0 z-10 min-w-[160px] bg-slate-50 px-3 py-2 font-semibold dark:bg-slate-900">
                  Employee
                </th>
                {getMonthDates(summaryMonth).map((d) => (
                  <th key={d} className="min-w-[28px] px-1 py-2 text-center font-medium">
                    {d.slice(8)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleEmployees.map((emp) => {
                const empLeaves = state.leaveRequests.filter(
                  (r) =>
                    r.employeeId === emp.id &&
                    (r.status === "Approved" || r.status === "Pending")
                );
                return (
                  <tr key={emp.id}>
                    <td className="sticky left-0 z-10 bg-white px-3 py-2 font-medium dark:bg-slate-900">
                      <span className="block truncate">{emp.name}</span>
                    </td>
                    {getMonthDates(summaryMonth).map((date) => {
                      const matched = empLeaves.find((r) => r.countedDates.includes(date));
                      const isOff = isWeeklyOff(date, state.workingDayPolicy);
                      const hol = getPublicHoliday(date, state.publicHolidays);
                      const code = matched
                        ? matched.isHalfDay
                          ? "½"
                          : matched.leaveType[0]
                        : isOff
                          ? "·"
                          : hol
                            ? "H"
                            : "";
                      const tone = matched
                        ? matched.status === "Approved"
                          ? "bg-teal-100 text-teal-900 font-semibold dark:bg-teal-950/70 dark:text-teal-300"
                          : "bg-amber-100 text-amber-800 font-semibold dark:bg-amber-950/70 dark:text-amber-300"
                        : isOff || hol
                          ? "bg-slate-100 text-slate-400 dark:bg-slate-800/70 dark:text-slate-500"
                          : "";
                      return (
                        <td key={date} className="p-0.5 text-center">
                          <span
                            title={
                              matched
                                ? `${emp.name}: ${matched.leaveType} (${matched.status}, ${matched.durationDays}d)`
                                : hol
                                  ? hol.name
                                  : date
                            }
                            className={`inline-flex h-6 w-6 items-center justify-center rounded ${tone}`}
                          >
                            {code}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Apply Leave Modal */}
      <Modal
        open={applyOpen}
        onClose={() => setApplyOpen(false)}
        title="Apply for Leave (Demo)"
        subtitle="Weekly offs and public holidays inside your date range are automatically excluded from balance deduction."
        footer={
          <>
            <button
              type="button"
              onClick={() => setApplyOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="leave-form"
              disabled={actionLoading}
              className="rounded-lg bg-gradient-to-r from-[#064e3b] to-[#0d9488] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
            >
              {actionLoading ? "Submitting..." : `Save as ${submitAs}`}
            </button>
          </>
        }
      >
        <form id="leave-form" onSubmit={handleApplySubmit} className="space-y-4 text-xs">
          {submitError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200">
              {submitError}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="lv-emp" className="block font-medium">
                Employee
              </label>
              <select
                id="lv-emp"
                disabled={sessionUser?.role !== "HR_ADMIN"}
                value={empId}
                onChange={(e) => setEmpId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-65 dark:border-slate-700 dark:bg-slate-950"
              >
                {visibleEmployees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="lv-type" className="block font-medium">
                Leave Type (Available: {selectedTypeAvailable}d)
              </label>
              <select
                id="lv-type"
                value={leaveType}
                onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="Casual">Casual Leave (CL)</option>
                <option value="Sick">Sick Leave (SL)</option>
                <option value="Earned">Earned Leave (EL)</option>
              </select>
              {formErrors.leaveType && (
                <p className="mt-1 text-rose-600">{formErrors.leaveType}</p>
              )}
            </div>

            <div>
              <label htmlFor="lv-start" className="block font-medium">
                Start Date
              </label>
              <input
                id="lv-start"
                type="date"
                value={startDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setStartDate(val);
                  if (isHalfDay) setEndDate(val);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              {formErrors.startDate && (
                <p className="mt-1 text-rose-600">{formErrors.startDate}</p>
              )}
            </div>

            <div>
              <label htmlFor="lv-end" className="block font-medium">
                End Date
              </label>
              <input
                id="lv-end"
                type="date"
                disabled={isHalfDay}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-65 dark:border-slate-700 dark:bg-slate-950"
              />
              {formErrors.endDate && (
                <p className="mt-1 text-rose-600">{formErrors.endDate}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
            <label className="inline-flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={isHalfDay}
                onChange={(e) => {
                  setIsHalfDay(e.target.checked);
                  if (e.target.checked) setEndDate(startDate);
                }}
                className="h-4 w-4 rounded border-slate-300 text-teal-600"
              />
              Half-Day Leave (0.5 day)
            </label>
            <div className="flex items-center gap-2">
              <span>Workflow State:</span>
              <select
                aria-label="Initial workflow status"
                value={submitAs}
                onChange={(e) => setSubmitAs(e.target.value as "Pending" | "Draft")}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="Pending">Submit (Pending)</option>
                <option value="Draft">Save as Draft</option>
              </select>
            </div>
          </div>
          {formErrors.isHalfDay && <p className="text-rose-600">{formErrors.isHalfDay}</p>}

          {/* Live Business Days Preview */}
          <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3 text-teal-950 dark:border-teal-900/60 dark:bg-teal-950/40 dark:text-teal-200">
            <p className="font-semibold">
              Calculated Chargeable Duration: {liveBusinessCalc.durationDays} working day(s)
            </p>
            {liveBusinessCalc.excludedDates.length > 0 && (
              <p className="mt-1 text-[11px]">
                Excluded Weekly Offs / Holidays ({liveBusinessCalc.excludedDates.length}):{" "}
                {liveBusinessCalc.excludedDates.join(", ")}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="lv-reason" className="block font-medium">
              Reason *
            </label>
            <textarea
              id="lv-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Briefly describe the leave purpose..."
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            {formErrors.reason && <p className="mt-1 text-rose-600">{formErrors.reason}</p>}
          </div>
        </form>
      </Modal>
    </div>
  );
}
