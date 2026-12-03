import assert from "node:assert/strict";
import test from "node:test";
import {
  authenticateEmployeeRecord,
  authenticateWorkspaceEmployee,
  createSessionToken,
  verifySessionToken,
} from "../src/lib/auth";
import { sanitizeSpreadsheetCell } from "../src/lib/export";
import {
  DEFAULT_ONBOARDING_DOC_TYPES,
  calculateLeaveBusinessDays,
  calculatePayrollEntry,
  computeAttendanceMetricsForEmployee,
  computeMonthScheduleStats,
  createOnboardingBundleForEmployee,
  formatIsoMonthLabel,
  generateDemoPortalPasscode,
  getEmployeeLeaveBalances,
  maskEmployeeForRole,
  scopeHrmsStateForSession,
  syncApprovedLeaveToAttendance,
} from "../src/lib/hrms-engine";
import {
  computeOnboardingSummaryRow,
  computeUsedLeaveTotals,
  mapAttendanceToDb,
  mapDbAttendance,
  mapDbEmployee,
  mapDbLeaveRequest,
  mapDbPayroll,
  mapEmployeeToDb,
  mapLeaveRequestToDb,
  mapPayrollToDb,
} from "../src/lib/supabase/mappers";
import { isValidIsoDate } from "../src/lib/validators";
import {
  SEED_EMPLOYEES,
  SEED_HOLIDAYS,
  SEED_PAYROLL_CONFIG,
  SEED_WORKING_POLICY,
  createInitialHrmsState,
} from "../src/lib/seed-data";

test("Schedule stats compute 24 working days in Nov 2026 (30d - 5 Sundays - 1 Holiday)", () => {
  const stats = computeMonthScheduleStats(
    "2026-11",
    SEED_WORKING_POLICY,
    SEED_HOLIDAYS
  );
  assert.equal(stats.totalCalendarDays, 30);
  assert.equal(stats.weeklyOffCount, 5);
  assert.equal(stats.publicHolidayCount, 1);
  assert.equal(stats.totalWorkingDays, 24);
});

test("Attendance % matches 22/24 = 91.7% and 20/24 = 83.3%", () => {
  const state = createInitialHrmsState();
  const aliceMetrics = computeAttendanceMetricsForEmployee(
    "emp-003",
    "2026-11",
    state.attendanceRecords,
    state.workingDayPolicy,
    state.publicHolidays
  );
  assert.equal(aliceMetrics.totalWorkingDays, 24);
  assert.equal(aliceMetrics.presentEquivalent, 22);
  assert.equal(aliceMetrics.attendancePct, 91.7);

  const aaravMetrics = computeAttendanceMetricsForEmployee(
    "emp-004",
    "2026-11",
    state.attendanceRecords,
    state.workingDayPolicy,
    state.publicHolidays
  );
  assert.equal(aaravMetrics.presentEquivalent, 20);
  assert.equal(aaravMetrics.unapprovedAbsences, 4);
  assert.equal(aaravMetrics.attendancePct, 83.3);
});

test("Leave spanning public holiday excludes holiday and supports 0.5 half-day", () => {
  const spanCalc = calculateLeaveBusinessDays({
    startDate: "2026-11-10",
    endDate: "2026-11-12",
    isHalfDay: false,
    policy: SEED_WORKING_POLICY,
    holidays: SEED_HOLIDAYS,
  });
  assert.equal(spanCalc.durationDays, 2);
  assert.deepEqual(spanCalc.excludedDates, ["2026-11-11"]);

  const halfCalc = calculateLeaveBusinessDays({
    startDate: "2026-11-16",
    endDate: "2026-11-16",
    isHalfDay: true,
    policy: SEED_WORKING_POLICY,
    holidays: SEED_HOLIDAYS,
  });
  assert.equal(halfCalc.durationDays, 0.5);
});

test("Leave balance deducts approved leave and tracks pending holds separately", () => {
  const state = createInitialHrmsState();
  // emp-005 has 2 days Approved Earned Leave (lv-101) out of 15
  const priyaBals = getEmployeeLeaveBalances(
    "emp-005",
    state.leaveEntitlements,
    state.leaveRequests
  );
  const priyaEl = priyaBals.find((b) => b.leaveType === "Earned")!;
  assert.equal(priyaEl.used, 2);
  assert.equal(priyaEl.available, 13);

  // emp-003 has 2 days Pending Sick Leave (lv-103) out of 8
  const aliceBals = getEmployeeLeaveBalances(
    "emp-003",
    state.leaveEntitlements,
    state.leaveRequests
  );
  const aliceSl = aliceBals.find((b) => b.leaveType === "Sick")!;
  assert.equal(aliceSl.used, 0);
  assert.equal(aliceSl.pendingHold, 2);
  assert.equal(aliceSl.available, 6);
});

