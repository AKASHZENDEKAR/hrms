"use client";

import React, { useMemo, useState } from "react";
import {
  CalendarCheck,
  CircleHelp,
  Clock,
  Download,
  FileSpreadsheet,
  Plus,
  Printer,
  Settings,
  Trash2,
  Users,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useHrms } from "@/context/HrmsContext";
import { downloadCsvFile, downloadXlsxFile } from "@/lib/export";
import {
  computeAttendanceMetricsForEmployee,
  computeMonthScheduleStats,
  formatIsoMonthLabel,
  getDayOfWeekUtc,
  getEffectiveDayStatus,
  getMonthDates,
  getPublicHoliday,
  isWeeklyOff,
  roundTo,
} from "@/lib/hrms-engine";
import { DEMO_ACTIVE_MONTH } from "@/lib/seed-data";
import type { AttendanceStatus, CheckSource, Employee } from "@/types/hrms";

const CELL_COLORS: Record<AttendanceStatus, string> = {
  P: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
  L: "bg-amber-100 text-amber-800 ring-1 ring-amber-400/50 dark:bg-amber-950/70 dark:text-amber-300",
  HD: "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300",
  HD_LE: "bg-teal-50 text-teal-800 ring-1 ring-teal-500/30 dark:bg-teal-950/70 dark:text-teal-300",
  LE: "bg-teal-100 text-teal-900 dark:bg-teal-950/70 dark:text-teal-300",
  A: "bg-rose-100 text-rose-800 font-bold ring-1 ring-rose-400/70 dark:bg-rose-950/80 dark:text-rose-300",
  WO: "bg-slate-100 text-slate-400 dark:bg-slate-800/80 dark:text-slate-500",
  PH: "bg-sky-50 text-sky-600 dark:bg-sky-950/40 dark:text-sky-400",
  P_WO: "bg-teal-100 text-teal-800 font-semibold ring-1 ring-teal-500/60 dark:bg-teal-950/80 dark:text-teal-300",
};

