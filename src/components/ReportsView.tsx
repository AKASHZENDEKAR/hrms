"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowUpDown,
  Download,
  FileSpreadsheet,
  Printer,
  Search,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useHrms } from "@/context/HrmsContext";
import { type CellValue, downloadCsvFile, downloadXlsxFile } from "@/lib/export";
import {
  computeAttendanceMetricsForEmployee,
  formatCurrencyINR,
  formatIsoMonthLabel,
  getEmployeeLeaveBalances,
} from "@/lib/hrms-engine";
import { DEMO_ACTIVE_MONTH } from "@/lib/seed-data";

type ReportType = "master" | "attendance" | "leave" | "payroll" | "new_joiners" | "exits";

export function ReportsView() {
  const { sessionUser, state, visibleEmployees, notify } = useHrms();
  const isAdmin = sessionUser?.role === "HR_ADMIN";

  const [reportType, setReportType] = useState<ReportType>("master");
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [monthFilter, setMonthFilter] = useState(DEMO_ACTIVE_MONTH);
  const [fromDate, setFromDate] = useState("2026-01-01");
  const [toDate, setToDate] = useState("2026-12-31");
  const [sortColIdx, setSortColIdx] = useState(0);
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const deptMap = useMemo(
    () => new Map(state.departments.map((d) => [d.id, d.name])),
    [state.departments]
  );

  const scopedEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleEmployees.filter((emp) => {
      if (deptFilter !== "ALL" && emp.departmentId !== deptFilter) return false;
      if (!q) return true;
      return (
        emp.name.toLowerCase().includes(q) ||
        emp.employeeCode.toLowerCase().includes(q) ||
        emp.designation.toLowerCase().includes(q) ||
        (deptMap.get(emp.departmentId) ?? "").toLowerCase().includes(q)
      );
    });
  }, [deptFilter, deptMap, search, visibleEmployees]);

  const dataset = useMemo<{
    title: string;
    subtitle: string;
    headers: string[];
    rows: CellValue[][];
    totalsSummary?: string;
  }>(() => {
    if (reportType === "master") {
      return {
        title: "Employee Master Report",
        subtitle: "Complete synthetic directory scoped by active RBAC policy.",
        headers: [
          "Emp ID",
          "Name",
          "Department",
          "Designation",
          "Type",
          "Joined",
          "Email (Demo)",
          "Status",
        ],
        rows: scopedEmployees.map((e) => [
          e.employeeCode,
          e.name,
          deptMap.get(e.departmentId) ?? e.departmentId,
          e.designation,
          e.employmentType,
          e.joiningDate,
          e.email,
          e.status,
        ]),
      };
    }

    if (reportType === "attendance") {
      const metricsList = scopedEmployees.map((emp) => ({
        emp,
        m: computeAttendanceMetricsForEmployee(
          emp.id,
          monthFilter,
          state.attendanceRecords,
          state.workingDayPolicy,
          state.publicHolidays
        ),
      }));
      const avgAttd =
        metricsList.length > 0
          ? (
              metricsList.reduce((a, b) => a + b.m.attendancePct, 0) / metricsList.length
            ).toFixed(1)
          : "0.0";
      const totalLate = metricsList.reduce((a, b) => a + b.m.lateCount, 0);
      const totalAbs = metricsList.reduce((a, b) => a + b.m.unapprovedAbsences, 0);

      return {
        title: `Monthly Attendance Report — ${formatIsoMonthLabel(monthFilter)}`,
        subtitle: "Attendance % = (Days Present ÷ Total Working Days) × 100.",
        headers: [
          "Emp ID",
          "Employee",
          "Department",
          "Working Days",
          "Present",
          "Approved Leave",
          "Unplanned Abs",
          "Late Count",
          "Attendance %",
          "Absenteeism %",
        ],
        rows: metricsList.map(({ emp, m }) => [
          emp.employeeCode,
          emp.name,
          deptMap.get(emp.departmentId) ?? emp.departmentId,
          m.totalWorkingDays,
          m.presentEquivalent,
          m.approvedLeaveDays,
          m.unapprovedAbsences,
          m.lateCount,
          m.attendancePct,
          m.absenteeismRate,
        ]),
        totalsSummary: `Aggregate Avg Attendance: ${avgAttd}% · Total Unplanned Absences: ${totalAbs} · Total Late Flags: ${totalLate}`,
      };
    }

    if (reportType === "leave") {
      return {
        title: `Leave Summary Report — ${formatIsoMonthLabel(monthFilter)}`,
        subtitle: "Month-scoped approved leave taken vs current available balances (CL / SL / EL).",
        headers: [
          "Emp ID",
          "Employee",
          "Department",
          "CL Used",
          "CL Avail",
          "SL Used",
          "SL Avail",
          "EL Used",
          "EL Avail",
        ],
        rows: scopedEmployees.map((emp) => {
          const bals = getEmployeeLeaveBalances(
            emp.id,
            state.leaveEntitlements,
            state.leaveRequests
          );
          const monthApproved = state.leaveRequests.filter(
            (r) =>
              r.employeeId === emp.id &&
              r.status === "Approved" &&
              r.countedDates.some((d) => d.startsWith(monthFilter))
          );
          const usedInMonth = (type: "Casual" | "Sick" | "Earned") =>
            monthApproved
              .filter((r) => r.leaveType === type)
              .reduce(
                (acc, r) =>
                  acc +
                  (r.isHalfDay
                    ? 0.5
                    : r.countedDates.filter((d) => d.startsWith(monthFilter)).length),
                0
              );
          const cl = bals.find((b) => b.leaveType === "Casual")!;
          const sl = bals.find((b) => b.leaveType === "Sick")!;
          const el = bals.find((b) => b.leaveType === "Earned")!;
          return [
            emp.employeeCode,
            emp.name,
            deptMap.get(emp.departmentId) ?? emp.departmentId,
            usedInMonth("Casual"),
            cl.available,
            usedInMonth("Sick"),
            sl.available,
            usedInMonth("Earned"),
            el.available,
          ];
        }),
      };
    }

    if (reportType === "payroll") {
      const visibleIds = new Set(scopedEmployees.map((e) => e.id));
      const entries =
        sessionUser?.role === "MANAGER"
          ? []
          : state.payrollEntries.filter(
              (p) => p.month === monthFilter && visibleIds.has(p.employeeId)
            );
      const totalGross = entries.reduce((a, b) => a + b.grossSalary, 0);
      const totalNet = entries.reduce((a, b) => a + b.netSalary, 0);
      const totalPf = entries.reduce((a, b) => a + b.pfEmployee + b.pfEmployer, 0);
      const totalEsi = entries.reduce((a, b) => a + b.esiEmployee + b.esiEmployer, 0);

      return {
        title: `Payroll Summary Report — ${formatIsoMonthLabel(monthFilter)} (DEMO)`,
        subtitle:
          sessionUser?.role === "MANAGER"
            ? "Payroll financial reports are restricted by RBAC to HR Admin (or Employee self)."
            : "Monthly Gross, Net, PF (EE+ER), ESI (EE+ER), and LOP breakdown using Demo Rates.",
        headers: [
          "Emp ID",
          "Employee",
          "Gross (Demo)",
          "PF EE",
          "PF ER",
          "ESI EE",
          "ESI ER",
          "LOP Ded",
          "Net Pay (Demo)",
          "Status",
        ],
        rows: entries.map((p) => {
          const emp = scopedEmployees.find((e) => e.id === p.employeeId);
          return [
            emp?.employeeCode ?? p.employeeId,
            emp?.name ?? p.employeeId,
            p.grossSalary,
            p.pfEmployee,
            p.pfEmployer,
            p.esiEmployee,
            p.esiEmployer,
            p.lopDeduction,
            p.netSalary,
            p.status,
          ];
        }),
        totalsSummary:
          entries.length > 0
            ? `Gross Total: ${formatCurrencyINR(totalGross)} · Net Total: ${formatCurrencyINR(totalNet)} · Total PF (EE+ER): ${formatCurrencyINR(totalPf)} · Total ESI (EE+ER): ${formatCurrencyINR(totalEsi)}`
            : undefined,
      };
    }

    if (reportType === "new_joiners") {
      const joiners = scopedEmployees.filter(
        (emp) => emp.joiningDate >= fromDate && emp.joiningDate <= toDate
      );
      return {
        title: `New Joiners Report (${fromDate} to ${toDate})`,
        subtitle: "Tracks new joiners onboarded within the selected date window from database records.",
        headers: ["Emp ID", "Employee", "Department", "Joining Date", "Designation", "Type", "Status"],
        rows: joiners.map((emp) => [
          emp.employeeCode,
          emp.name,
          deptMap.get(emp.departmentId) ?? emp.departmentId,
          emp.joiningDate,
          emp.designation,
          emp.employmentType,
          emp.status,
        ]),
      };
    }

    // exits
    const exitedEmployees = scopedEmployees.filter(
      (emp) => emp.exitDate && emp.exitDate >= fromDate && emp.exitDate <= toDate
    );
    return {
      title: `Employee Exits Report (${fromDate} to ${toDate})`,
      subtitle: "Tracks employee exits and separations within the selected date window.",
      headers: ["Emp ID", "Employee", "Department", "Exit Date", "Joining Date", "Designation", "Status"],
      rows: exitedEmployees.map((emp) => [
        emp.employeeCode,
        emp.name,
        deptMap.get(emp.departmentId) ?? emp.departmentId,
        emp.exitDate ?? "—",
        emp.joiningDate,
        emp.designation,
        emp.status,
      ]),
    };
  }, [
    deptMap,
    fromDate,
    monthFilter,
    reportType,
    scopedEmployees,
    sessionUser?.role,
    state.attendanceRecords,
    state.leaveEntitlements,
    state.leaveRequests,
    state.payrollEntries,
    state.publicHolidays,
    state.workingDayPolicy,
    toDate,
  ]);

  const sortedRows = useMemo(() => {
    const idx = Math.min(sortColIdx, Math.max(0, dataset.headers.length - 1));
    return [...dataset.rows].sort((a, b) => {
      const av = a[idx];
      const bv = b[idx];
      if (typeof av === "number" && typeof bv === "number") {
        return sortAsc ? av - bv : bv - av;
      }
      return sortAsc
        ? String(av ?? "").localeCompare(String(bv ?? ""))
        : String(bv ?? "").localeCompare(String(av ?? ""));
    });
  }, [dataset.headers.length, dataset.rows, sortAsc, sortColIdx]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageRows = sortedRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const handleSort = (colIdx: number) => {
    if (sortColIdx === colIdx) setSortAsc((a) => !a);
    else {
      setSortColIdx(colIdx);
      setSortAsc(true);
    }
  };

  const handleExport = (format: "csv" | "xlsx") => {
    const slug = `hrms-${reportType}-report`;
    if (format === "csv") {
      downloadCsvFile(`${slug}.csv`, dataset.headers, sortedRows);
    } else {
      downloadXlsxFile(`${slug}.xlsx`, reportType.toUpperCase(), dataset.headers, sortedRows);
    }
    notify(`Exported ${dataset.title} (${format.toUpperCase()})`, "success");
  };

  const REPORT_TABS: Array<{ id: ReportType; label: string }> = [
    { id: "master", label: "Employee Master" },
    { id: "attendance", label: "Monthly Attendance" },
    { id: "leave", label: "Leave Summary" },
    { id: "payroll", label: "Payroll Summary" },
    { id: "new_joiners", label: "New Joiners" },
    { id: "exits", label: "Employee Exits" },
  ];

  return (
    <div className="space-y-5">
      {/* Report Type Selector */}
      <div className="no-print flex flex-wrap gap-2">
        {REPORT_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setReportType(t.id);
              setSortColIdx(0);
              setPage(1);
            }}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              reportType === t.id
                ? "bg-gradient-to-r from-[#064e3b] via-[#0f766e] to-[#0d9488] text-white shadow-md shadow-teal-700/20"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filters & Export Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="search"
              aria-label="Search report rows"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search employee or role..."
              className="rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <select
            aria-label="Filter report by department"
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="ALL">All Departments</option>
            {state.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          {reportType === "new_joiners" || reportType === "exits" ? (
            <div className="flex items-center gap-1.5 text-xs">
              <input
                type="date"
                aria-label="From date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
              />
              <span>to</span>
              <input
                type="date"
                aria-label="To date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          ) : reportType !== "master" ? (
            <input
              type="month"
              aria-label="Report month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
            />
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={sortedRows.length === 0}
            onClick={() => handleExport("csv")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            disabled={sortedRows.length === 0}
            onClick={() => handleExport("xlsx")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#064e3b] to-[#0d9488] px-3 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </button>
        </div>
      </div>

      {/* Printable Report Surface */}
      <div
        id="hrms-print-area"
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold">{dataset.title}</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {dataset.subtitle}
            </p>
            {dataset.totalsSummary && (
              <p className="mt-2 rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900 dark:bg-teal-950/60 dark:text-teal-200">
                {dataset.totalsSummary}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge label="DEMO" />
            {!isAdmin && <StatusBadge label={sessionUser?.role ?? "EMPLOYEE"} />}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              <tr>
                {dataset.headers.map((header, idx) => (
                  <th key={header} className="px-4 py-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => handleSort(idx)}
                      className="inline-flex items-center gap-1 hover:text-teal-700 dark:hover:text-teal-400"
                    >
                      {header}
                      <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {pageRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={dataset.headers.length}
                    className="px-6 py-10 text-center text-slate-500"
                  >
                    No report rows available for current filters or role permissions.
                  </td>
                </tr>
              ) : (
                pageRows.map((row, rIdx) => (
                  <tr
                    key={`${reportType}-${String(row[0] ?? rIdx)}-${rIdx}`}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/20"
                  >
                    {row.map((cell, cIdx) => {
                      const header = dataset.headers[cIdx];
                      const isCurrency =
                        reportType === "payroll" &&
                        typeof cell === "number" &&
                        cIdx >= 2 &&
                        cIdx <= 8;
                      return (
                        <td key={cIdx} className="px-4 py-3 tabular-nums">
                          {header === "Status" ? (
                            <StatusBadge label={String(cell)} />
                          ) : isCurrency ? (
                            formatCurrencyINR(cell)
                          ) : (
                            String(cell ?? "—")
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="no-print flex items-center justify-between border-t border-slate-200 px-5 py-3 text-xs text-slate-500 dark:border-slate-800">
          <span>
            Showing {pageRows.length} of {sortedRows.length} rows
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 px-2.5 py-1 disabled:opacity-40 dark:border-slate-700"
            >
              Prev
            </button>
            <span>
              Page {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-slate-200 px-2.5 py-1 disabled:opacity-40 dark:border-slate-700"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