test("Payroll calculates PF 12%, ESI 0.75% when <= 21k, skips ESI > 21k, and computes 1/26 LOP", () => {
  const alice = SEED_EMPLOYEES.find((e) => e.id === "emp-003")!; // Gross 30,000 (Basic 18k)
  const payAlice = calculatePayrollEntry({
    employee: alice,
    month: "2026-11",
    lopDays: 1,
    config: { ...SEED_PAYROLL_CONFIG, professionalTaxDemo: 0 },
    actorName: "Test",
  });
  assert.equal(payAlice.grossSalary, 30000);
  assert.equal(payAlice.pfEmployee, 2160);
  assert.equal(payAlice.esiEmployee, 0); // > 21,000 exempt
  assert.equal(payAlice.lopDeduction, 1154); // round(30000 / 26)
  assert.equal(payAlice.netSalary, 30000 - 2160 - 1154);

  const aarav = SEED_EMPLOYEES.find((e) => e.id === "emp-004")!; // Gross 20,000 (Basic 12k)
  const payAarav = calculatePayrollEntry({
    employee: aarav,
    month: "2026-11",
    lopDays: 0,
    config: SEED_PAYROLL_CONFIG,
    actorName: "Test",
  });
  assert.equal(payAarav.grossSalary, 20000);
  assert.equal(payAarav.pfEmployee, 1440);
  assert.equal(payAarav.esiEmployee, 150);
  assert.equal(payAarav.esiEmployer, 650);
});

test("Signed session tokens reject tampered signatures and CSV export neutralizes formula injection", () => {
  const token = createSessionToken({
    id: "usr-admin-01",
    employeeId: "emp-001",
    name: "Jane Smith (DEMO)",
    email: "jane.smith@example.com",
    role: "HR_ADMIN",
    departmentId: "dept-hr",
    title: "HR Admin",
  });
  const verified = verifySessionToken(token);
  assert.equal(verified?.role, "HR_ADMIN");
  assert.equal(verifySessionToken(`${token}tampered`), null);

  assert.equal(sanitizeSpreadsheetCell("=CMD('calc')"), "'=CMD('calc')");
  assert.equal(sanitizeSpreadsheetCell("+SUM(A1:A2)"), "'+SUM(A1:A2)");
  assert.equal(sanitizeSpreadsheetCell("Jane Smith"), "Jane Smith");
});

test("Cancelling an approved leave restores balance and reverts Attendance LE markers", () => {
  const state = createInitialHrmsState();
  const approvedReq = state.leaveRequests.find((r) => r.id === "lv-101")!;
  const revertedRecords = syncApprovedLeaveToAttendance({
    leave: approvedReq,
    mode: "revert",
    records: state.attendanceRecords,
    policy: state.workingDayPolicy,
    holidays: state.publicHolidays,
    actorName: "Test Admin",
  });

  const nov10 = revertedRecords.find(
    (r) => r.employeeId === "emp-005" && r.date === "2026-11-10"
  );
  assert.equal(nov10?.status, "P");

  const updatedRequests = state.leaveRequests.map((r) =>
    r.id === "lv-101" ? { ...r, status: "Cancelled" as const } : r
  );
  const bals = getEmployeeLeaveBalances(
    "emp-005",
    state.leaveEntitlements,
    updatedRequests
  );
  assert.equal(bals.find((b) => b.leaveType === "Earned")?.available, 15);
});

test("Approved weekend override (P_WO) increments present days", () => {
  const state = createInitialHrmsState();
  const withOverride = state.attendanceRecords.map((r) =>
    r.employeeId === "emp-004" && r.date === "2026-11-01"
      ? { ...r, status: "P_WO" as const, approvedOverride: true }
      : r
  );
  const metrics = computeAttendanceMetricsForEmployee(
    "emp-004",
    "2026-11",
    withOverride,
    state.workingDayPolicy,
    state.publicHolidays
  );
  assert.equal(metrics.presentEquivalent, 21);
  assert.equal(metrics.weekendOverrides, 1);
});