const CELL_SHORT: Record<AttendanceStatus, string> = {
  P: "P",
  L: "L",
  HD: "½P",
  HD_LE: "½L",
  LE: "LE",
  A: "A",
  WO: "WO",
  PH: "PH",
  P_WO: "P*",
};

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function AttendanceView() {
  const {
    sessionUser,
    state,
    visibleEmployees,
    recordAttendanceEvent,
    markAttendanceCells,
    updateWorkingPolicy,
    updateHolidays,
    confirm,
    notify,
    actionLoading,
  } = useHrms();

  const isAdmin = sessionUser?.role === "HR_ADMIN";
  const canEditRegister = sessionUser?.role !== "EMPLOYEE";

  const [selectedMonth, setSelectedMonth] = useState(DEMO_ACTIVE_MONTH);
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [showRulesHelp, setShowRulesHelp] = useState(false);

  // Event simulator state
  const [simEmpId, setSimEmpId] = useState(
    () => sessionUser?.employeeId ?? visibleEmployees[0]?.id ?? "emp-001"
  );
  const [simDate, setSimDate] = useState("2026-12-02");
  const [simTime, setSimTime] = useState("09:48");
  const [simSource, setSimSource] = useState<CheckSource>("Web Portal");

  // Cell editor modal
  const [cellEditor, setCellEditor] = useState<{
    employee: Employee;
    date: string;
    status: AttendanceStatus;
    note: string;
  } | null>(null);

  // Bulk mark date
  const [bulkDate, setBulkDate] = useState("2026-12-02");
  const [bulkStatus, setBulkStatus] = useState<AttendanceStatus>("P");

  // Policy & holiday modal
  const [policyOpen, setPolicyOpen] = useState(false);
  const [draftPolicy, setDraftPolicy] = useState(state.workingDayPolicy);
  const [newHolidayDate, setNewHolidayDate] = useState("2026-12-26");
  const [newHolidayName, setNewHolidayName] = useState("");

  const monthDates = useMemo(() => getMonthDates(selectedMonth), [selectedMonth]);
  const scheduleStats = useMemo(
    () =>
      computeMonthScheduleStats(
        selectedMonth,
        state.workingDayPolicy,
        state.publicHolidays
      ),
    [selectedMonth, state.publicHolidays, state.workingDayPolicy]
  );

  const scopedEmployees = useMemo(() => {
    return visibleEmployees.filter((e) => {
      if (deptFilter !== "ALL" && e.departmentId !== deptFilter) return false;
      return e.status !== "Inactive";
    });
  }, [deptFilter, visibleEmployees]);

  const recordIndex = useMemo(() => {
    const map = new Map<string, (typeof state.attendanceRecords)[number]>();
    for (const r of state.attendanceRecords) {
      if (r.date.startsWith(selectedMonth)) {
        map.set(`${r.employeeId}:${r.date}`, r);
      }
    }
    return map;
  }, [selectedMonth, state.attendanceRecords]);

  const employeeMetrics = useMemo(() => {
    return scopedEmployees.map((emp) => ({
      emp,
      metrics: computeAttendanceMetricsForEmployee(
        emp.id,
        selectedMonth,
        state.attendanceRecords,
        state.workingDayPolicy,
        state.publicHolidays
      ),
    }));
  }, [
    scopedEmployees,
    selectedMonth,
    state.attendanceRecords,
    state.publicHolidays,
    state.workingDayPolicy,
  ]);

  const aggregateKpis = useMemo(() => {
    if (employeeMetrics.length === 0) {
      return { totalPresent: 0, totalAbsent: 0, totalLate: 0, avgAttd: 0, avgAbs: 0 };
    }
    const totalPresent = roundTo(
      employeeMetrics.reduce((a, b) => a + b.metrics.presentEquivalent, 0),
      1
    );
    const totalAbsent = employeeMetrics.reduce(
      (a, b) => a + b.metrics.unapprovedAbsences,
      0
    );
    const totalLate = employeeMetrics.reduce((a, b) => a + b.metrics.lateCount, 0);
    const avgAttd = roundTo(
      employeeMetrics.reduce((a, b) => a + b.metrics.attendancePct, 0) /
        employeeMetrics.length,
      1
    );
    const avgAbs = roundTo(
      employeeMetrics.reduce((a, b) => a + b.metrics.absenteeismRate, 0) /
        employeeMetrics.length,
      1
    );
    return { totalPresent, totalAbsent, totalLate, avgAttd, avgAbs };
  }, [employeeMetrics]);

  const handleCheckEvent = async (type: "check_in" | "check_out") => {
    const targetEmp =
      visibleEmployees.find((e) => e.id === simEmpId) ?? visibleEmployees[0];
    if (!targetEmp) return;
    await recordAttendanceEvent({
      employee: targetEmp,
      date: simDate,
      type,
      timeLocal: simTime,
      source: simSource,
    });
  };

  const handleSaveCell = async () => {
    if (!cellEditor) return;
    const isOff =
      isWeeklyOff(cellEditor.date, state.workingDayPolicy) ||
      Boolean(getPublicHoliday(cellEditor.date, state.publicHolidays));

    let confirmWeekendOverride = false;
    if (
      isOff &&
      (cellEditor.status === "P" ||
        cellEditor.status === "P_WO" ||
        cellEditor.status === "L")
    ) {
      const ok = await confirm({
        title: "Override Weekly Off / Public Holiday?",
        message: `${cellEditor.date} is configured as a non-working day. Marking it Present (P*) counts it toward Present days and logs an approved override in the audit trail.`,
        confirmLabel: "Approve Override",
        tone: "warning",
      });
      if (!ok) return;
      confirmWeekendOverride = true;
    }

    const ok = await markAttendanceCells([
      {
        employee: cellEditor.employee,
        date: cellEditor.date,
        status: cellEditor.status,
        note: cellEditor.note,
        confirmWeekendOverride,
      },
    ]);
    if (ok) setCellEditor(null);
  };

  const handleBulkMarkDate = async () => {
    if (scopedEmployees.length === 0) return;
    const isOff =
      isWeeklyOff(bulkDate, state.workingDayPolicy) ||
      Boolean(getPublicHoliday(bulkDate, state.publicHolidays));

    let confirmWeekendOverride = false;
    if (isOff && (bulkStatus === "P" || bulkStatus === "P_WO" || bulkStatus === "L")) {
      const ok = await confirm({
        title: "Bulk Override Non-Working Day?",
        message: `${bulkDate} is a Weekly Off or Public Holiday. Continue marking ${scopedEmployees.length} employee(s) as Present (P*)?`,
        confirmLabel: "Override & Mark All",
        tone: "warning",
      });
      if (!ok) return;
      confirmWeekendOverride = true;
    }

    await markAttendanceCells(
      scopedEmployees.map((emp) => ({
        employee: emp,
        date: bulkDate,
        status: bulkStatus,
        confirmWeekendOverride,
      }))
    );
  };

  const handleExportRegister = (format: "csv" | "xlsx") => {
    const headers = [
      "Emp ID",
      "Employee Name",
      "Working Days",
      "Present (Eq.)",
      "Approved Leave",
      "Unplanned Absences",
      "Late Count",
      "Attendance %",
      "Absenteeism %",
      ...monthDates.map((d) => d.slice(8)),
    ];
    const rows = employeeMetrics.map(({ emp, metrics }) => [
      emp.employeeCode,
      emp.name,
      metrics.totalWorkingDays,
      metrics.presentEquivalent,
      metrics.approvedLeaveDays,
      metrics.unapprovedAbsences,
      metrics.lateCount,
      `${metrics.attendancePct}%`,
      `${metrics.absenteeismRate}%`,
      ...monthDates.map((d) => {
        const rec = recordIndex.get(`${emp.id}:${d}`);
        if (rec) return CELL_SHORT[rec.status];
        if (isWeeklyOff(d, state.workingDayPolicy)) return "WO";
        if (getPublicHoliday(d, state.publicHolidays)) return "PH";
        return "—";
      }),
    ]);

    if (format === "csv") {
      downloadCsvFile(`attendance-register-${selectedMonth}.csv`, headers, rows);
    } else {
      downloadXlsxFile(
        `attendance-register-${selectedMonth}.xlsx`,
        `Attd-${selectedMonth}`,
        headers,
        rows
      );
    }
    notify(`Attendance register (${selectedMonth}) exported to ${format.toUpperCase()}`, "success");
  };

  const togglePolicyWeekday = (dow: number) => {
    setDraftPolicy((prev) => {
      const exists = prev.weeklyOffDays.includes(dow);
      const next = exists
        ? prev.weeklyOffDays.filter((d) => d !== dow)
        : [...prev.weeklyOffDays, dow].sort();
      return { ...prev, weeklyOffDays: next };
    });
  };

  const savePolicyAndHolidays = async () => {
    const ok = await updateWorkingPolicy(draftPolicy);
    if (ok) setPolicyOpen(false);
  };

  const addHoliday = async () => {
    if (!newHolidayDate || !newHolidayName.trim()) {
      notify("Holiday date and name are required", "error");
      return;
    }
    const next = [
      ...state.publicHolidays.filter((h) => h.date !== newHolidayDate),
      { id: `hol-${Date.now()}`, date: newHolidayDate, name: newHolidayName.trim() },
    ].sort((a, b) => a.date.localeCompare(b.date));
    const ok = await updateHolidays(next);
    if (ok) setNewHolidayName("");
  };

  const removeHoliday = async (id: string) => {
    await updateHolidays(state.publicHolidays.filter((h) => h.id !== id));
  };

  return (
    <div className="space-y-5">
      {/* Top KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="saas-card rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Working Days
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums">
            {scheduleStats.totalWorkingDays}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {scheduleStats.totalCalendarDays}d − {scheduleStats.weeklyOffCount} WO −{" "}
            {scheduleStats.publicHolidayCount} PH
          </p>
        </div>

        <div className="saas-card rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Aggregate Days Present
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {aggregateKpis.totalPresent}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Half-days weighted at 0.5</p>
        </div>

        <div className="saas-card rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Unplanned Absences
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
            {aggregateKpis.totalAbsent}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Absenteeism Rate: {aggregateKpis.avgAbs}%
          </p>
        </div>

        <div className="saas-card rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Avg Attendance %
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-teal-700 dark:text-teal-400">
            {aggregateKpis.avgAttd}%
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            (Days Present ÷ Working Days) × 100
          </p>
        </div>

        <div className="saas-card rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Late Check-Ins
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {aggregateKpis.totalLate}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Flagged &gt; {state.workingDayPolicy.graceMinutes}m after{" "}
            {state.workingDayPolicy.shiftStart}
          </p>
        </div>
      </div>

      {/* Controls & Event Check-In Simulator */}
      <div className="no-print grid gap-4 lg:grid-cols-12">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2.5">
            <div>
              <label htmlFor="att-month" className="block text-[11px] font-medium text-slate-500">
                Register Month
              </label>
              <input
                id="att-month"
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="mt-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="att-dept" className="block text-[11px] font-medium text-slate-500">
                Department
              </label>
              <select
                id="att-dept"
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="mt-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="ALL">All Scoped</option>
                {state.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowRulesHelp((s) => !s)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <CircleHelp className="h-3.5 w-3.5" />
              Formulas & Rules
            </button>
            <button
              type="button"
              onClick={() => {
                setDraftPolicy(state.workingDayPolicy);
                setPolicyOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <Settings className="h-3.5 w-3.5" />
              Policy & Holidays
            </button>
            <button
              type="button"
              onClick={() => handleExportRegister("csv")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => handleExportRegister("xlsx")}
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
              Print
            </button>
          </div>
        </div>

        {/* Event-Summary Check-In / Out */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              <Clock className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              Event Check-In / Out (Idempotent API)
            </h3>
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <select
              aria-label="Employee for attendance event"
              disabled={sessionUser?.role === "EMPLOYEE"}
              value={simEmpId}
              onChange={(e) => setSimEmpId(e.target.value)}
              className="col-span-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              {visibleEmployees
                .filter((e) => e.status === "Active")
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
            </select>
            <input
              type="date"
              aria-label="Event date"
              value={simDate}
              onChange={(e) => setSimDate(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="time"
              aria-label="Event time"
              value={simTime}
              onChange={(e) => setSimTime(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <select
              aria-label="Check source"
              value={simSource}
              onChange={(e) => setSimSource(e.target.value as CheckSource)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="Web Portal">Web Portal</option>
              <option value="Biometric Demo">Biometric Demo</option>
              <option value="HR Manual">HR Manual</option>
            </select>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => handleCheckEvent("check_in")}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                Check In
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => handleCheckEvent("check_out")}
                className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                Check Out
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Rules & Formulas Disclosure */}
      {showRulesHelp && (
        <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4 text-xs text-slate-700 dark:border-teal-900/60 dark:bg-teal-950/40 dark:text-slate-200">
          <h3 className="font-semibold text-teal-900 dark:text-teal-200">
            Attendance & Working-Day Calculation Rules (Documented)
          </h3>
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
            <li>
              <strong>Total Working Days:</strong> Calendar Days − Weekly Offs − Non-overlapping Public Holidays.
            </li>
            <li>
              <strong>Attendance %:</strong> (Days Present ÷ Total Working Days) × 100. Half-day counts as 0.5 present.
            </li>
            <li>
              <strong>Late Flag:</strong> Check-in &gt; {state.workingDayPolicy.graceMinutes} mins past{" "}
              {state.workingDayPolicy.shiftStart} marks status <code>L</code> (counts as present + late counter).
            </li>
            <li>
              <strong>Absenteeism Rate:</strong> (Unapproved Absences ÷ Total Working Days) × 100. Approved leaves (<code>LE</code>) do not trigger LOP.
            </li>
            <li>
              <strong>Weekend / Holiday Override:</strong> Marking a Weekly Off / Holiday as Present requires confirmation and marks <code>P*</code>.
            </li>
            <li>
              <strong>Idempotency:</strong> API blocks double check-in on the same day (<code>409 Conflict</code>) and check-out before check-in.
            </li>
          </ul>
        </div>
      )}

      {/* Bulk Mark Bar (HR Admin / Manager) */}
      {canEditRegister && (
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            <span className="font-semibold">Bulk Mark Visible Team for Date:</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="Bulk mark date"
              value={bulkDate}
              onChange={(e) => setBulkDate(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
            />
            <select
              aria-label="Bulk mark status"
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value as AttendanceStatus)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="P">Present (P)</option>
              <option value="A">Unapproved Absent (A)</option>
              <option value="WO">Weekly Off (WO)</option>
              <option value="PH">Public Holiday (PH)</option>
            </select>
            <button
              type="button"
              disabled={actionLoading}
              onClick={handleBulkMarkDate}
              className="rounded-lg bg-gradient-to-r from-[#064e3b] to-[#0d9488] px-3 py-1.5 font-semibold text-white shadow-xs hover:opacity-95 disabled:opacity-50"
            >
              Apply to {scopedEmployees.length} Employee(s)
            </button>
          </div>
        </div>
      )}

      {/* Monthly Attendance Register Matrix */}
      <div
        id="hrms-print-area"
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <CalendarCheck className="h-4 w-4 text-indigo-600" />
              Attendance Register — {formatIsoMonthLabel(selectedMonth)}
            </h2>
            <p className="text-[11px] text-slate-500">
              {canEditRegister
                ? "Click any cell to edit status or record an approved override."
                : "Read-only self-service view."}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[10px] font-medium">
            <span className={`rounded px-1.5 py-0.5 ${CELL_COLORS.P}`}>P Present</span>
            <span className={`rounded px-1.5 py-0.5 ${CELL_COLORS.L}`}>L Late</span>
            <span className={`rounded px-1.5 py-0.5 ${CELL_COLORS.HD}`}>½P Half-Day</span>
            <span className={`rounded px-1.5 py-0.5 ${CELL_COLORS.LE}`}>LE Leave</span>
            <span className={`rounded px-1.5 py-0.5 ${CELL_COLORS.A}`}>A Absent</span>
            <span className={`rounded px-1.5 py-0.5 ${CELL_COLORS.WO}`}>WO Off</span>
            <span className={`rounded px-1.5 py-0.5 ${CELL_COLORS.PH}`}>PH Holiday</span>
            <span className={`rounded px-1.5 py-0.5 ${CELL_COLORS.P_WO}`}>P* Off Override</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <th className="sticky left-0 z-10 min-w-[170px] bg-slate-50 px-3 py-2.5 font-semibold dark:bg-slate-900">
                  Employee
                </th>
                {monthDates.map((d) => {
                  const off = isWeeklyOff(d, state.workingDayPolicy);
                  const hol = getPublicHoliday(d, state.publicHolidays);
                  const dow = WEEKDAY_NAMES[getDayOfWeekUtc(d)];
                  return (
                    <th
                      key={d}
                      title={hol ? `${d}: ${hol.name}` : `${d} (${dow})`}
                      className={`min-w-[32px] px-1 py-2 text-center font-medium ${
                        off
                          ? "bg-slate-100 text-slate-400 dark:bg-slate-800"
                          : hol
                            ? "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300"
                            : ""
                      }`}
                    >
                      <div>{d.slice(8)}</div>
                      <div className="text-[9px] font-normal opacity-75">{dow[0]}</div>
                    </th>
                  );
                })}
                <th className="px-2.5 py-2 text-right font-semibold">Pres</th>
                <th className="px-2.5 py-2 text-right font-semibold">Abs</th>
                <th className="px-2.5 py-2 text-right font-semibold">Late</th>
                <th className="px-3 py-2 text-right font-semibold">Attd %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {employeeMetrics.map(({ emp, metrics }) => (
                <tr key={emp.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/20">
                  <td className="sticky left-0 z-10 bg-white px-3 py-2 dark:bg-slate-900">
                    <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                      {emp.name}
                    </p>
                    <p className="text-[10px] text-slate-400">{emp.employeeCode}</p>
                  </td>
                  {monthDates.map((date) => {
                    const rec = recordIndex.get(`${emp.id}:${date}`);
                    const effective = rec
                      ? rec.status
                      : getEffectiveDayStatus(
                          date,
                          undefined,
                          state.workingDayPolicy,
                          state.publicHolidays
                        );
                    const hasExplicitRecord = Boolean(rec);
                    const label = hasExplicitRecord
                      ? CELL_SHORT[effective]
                      : effective === "WO" || effective === "PH"
                        ? CELL_SHORT[effective]
                        : "·";

                    return (
                      <td key={date} className="p-0.5 text-center">
                        <button
                          type="button"
                          disabled={!canEditRegister}
                          onClick={() =>
                            setCellEditor({
                              employee: emp,
                              date,
                              status: effective,
                              note: rec?.note ?? "",
                            })
                          }
                          title={`${emp.name} · ${date}: ${effective}${
                            rec?.checkIn ? ` (In ${rec.checkIn})` : ""
                          }${rec?.note ? ` — ${rec.note}` : ""}`}
                          aria-label={`${emp.name} ${date} status ${effective}`}
                          className={`h-7 w-7 rounded text-[10px] transition ${
                            hasExplicitRecord || effective === "WO" || effective === "PH"
                              ? CELL_COLORS[effective]
                              : "bg-slate-50 text-slate-300 dark:bg-slate-800/30 dark:text-slate-600"
                          } ${canEditRegister ? "cursor-pointer hover:ring-2 hover:ring-teal-500" : "cursor-default"}`}
                        >
                          {label}
                        </button>
                      </td>
                    );
                  })}
                  <td className="px-2.5 py-2 text-right tabular-nums font-medium">
                    {metrics.presentEquivalent}
                  </td>
                  <td
                    className={`px-2.5 py-2 text-right tabular-nums font-medium ${
                      metrics.unapprovedAbsences > 0
                        ? "text-rose-600 dark:text-rose-400"
                        : ""
                    }`}
                  >
                    {metrics.unapprovedAbsences}
                  </td>
                  <td className="px-2.5 py-2 text-right tabular-nums">{metrics.lateCount}</td>
                  <td className="px-3 py-2 text-right tabular-nums font-semibold">
                    <span
                      className={
                        metrics.attendancePct >= 90
                          ? "text-emerald-600 dark:text-emerald-400"
                          : metrics.attendancePct >= 80
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-rose-600 dark:text-rose-400"
                      }
                    >
                      {metrics.attendancePct}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Single Cell Edit Modal */}
      <Modal
        open={Boolean(cellEditor)}
        onClose={() => setCellEditor(null)}
        title={cellEditor ? `Mark Attendance — ${cellEditor.employee.name}` : ""}
        subtitle={cellEditor ? `Date: ${cellEditor.date}` : ""}
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setCellEditor(null)}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={actionLoading}
              onClick={handleSaveCell}
              className="rounded-lg bg-gradient-to-r from-[#064e3b] to-[#0d9488] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
            >
              Save Status
            </button>
          </>
        }
      >
        {cellEditor && (
          <div className="space-y-4 text-xs">
            <div>
              <label htmlFor="cell-status" className="block font-medium">
                Attendance Status
              </label>
              <select
                id="cell-status"
                value={cellEditor.status}
                onChange={(e) =>
                  setCellEditor((prev) =>
                    prev ? { ...prev, status: e.target.value as AttendanceStatus } : null
                  )
                }
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="P">Present (P — 1.0 day)</option>
                <option value="L">Late Arrival (L — 1.0 day + Late Flag)</option>
                <option value="HD">Half-Day Present (HD — 0.5 day)</option>
                <option value="A">Unapproved Absence (A — Triggers LOP)</option>
                <option value="LE">Approved Leave (LE)</option>
                <option value="HD_LE">Half-Day Leave + Half Present (HD_LE)</option>
                <option value="WO">Weekly Off (WO)</option>
                <option value="PH">Public Holiday (PH)</option>
              </select>
            </div>
            <div>
              <label htmlFor="cell-note" className="block font-medium">
                Audit Note (Optional)
              </label>
              <input
                id="cell-note"
                type="text"
                value={cellEditor.note}
                onChange={(e) =>
                  setCellEditor((prev) => (prev ? { ...prev, note: e.target.value } : null))
                }
                placeholder="Reason or shift adjustment note..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
        )}
      </Modal>

      {/* Working Day Policy & Holiday Configurator */}
      <Modal
        open={policyOpen}
        onClose={() => setPolicyOpen(false)}
        title="Working Day Policy & Public Holidays"
        subtitle={
          isAdmin
            ? "HR Admin can customize weekly offs, shift grace periods, and company holidays."
            : "Read-only policy view (only HR Admin can edit system settings)."
        }
        footer={
          <>
            <button
              type="button"
              onClick={() => setPolicyOpen(false)}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium dark:border-slate-700"
            >
              Close
            </button>
            {isAdmin && (
              <button
                type="button"
                disabled={actionLoading}
                onClick={savePolicyAndHolidays}
                className="rounded-lg bg-gradient-to-r from-[#064e3b] to-[#0d9488] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
              >
                Save Policy
              </button>
            )}
          </>
        }
      >
        <div className="space-y-5 text-xs">
          <div>
            <p className="font-semibold">Weekly Off Days</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {WEEKDAY_NAMES.map((day, dow) => {
                const selected = draftPolicy.weeklyOffDays.includes(dow);
                return (
                  <button
                    key={day}
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => togglePolicyWeekday(dow)}
                    className={`rounded-lg border px-3 py-1.5 font-medium transition ${
                      selected
                        ? "border-teal-700 bg-teal-700 text-white"
                        : "border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium" htmlFor="pol-start">
                Shift Start Time
              </label>
              <input
                id="pol-start"
                type="time"
                disabled={!isAdmin}
                value={draftPolicy.shiftStart}
                onChange={(e) =>
                  setDraftPolicy((p) => ({ ...p, shiftStart: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-medium" htmlFor="pol-grace">
                Late Grace Period (mins)
              </label>
              <input
                id="pol-grace"
                type="number"
                min={0}
                max={120}
                disabled={!isAdmin}
                value={draftPolicy.graceMinutes}
                onChange={(e) =>
                  setDraftPolicy((p) => ({ ...p, graceMinutes: Number(e.target.value) }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <p className="font-semibold">Configured Public Holidays</p>
              <StatusBadge label={`${state.publicHolidays.length} Holidays`} tone="teal" />
            </div>

            <div className="mt-2 space-y-2">
              {state.publicHolidays.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                >
                  <div>
                    <span className="font-mono font-semibold">{h.date}</span> — {h.name}
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => removeHoliday(h.id)}
                      aria-label={`Remove ${h.name}`}
                      className="text-rose-600 hover:underline"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {isAdmin && (
              <div className="mt-3 flex flex-wrap gap-2">
                <input
                  type="date"
                  aria-label="New holiday date"
                  value={newHolidayDate}
                  onChange={(e) => setNewHolidayDate(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="text"
                  aria-label="New holiday name"
                  value={newHolidayName}
                  onChange={(e) => setNewHolidayName(e.target.value)}
                  placeholder="Holiday name..."
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                />
                <button
                  type="button"
                  onClick={addHoliday}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white dark:bg-teal-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
