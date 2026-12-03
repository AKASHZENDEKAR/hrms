import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-guards";
import {
  computeAttendanceMetricsForEmployee,
  getEmployeeLeaveBalances,
} from "@/lib/hrms-engine";
import { loadFullStateFromDb, scopeWorkspaceForSession } from "@/lib/supabase/repository";
import { isSupabaseDbConfigured } from "@/lib/supabase/server";
import { isValidIsoDate } from "@/lib/validators";

export async function GET(req: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  if (!isSupabaseDbConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 400 });
  }

  try {
    const url = new URL(req.url);
    const reportType = url.searchParams.get("type") ?? "master";
    const monthFilter = url.searchParams.get("month") ?? "2026-11";
    const fromDate = url.searchParams.get("from") ?? "2026-01-01";
    const toDate = url.searchParams.get("to") ?? "2026-12-31";
    const deptFilter = url.searchParams.get("departmentId") ?? "ALL";

    if (
      (reportType === "attendance" || reportType === "leave" || reportType === "payroll") &&
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(monthFilter)
    ) {
      return NextResponse.json(
        { error: "Invalid month filter. Expected YYYY-MM format." },
        { status: 400 }
      );
    }
    if (
      (reportType === "new_joiners" || reportType === "exits") &&
      (!isValidIsoDate(fromDate) || !isValidIsoDate(toDate))
    ) {
      return NextResponse.json(
        { error: "Invalid date window. Expected YYYY-MM-DD dates for from and to." },
        { status: 400 }
      );
    }

    const full = await loadFullStateFromDb();
    const scoped = scopeWorkspaceForSession(full, auth.session);
    const deptMap = new Map(scoped.departments.map((d) => [d.id, d.name]));

    const employees = scoped.employees.filter(
      (e) => deptFilter === "ALL" || e.departmentId === deptFilter
    );

    if (reportType === "payroll" && auth.session.role === "MANAGER") {
      return NextResponse.json(
        { error: "Forbidden: Payroll reports are restricted by RBAC." },
        { status: 403 }
      );
    }

    if (reportType === "master") {
      return NextResponse.json({
        type: "master",
        source: "supabase",
        rows: employees.map((e) => ({
          employeeCode: e.employeeCode,
          name: e.name,
          department: deptMap.get(e.departmentId) ?? e.departmentId,
          designation: e.designation,
          employmentType: e.employmentType,
          joiningDate: e.joiningDate,
          email: e.email,
          status: e.status,
        })),
      });
    }

    if (reportType === "attendance") {
      return NextResponse.json({
        type: "attendance",
        source: "supabase",
        month: monthFilter,
        rows: employees.map((emp) => {
          const m = computeAttendanceMetricsForEmployee(
            emp.id,
            monthFilter,
            scoped.attendanceRecords,
            scoped.workingDayPolicy,
            scoped.publicHolidays
          );
          return {
            employeeCode: emp.employeeCode,
            name: emp.name,
            department: deptMap.get(emp.departmentId) ?? emp.departmentId,
            ...m,
          };
        }),
      });
    }

    if (reportType === "leave") {
      return NextResponse.json({
        type: "leave",
        source: "supabase",
        month: monthFilter,
        rows: employees.map((emp) => {
          const monthApproved = scoped.leaveRequests.filter(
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
          return {
            employeeCode: emp.employeeCode,
            name: emp.name,
            department: deptMap.get(emp.departmentId) ?? emp.departmentId,
            monthUsed: {
              Casual: usedInMonth("Casual"),
              Sick: usedInMonth("Sick"),
              Earned: usedInMonth("Earned"),
            },
            balances: getEmployeeLeaveBalances(
              emp.id,
              scoped.leaveEntitlements,
              scoped.leaveRequests
            ),
          };
        }),
      });
    }

    if (reportType === "payroll") {
      const empIds = new Set(employees.map((e) => e.id));
      return NextResponse.json({
        type: "payroll",
        source: "supabase",
        month: monthFilter,
        rows: scoped.payrollEntries.filter(
          (p) => p.month === monthFilter && empIds.has(p.employeeId)
        ),
      });
    }

    if (reportType === "new_joiners") {
      return NextResponse.json({
        type: "new_joiners",
        source: "supabase",
        rows: employees
          .filter((e) => e.joiningDate >= fromDate && e.joiningDate <= toDate)
          .map((e) => ({
            employeeCode: e.employeeCode,
            name: e.name,
            department: deptMap.get(e.departmentId) ?? e.departmentId,
            joiningDate: e.joiningDate,
            designation: e.designation,
            status: e.status,
          })),
      });
    }

    if (reportType === "exits") {
      return NextResponse.json({
        type: "exits",
        source: "supabase",
        rows: employees
          .filter((e) => e.exitDate && e.exitDate >= fromDate && e.exitDate <= toDate)
          .map((e) => ({
            employeeCode: e.employeeCode,
            name: e.name,
            department: deptMap.get(e.departmentId) ?? e.departmentId,
            exitDate: e.exitDate,
            designation: e.designation,
            status: e.status,
          })),
      });
    }

    return NextResponse.json({ error: "Unsupported report type." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate database report." },
      { status: 500 }
    );
  }
}