test("Demo portal passcode generation and RBAC masking protect credentials", () => {
  assert.equal(generateDemoPortalPasscode("DEMO-EMP-111"), "DEMO-EMP-111");
  assert.equal(generateDemoPortalPasscode("EMP-201"), "DEMO-EMP-201");

  const sampleEmp = SEED_EMPLOYEES.find((e) => e.id === "emp-004") ?? SEED_EMPLOYEES[0];
  assert.ok(sampleEmp.demoPortalPasscode);

  const adminView = maskEmployeeForRole(sampleEmp, "HR_ADMIN", "emp-001");
  const selfView = maskEmployeeForRole(sampleEmp, "EMPLOYEE", sampleEmp.id);
  const managerView = maskEmployeeForRole(sampleEmp, "MANAGER", "emp-002");
  const peerView = maskEmployeeForRole(sampleEmp, "EMPLOYEE", "emp-003");

  assert.equal(adminView.demoPortalPasscode, sampleEmp.demoPortalPasscode);
  assert.equal(selfView.demoPortalPasscode, sampleEmp.demoPortalPasscode);
  assert.equal(managerView.demoPortalPasscode, "RESTRICTED");
  assert.equal(peerView.demoPortalPasscode, "RESTRICTED");
});

test("Newly onboarded active employee signs into self-service strictly as EMPLOYEE", () => {
  const newHire = {
    ...SEED_EMPLOYEES[0],
    id: "emp-999",
    employeeCode: "DEMO-EMP-999",
    name: "Kabir Rao (DEMO)",
    email: "kabir.rao@example.com",
    designation: "QA Engineer",
    departmentId: "dept-it",
    status: "Active" as const,
    demoPortalPasscode: generateDemoPortalPasscode("DEMO-EMP-999"),
  };
  const candidates = [...SEED_EMPLOYEES, newHire];

  const byEmail = authenticateWorkspaceEmployee(
    "kabir.rao@example.com",
    "DEMO-EMP-999",
    candidates
  );
  assert.ok(byEmail);
  assert.equal(byEmail.role, "EMPLOYEE");
  assert.equal(byEmail.employeeId, "emp-999");

  const byCode = authenticateWorkspaceEmployee("DEMO-EMP-999", "DEMO-EMP-999", candidates);
  assert.ok(byCode);
  assert.equal(byCode.role, "EMPLOYEE");

  assert.equal(
    authenticateWorkspaceEmployee("kabir.rao@example.com", "WRONG-PASS", candidates),
    null
  );

  const exitedHire = {
    ...newHire,
    id: "emp-998",
    employeeCode: "DEMO-EMP-998",
    email: "exited.demo@example.com",
    status: "Exited" as const,
    demoPortalPasscode: generateDemoPortalPasscode("DEMO-EMP-998"),
  };
  assert.equal(
    authenticateWorkspaceEmployee(
      exitedHire.email,
      exitedHire.demoPortalPasscode,
      [...candidates, exitedHire]
    ),
    null
  );

  // Reject impersonation fallback for reserved DEMO_ACCOUNTS and malformed payloads
  const spoofAdminCandidate = {
    ...newHire,
    id: "emp-001",
    employeeCode: "DEMO-HR-2026",
    email: "jane.smith@example.com",
    demoPortalPasscode: "FORGED-PASS",
  };
  assert.equal(
    authenticateWorkspaceEmployee("jane.smith@example.com", "FORGED-PASS", [
      spoofAdminCandidate,
    ]),
    null
  );
  assert.equal(
    authenticateWorkspaceEmployee("bad@example.com", "ANY", [
      {
        ...newHire,
        id: 123 as unknown as string,
        email: null as unknown as string,
      },
    ]),
    null
  );
});

test("Calendar date validator, safe month formatter, and future leave revert guards", () => {
  assert.equal(isValidIsoDate("2026-11-30"), true);
  assert.equal(isValidIsoDate("2026-02-30"), false);
  assert.equal(formatIsoMonthLabel("invalid"), "invalid");

  const state = createInitialHrmsState();
  const futureLeave = {
    ...state.leaveRequests[0],
    id: "lv-future-test",
    employeeId: "emp-003",
    startDate: "2026-12-10",
    endDate: "2026-12-10",
    isHalfDay: false,
    durationDays: 1,
    countedDates: ["2026-12-10"],
    excludedDates: [],
    status: "Approved" as const,
  };
  const applied = syncApprovedLeaveToAttendance({
    leave: futureLeave,
    mode: "apply",
    records: state.attendanceRecords,
    policy: state.workingDayPolicy,
    holidays: state.publicHolidays,
    actorName: "Test Admin",
  });
  assert.equal(
    applied.find((r) => r.employeeId === "emp-003" && r.date === "2026-12-10")?.status,
    "LE"
  );

  const reverted = syncApprovedLeaveToAttendance({
    leave: futureLeave,
    mode: "revert",
    records: applied,
    policy: state.workingDayPolicy,
    holidays: state.publicHolidays,
    actorName: "Test Admin",
  });
  assert.equal(
    reverted.find((r) => r.employeeId === "emp-003" && r.date === "2026-12-10"),
    undefined
  );
});

