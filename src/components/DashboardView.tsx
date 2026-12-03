"use client";

import React, { useMemo } from "react";
import {
  Activity,
  ArrowRight,
  CalendarCheck,
  CalendarClock,
  CircleCheck,
  Clock,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import {
  AccessibleBarTrendChart,
  DepartmentDistributionChart,
} from "@/components/ui/AccessibleCharts";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useHrms } from "@/context/HrmsContext";
import {
  computeAttendanceMetricsForEmployee,
  formatCurrencyINR,
  roundTo,
} from "@/lib/hrms-engine";
import { DEMO_ACTIVE_MONTH } from "@/lib/seed-data";

export function DashboardView() {
  const {
    sessionUser,
    state,
    visibleEmployees,
    setActiveTab,
    recordAttendanceEvent,
    transitionLeave,
  } = useHrms();

  const activeEmployees = useMemo(
    () => visibleEmployees.filter((e) => e.status === "Active"),
    [visibleEmployees]
  );

  const attendanceMetrics = useMemo(
    () =>
      activeEmployees.map((emp) => ({
        emp,
        metrics: computeAttendanceMetricsForEmployee(
          emp.id,
          DEMO_ACTIVE_MONTH,
          state.attendanceRecords,
          state.workingDayPolicy,
          state.publicHolidays
        ),
      })),
    [activeEmployees, state.attendanceRecords, state.publicHolidays, state.workingDayPolicy]
  );

  const avgAttendancePct = useMemo(() => {
    if (attendanceMetrics.length === 0) return 0;
    const sum = attendanceMetrics.reduce((acc, item) => acc + item.metrics.attendancePct, 0);
    return roundTo(sum / attendanceMetrics.length, 1);
  }, [attendanceMetrics]);

  const pendingLeaves = useMemo(() => {
    const visibleIds = new Set(visibleEmployees.map((e) => e.id));
    return state.leaveRequests.filter(
      (r) => r.status === "Pending" && visibleIds.has(r.employeeId)
    );
  }, [state.leaveRequests, visibleEmployees]);

  const monthPayrollSummary = useMemo(() => {
    const visibleIds = new Set(visibleEmployees.map((e) => e.id));
    const entries = state.payrollEntries.filter(
      (p) => p.month === DEMO_ACTIVE_MONTH && visibleIds.has(p.employeeId)
    );
    const totalNet = entries.reduce((acc, p) => acc + p.netSalary, 0);
    return { count: entries.length, totalNet };
  }, [state.payrollEntries, visibleEmployees]);

  const deptBreakdown = useMemo(() => {
    const palette = [
      "bg-teal-600",
      "bg-emerald-600",
      "bg-amber-500",
      "bg-cyan-600",
      "bg-slate-600",
    ];
    return state.departments
      .map((dept, idx) => ({
        label: dept.name,
        count: visibleEmployees.filter((e) => e.departmentId === dept.id).length,
        colorClass: palette[idx % palette.length],
      }))
      .filter((item) => sessionUser?.role === "HR_ADMIN" || item.count > 0);
  }, [sessionUser?.role, state.departments, visibleEmployees]);

  const scopedAuditLogs = useMemo(() => {
    if (sessionUser?.role === "HR_ADMIN") return state.auditLogs;
    const visibleIds = new Set(visibleEmployees.map((e) => e.id));
    return state.auditLogs.filter(
      (log) =>
        log.actorId === sessionUser?.employeeId ||
        visibleIds.has(log.entityId)
    );
  }, [sessionUser?.employeeId, sessionUser?.role, state.auditLogs, visibleEmployees]);

  const attendanceChartData = useMemo(() => {
    if (sessionUser?.role === "EMPLOYEE") {
      const me = attendanceMetrics[0];
      if (!me) return [];
      return [
        { label: "Present", value: me.metrics.presentEquivalent, detail: "Effective days" },
        { label: "Leave", value: me.metrics.approvedLeaveDays, detail: "Approved leave" },
        { label: "Absent", value: me.metrics.unapprovedAbsences, detail: "Unplanned LOP" },
        { label: "Late", value: me.metrics.lateCount, detail: "Late check-ins" },
      ];
    }
    return state.departments.map((dept) => {
      const deptEmps = attendanceMetrics.filter((m) => m.emp.departmentId === dept.id);
      const avg =
        deptEmps.length > 0
          ? roundTo(
              deptEmps.reduce((a, b) => a + b.metrics.attendancePct, 0) / deptEmps.length,
              1
            )
          : 0;
      return {
        label: dept.code,
        value: avg,
        detail: `${dept.name} (${deptEmps.length} active)`,
      };
    });
  }, [attendanceMetrics, sessionUser?.role, state.departments]);

  const selfEmployee = state.employees.find((e) => e.id === sessionUser?.employeeId);
  const todayIso = "2026-12-02";
  const selfTodayRecord = state.attendanceRecords.find(
    (r) => r.employeeId === sessionUser?.employeeId && r.date === todayIso
  );

  const handleQuickCheck = async (type: "check_in" | "check_out") => {
    if (!selfEmployee) return;
    await recordAttendanceEvent({
      employee: selfEmployee,
      date: todayIso,
      type,
      timeLocal: type === "check_in" ? "09:28" : "18:30",
      source: "Web Portal",
    });
  };

  return (
    <div className="space-y-6">
      {/* Demo Environment Hero Banner */}
      <div className="relative flex flex-col justify-between gap-4 overflow-hidden rounded-3xl bg-gradient-to-br from-[#053b2e] via-[#0b5c4d] to-[#0d9488] p-6 text-white shadow-xl shadow-teal-900/20 sm:flex-row sm:items-center">
        <div className="pointer-events-none absolute -top-20 -right-16 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-52 w-52 rounded-full bg-amber-400/15 blur-2xl" />
        <div className="relative z-10">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-amber-400 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-950 shadow-xs">
              DEMO WORKSPACE
            </span>
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-100">
              HRMS Practical Assessment Suite
            </span>
          </div>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-white">
            Welcome back, <span className="text-amber-300">{sessionUser?.name}</span>
          </h2>
          <p className="mt-1 text-xs text-emerald-50/90">
            Active Role:{" "}
            <span className="font-semibold text-white">{sessionUser?.title}</span> · Viewing{" "}
            {visibleEmployees.length} scoped profile(s).
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2.5">
          {selfEmployee && !selfTodayRecord?.checkIn && (
            <button
              type="button"
              onClick={() => handleQuickCheck("check_in")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-md transition hover:-translate-y-0.5 hover:bg-amber-300"
            >
              <Clock className="h-4 w-4" />
              Quick Check-In (Dec 2)
            </button>
          )}
          {selfEmployee && selfTodayRecord?.checkIn && !selfTodayRecord?.checkOut && (
            <button
              type="button"
              onClick={() => handleQuickCheck("check_out")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-white shadow-md transition hover:-translate-y-0.5 hover:bg-emerald-400"
            >
              <CircleCheck className="h-4 w-4" />
              Quick Check-Out (Dec 2)
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveTab("evaluation")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white backdrop-blur-xs transition hover:-translate-y-0.5 hover:bg-white/20"
          >
            Assessment Notes
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="saas-card rounded-2xl border border-slate-200/80 bg-white p-5 hover:-translate-y-0.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {sessionUser?.role === "EMPLOYEE" ? "My Profile Status" : "Active Employees"}
            </span>
            <span className="rounded-lg bg-teal-50 p-2 text-teal-700 dark:bg-teal-950 dark:text-teal-400">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums">
            {sessionUser?.role === "EMPLOYEE"
              ? selfEmployee?.status ?? "Active"
              : activeEmployees.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {sessionUser?.role === "HR_ADMIN"
              ? `${state.employees.length} total incl. exited`
              : sessionUser?.role === "MANAGER"
                ? "Department scope only"
                : selfEmployee?.designation}
          </p>
        </div>

        <div className="saas-card rounded-2xl border border-slate-200/80 bg-white p-5 hover:-translate-y-0.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Avg Attendance (Nov 2026)
            </span>
            <span className="rounded-lg bg-emerald-50 p-2 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
              <CalendarCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums">{avgAttendancePct}%</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Policy: {state.workingDayPolicy.shiftStart} start ·{" "}
            {state.workingDayPolicy.graceMinutes}m grace
          </p>
        </div>

        <div className="saas-card rounded-2xl border border-slate-200/80 bg-white p-5 hover:-translate-y-0.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Pending Leave Requests
            </span>
            <span className="rounded-lg bg-amber-50 p-2 text-amber-600 dark:bg-amber-950 dark:text-amber-400">
              <CalendarClock className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums">{pendingLeaves.length}</p>
          <button
            type="button"
            onClick={() => setActiveTab("leave")}
            className="mt-1 text-xs font-medium text-teal-700 hover:underline dark:text-teal-400"
          >
            Open leave approvals →
          </button>
        </div>

        <div className="saas-card rounded-2xl border border-slate-200/80 bg-white p-5 hover:-translate-y-0.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Net Demo Payroll (Nov)
            </span>
            <span className="rounded-lg bg-teal-50 p-2 text-teal-600 dark:bg-teal-950 dark:text-teal-400">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums">
            {sessionUser?.role === "MANAGER"
              ? "Restricted"
              : formatCurrencyINR(monthPayrollSummary.totalNet)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {sessionUser?.role === "MANAGER"
              ? "Salary data hidden by RBAC"
              : `${monthPayrollSummary.count} demo payslip(s)`}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <AccessibleBarTrendChart
            title={
              sessionUser?.role === "EMPLOYEE"
                ? "My November 2026 Attendance Breakdown"
                : "Attendance % by Department (Nov 2026)"
            }
            subtitle="Hover bars for details or switch to Table View for screen-reader inspection"
            data={attendanceChartData}
            unit={sessionUser?.role === "EMPLOYEE" ? "d" : "%"}
            maxValue={sessionUser?.role === "EMPLOYEE" ? 26 : 100}
          />
        </div>
        <div className="lg:col-span-5">
          <DepartmentDistributionChart
            title="Organization Headcount by Department"
            items={deptBreakdown}
          />
        </div>
      </div>

      {/* Bottom Action & Audit Row */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="saas-card rounded-2xl border border-slate-200/80 bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-base font-semibold">Pending Leave Queue</h3>
            <button
              type="button"
              onClick={() => setActiveTab("leave")}
              className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-400"
            >
              View all
            </button>
          </div>
          {pendingLeaves.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
              No pending leave requests in your scope.
            </p>
          ) : (
            <div className="space-y-2.5">
              {pendingLeaves.slice(0, 4).map((req) => {
                const emp = state.employees.find((e) => e.id === req.employeeId);
                const canApprove =
                  sessionUser?.role === "HR_ADMIN" ||
                  (sessionUser?.role === "MANAGER" &&
                    emp?.departmentId === sessionUser.departmentId &&
                    emp?.id !== sessionUser.employeeId);
                return (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 p-3 dark:border-slate-800"
                  >
                    <div>
                      <p className="text-sm font-medium">{emp?.name ?? req.employeeId}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {req.leaveType} · {req.durationDays}d ({req.startDate} → {req.endDate})
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge label={req.status} />
                      {canApprove && (
                        <button
                          type="button"
                          onClick={() =>
                            transitionLeave({ leaveId: req.id, targetStatus: "Approved" })
                          }
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          Approve
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="saas-card rounded-2xl border border-slate-200/80 bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <h3 className="text-base font-semibold">Recent Audit Trail</h3>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              Actor & Timestamp Logged
            </span>
          </div>
          <div className="space-y-2.5">
            {scopedAuditLogs.slice(0, 5).map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-slate-100 px-3 py-2.5 text-xs dark:border-slate-800"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {log.action}
                  </span>
                  <span className="tabular-nums text-[11px] text-slate-400">
                    {log.timestamp.slice(0, 16).replace("T", " ")}
                  </span>
                </div>
                <p className="mt-0.5 text-slate-600 dark:text-slate-300">{log.summary}</p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  By {log.actorName} ({log.actorRole})
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