test("Supabase PostgreSQL row mappers preserve integrity, onboarding completion & RBAC scopes", () => {
  assert.ok(DEFAULT_ONBOARDING_DOC_TYPES.includes("Educational Certificate (Demo)"));
  const state = createInitialHrmsState();

  const dbEmp = mapEmployeeToDb(SEED_EMPLOYEES[3]);
  const rtEmp = mapDbEmployee(dbEmp);
  assert.equal(rtEmp.employeeCode, SEED_EMPLOYEES[3].employeeCode);
  assert.equal(rtEmp.salaryStructure.basic, SEED_EMPLOYEES[3].salaryStructure.basic);

  const dbAtt = mapAttendanceToDb(state.attendanceRecords[0]);
  assert.equal(mapDbAttendance(dbAtt).status, state.attendanceRecords[0].status);

  const dbLeave = mapLeaveRequestToDb(state.leaveRequests[0]);
  assert.deepEqual(mapDbLeaveRequest(dbLeave).countedDates, state.leaveRequests[0].countedDates);

  const dbPayroll = mapPayrollToDb(state.payrollEntries[0]);
  assert.equal(mapDbPayroll(dbPayroll).netSalary, state.payrollEntries[0].netSalary);

  const usedTotals = computeUsedLeaveTotals("emp-005", state.leaveRequests);
  assert.equal(usedTotals.earnedUsed, 2);

  const freshBundle = createOnboardingBundleForEmployee("emp-new-1", "Admin");
  assert.equal(freshBundle.docs.length, 7);
  const notStarted = computeOnboardingSummaryRow("emp-new-1", freshBundle.docs, freshBundle.tasks, "Admin");
  assert.equal(notStarted.completion_status, "Not Started");

  const doneDocs = freshBundle.docs.map((d) => ({ ...d, status: "Verified" as const }));
  const doneTasks = freshBundle.tasks.map((t) => ({ ...t, completed: true }));
  const completed = computeOnboardingSummaryRow("emp-new-1", doneDocs, doneTasks, "Admin");
  assert.equal(completed.completion_status, "Completed");
  assert.equal(completed.docs_progress, 100);
  assert.equal(completed.induction_progress, 100);

  // Verify server RBAC scoping strips payroll and other employees for Manager / Employee
  const mgrScoped = scopeHrmsStateForSession(state, {
    employeeId: "emp-002",
    name: "John Doe (DEMO)",
    role: "MANAGER",
    departmentId: "dept-it",
  });
  assert.equal(mgrScoped.payrollEntries.length, 0);
  assert.ok(mgrScoped.employees.every((e) => e.departmentId === "dept-it"));

  const empScoped = scopeHrmsStateForSession(state, {
    employeeId: "emp-003",
    name: "Alice Johnson (DEMO)",
    role: "EMPLOYEE",
    departmentId: "dept-it",
  });
  assert.equal(empScoped.employees.length, 1);
  assert.ok(empScoped.payrollEntries.every((p) => p.employeeId === "emp-003"));

  // Verify DB employee login helper enforces active status & live department changes
  const activeManager = {
    ...SEED_EMPLOYEES[1],
    id: "emp-002",
    email: "john.doe@example.com",
    departmentId: "dept-ops",
    status: "Active" as const,
  };
  const mgrSession = authenticateEmployeeRecord(activeManager, "DEMO-MGR-2026");
  assert.equal(mgrSession?.role, "MANAGER");
  assert.equal(mgrSession?.departmentId, "dept-ops");

  const exitedEmp = { ...SEED_EMPLOYEES[2], id: "emp-003", status: "Exited" as const };
  assert.equal(authenticateEmployeeRecord(exitedEmp, "DEMO-EMP-2026"), null);
});
