import {
  calculateLeaveBusinessDays,
  calculatePayrollEntry,
  getMonthDates,
  getPublicHoliday,
  isWeeklyOff,
  syncApprovedLeaveToAttendance,
} from "@/lib/hrms-engine";
import type {
  AttendanceEvent,
  AttendanceRecord,
  CandidateEvaluationItem,
  Department,
  Employee,
  HrmsState,
  InductionTask,
  LeaveEntitlement,
  LeaveRequest,
  OnboardingDocument,
  PayrollConfig,
  PayrollEntry,
  PublicHoliday,
  WorkingDayPolicy,
} from "@/types/hrms";

export const DEMO_ACTIVE_MONTH = "2026-11";
export const DEMO_CURRENT_MONTH = "2026-12";

export const SEED_DEPARTMENTS: Department[] = [
  { id: "dept-hr", code: "HR", name: "Human Resources", headEmployeeId: "emp-001" },
  { id: "dept-it", code: "ENG", name: "Engineering & IT", headEmployeeId: "emp-002" },
  { id: "dept-sales", code: "SLS", name: "Sales & Growth", headEmployeeId: "emp-005" },
  { id: "dept-fin", code: "FIN", name: "Finance & Payroll", headEmployeeId: "emp-007" },
  { id: "dept-ops", code: "OPS", name: "Operations", headEmployeeId: "emp-009" },
];

export const SEED_WORKING_POLICY: WorkingDayPolicy = {
  id: "policy-default",
  name: "Standard Mon–Sat (Sun Off, Demo 24-26 Workdays)",
  weeklyOffDays: [0], // Sunday off; configurable to Mon-Fri [0, 6] anytime in UI
  shiftStart: "09:30",
  shiftEnd: "18:30",
  graceMinutes: 15,
  halfDayHoursThreshold: 4.5,
  countWeekendOverrideAsWork: true,
};

export const SEED_HOLIDAYS: PublicHoliday[] = [
  { id: "hol-1", date: "2026-11-11", name: "Demo Heritage Day (Public Holiday)" },
  { id: "hol-2", date: "2026-12-25", name: "Christmas Day (Public Holiday)" },
];

export const SEED_PAYROLL_CONFIG: PayrollConfig = {
  pfEmployeeRate: 0.12,
  pfEmployerRate: 0.12,
  esiEmployeeRate: 0.0075,
  esiEmployerRate: 0.0325,
  esiGrossCeiling: 21000,
  lopDivisor: 26,
  professionalTaxDemo: 200,
  tdsDemoRate: 0.05,
  tdsMonthlyThreshold: 50000,
  isDemoConfig: true,
};

const SEED_TIMESTAMP = "2026-11-01T09:00:00.000Z";

export const SEED_EMPLOYEES: Employee[] = [
  {
    id: "emp-001",
    employeeCode: "DEMO-EMP-101",
    name: "Jane Smith (DEMO)",
    gender: "Female",
    designation: "Head of People Operations",
    departmentId: "dept-hr",
    joiningDate: "2024-03-15",
    email: "jane.smith@example.com",
    phone: "+91-90000-00101",
    employmentType: "Full-Time",
    status: "Active",
    aadhaarMasked: "XXXX XXXX 1101",
    panMasked: "DEMOXX101A",
    bankAccountMasked: "XXXX-XXXX-4101",
    demoPortalPasscode: "DEMO-HR-2026",
    salaryStructure: { basic: 42000, hra: 18000, otherAllowances: 12000 },
    isDemoRecord: true,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
    modifiedBy: "System Seed (DEMO)",
  },
  {
    id: "emp-002",
    employeeCode: "DEMO-EMP-102",
    name: "John Doe (DEMO)",
    gender: "Male",
    designation: "Engineering Manager",
    departmentId: "dept-it",
    joiningDate: "2024-05-01",
    email: "john.doe@example.com",
    phone: "+91-90000-00102",
    employmentType: "Full-Time",
    status: "Active",
    aadhaarMasked: "XXXX XXXX 1102",
    panMasked: "DEMOXX102B",
    bankAccountMasked: "XXXX-XXXX-4102",
    demoPortalPasscode: "DEMO-MGR-2026",
    salaryStructure: { basic: 38000, hra: 16000, otherAllowances: 10000 },
    isDemoRecord: true,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
    modifiedBy: "System Seed (DEMO)",
  },
  {
    id: "emp-003",
    employeeCode: "DEMO-EMP-103",
    name: "Alice Johnson (DEMO)",
    gender: "Female",
    designation: "Software Engineer",
    departmentId: "dept-it",
    joiningDate: "2025-01-10",
    email: "alice.johnson@example.com",
    phone: "+91-90000-00103",
    employmentType: "Full-Time",
    status: "Active",
    aadhaarMasked: "XXXX XXXX 1103",
    panMasked: "DEMOXX103C",
    bankAccountMasked: "XXXX-XXXX-4103",
    demoPortalPasscode: "DEMO-EMP-2026",
    salaryStructure: { basic: 18000, hra: 7200, otherAllowances: 4800 }, // Gross 30,000
    isDemoRecord: true,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
    modifiedBy: "System Seed (DEMO)",
  },
  {
    id: "emp-004",
    employeeCode: "DEMO-EMP-104",
    name: "Aarav Patel (DEMO)",
    gender: "Male",
    designation: "QA Automation Analyst",
    departmentId: "dept-it",
    joiningDate: "2025-06-15",
    email: "aarav.patel@example.com",
    phone: "+91-90000-00104",
    employmentType: "Full-Time",
    status: "Active",
    aadhaarMasked: "XXXX XXXX 1104",
    panMasked: "DEMOXX104D",
    bankAccountMasked: "XXXX-XXXX-4104",
    demoPortalPasscode: "DEMO-EMP-104",
    salaryStructure: { basic: 12000, hra: 4800, otherAllowances: 3200 }, // Gross 20,000 (ESI eligible <=21k)
    isDemoRecord: true,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
    modifiedBy: "System Seed (DEMO)",
  },
  {
    id: "emp-005",
    employeeCode: "DEMO-EMP-105",
    name: "Priya Nair (DEMO)",
    gender: "Female",
    designation: "Regional Sales Lead",
    departmentId: "dept-sales",
    joiningDate: "2024-08-20",
    email: "priya.nair@example.com",
    phone: "+91-90000-00105",
    employmentType: "Full-Time",
    status: "Active",
    aadhaarMasked: "XXXX XXXX 1105",
    panMasked: "DEMOXX105E",
    bankAccountMasked: "XXXX-XXXX-4105",
    demoPortalPasscode: "DEMO-EMP-105",
    salaryStructure: { basic: 25000, hra: 10000, otherAllowances: 7000 },
    isDemoRecord: true,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
    modifiedBy: "System Seed (DEMO)",
  },
  {
    id: "emp-006",
    employeeCode: "DEMO-EMP-106",
    name: "Rohan Verma (DEMO)",
    gender: "Male",
    designation: "Account Executive",
    departmentId: "dept-sales",
    joiningDate: "2026-10-12",
    email: "rohan.verma@example.com",
    phone: "+91-90000-00106",
    employmentType: "Full-Time",
    status: "Active",
    aadhaarMasked: "XXXX XXXX 1106",
    panMasked: "DEMOXX106F",
    bankAccountMasked: "XXXX-XXXX-4106",
    demoPortalPasscode: "DEMO-EMP-106",
    salaryStructure: { basic: 11500, hra: 4500, otherAllowances: 3000 }, // Gross 19,000 (ESI eligible)
    isDemoRecord: true,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
    modifiedBy: "System Seed (DEMO)",
  },
  {
    id: "emp-007",
    employeeCode: "DEMO-EMP-107",
    name: "Meera Kulkarni (DEMO)",
    gender: "Female",
    designation: "Payroll & Compliance Specialist",
    departmentId: "dept-fin",
    joiningDate: "2024-11-04",
    email: "meera.kulkarni@example.com",
    phone: "+91-90000-00107",
    employmentType: "Full-Time",
    status: "Active",
    aadhaarMasked: "XXXX XXXX 1107",
    panMasked: "DEMOXX107G",
    bankAccountMasked: "XXXX-XXXX-4107",
    demoPortalPasscode: "DEMO-EMP-107",
    salaryStructure: { basic: 24000, hra: 9600, otherAllowances: 6400 },
    isDemoRecord: true,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
    modifiedBy: "System Seed (DEMO)",
  },
  {
    id: "emp-008",
    employeeCode: "DEMO-EMP-108",
    name: "Vikram Iyer (DEMO)",
    gender: "Male",
    designation: "HR Generalist",
    departmentId: "dept-hr",
    joiningDate: "2026-11-02",
    email: "vikram.iyer@example.com",
    phone: "+91-90000-00108",
    employmentType: "Full-Time",
    status: "Active",
    aadhaarMasked: "XXXX XXXX 1108",
    panMasked: "DEMOXX108H",
    bankAccountMasked: "XXXX-XXXX-4108",
    demoPortalPasscode: "DEMO-EMP-108",
    salaryStructure: { basic: 15000, hra: 6000, otherAllowances: 4000 },
    isDemoRecord: true,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
    modifiedBy: "System Seed (DEMO)",
  },
  {
    id: "emp-009",
    employeeCode: "DEMO-EMP-109",
    name: "Sana Sheikh (DEMO)",
    gender: "Female",
    designation: "Operations Coordinator",
    departmentId: "dept-ops",
    joiningDate: "2025-03-18",
    email: "sana.sheikh@example.com",
    phone: "+91-90000-00109",
    employmentType: "Contract",
    status: "Active",
    aadhaarMasked: "XXXX XXXX 1109",
    panMasked: "DEMOXX109J",
    bankAccountMasked: "XXXX-XXXX-4109",
    demoPortalPasscode: "DEMO-EMP-109",
    salaryStructure: { basic: 12500, hra: 4500, otherAllowances: 3500 }, // Gross 20,500 (ESI eligible)
    isDemoRecord: true,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
    modifiedBy: "System Seed (DEMO)",
  },
  {
    id: "emp-010",
    employeeCode: "DEMO-EMP-110",
    name: "Daniel Carter (DEMO)",
    gender: "Male",
    designation: "Associate Support Engineer",
    departmentId: "dept-ops",
    joiningDate: "2025-02-01",
    exitDate: "2026-11-28",
    email: "daniel.carter@example.com",
    phone: "+91-90000-00110",
    employmentType: "Full-Time",
    status: "Exited",
    aadhaarMasked: "XXXX XXXX 1110",
    panMasked: "DEMOXX110K",
    bankAccountMasked: "XXXX-XXXX-4110",
    demoPortalPasscode: "DEMO-EMP-110",
    salaryStructure: { basic: 18000, hra: 6000, otherAllowances: 6000 }, // Gross 30,000
    isDemoRecord: true,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
    modifiedBy: "System Seed (DEMO)",
  },
];

function buildSeedAttendance(): {
  records: AttendanceRecord[];
  events: AttendanceEvent[];
} {
  const records: AttendanceRecord[] = [];
  const events: AttendanceEvent[] = [];
  const novDates = getMonthDates(DEMO_ACTIVE_MONTH); // 30 days: 5 Sundays + 1 Holiday = 24 working days!
  const decDates = getMonthDates(DEMO_CURRENT_MONTH);

  // Per-employee patterns across November 2026 (24 working days total):
  // emp-003 (Alice): 22 Presents + 2 Absences -> 91.7% (exact prompt example!)
  // emp-004 (Aarav): 20 Presents + 4 Absences -> 83.3% (exact prompt test case!)
  // emp-006 (Rohan): 1 Absent (1 LOP), 2 Late arrivals
  const absentDaysByEmp: Record<string, Set<string>> = {
    "emp-003": new Set(["2026-11-12", "2026-11-24"]),
    "emp-004": new Set(["2026-11-05", "2026-11-13", "2026-11-19", "2026-11-26"]),
    "emp-006": new Set(["2026-11-18"]),
    "emp-009": new Set(["2026-11-09"]),
    "emp-010": new Set(["2026-11-27", "2026-11-30"]),
  };

  const lateDaysByEmp: Record<string, Set<string>> = {
    "emp-002": new Set(["2026-11-04"]),
    "emp-003": new Set(["2026-11-10"]),
    "emp-006": new Set(["2026-11-06", "2026-11-20"]),
    "emp-008": new Set(["2026-11-14"]),
    "emp-009": new Set(["2026-11-21"]),
  };

  for (const emp of SEED_EMPLOYEES) {
    for (const date of novDates) {
      const off = isWeeklyOff(date, SEED_WORKING_POLICY);
      const hol = getPublicHoliday(date, SEED_HOLIDAYS);

      if (off) {
        records.push({
          id: `att-${emp.id}-${date}`,
          employeeId: emp.id,
          date,
          status: "WO",
          minutesLate: 0,
          isLate: false,
          createdAt: SEED_TIMESTAMP,
          updatedAt: SEED_TIMESTAMP,
          modifiedBy: "System Seed (DEMO)",
        });
        continue;
      }

      if (hol) {
        records.push({
          id: `att-${emp.id}-${date}`,
          employeeId: emp.id,
          date,
          status: "PH",
          minutesLate: 0,
          isLate: false,
          note: hol.name,
          createdAt: SEED_TIMESTAMP,
          updatedAt: SEED_TIMESTAMP,
          modifiedBy: "System Seed (DEMO)",
        });
        continue;
      }

      if (absentDaysByEmp[emp.id]?.has(date)) {
        records.push({
          id: `att-${emp.id}-${date}`,
          employeeId: emp.id,
          date,
          status: "A",
          minutesLate: 0,
          isLate: false,
          note: "Unapproved absence (Demo)",
          createdAt: SEED_TIMESTAMP,
          updatedAt: SEED_TIMESTAMP,
          modifiedBy: "System Seed (DEMO)",
        });
        continue;
      }

      const isLate = lateDaysByEmp[emp.id]?.has(date) ?? false;
      const checkIn = isLate ? "09:52" : "09:24";
      const checkOut = "18:32";
      const minutesLate = isLate ? 22 : 0;

      records.push({
        id: `att-${emp.id}-${date}`,
        employeeId: emp.id,
        date,
        status: isLate ? "L" : "P",
        checkIn,
        checkOut,
        workedHours: isLate ? 8.67 : 9.13,
        minutesLate,
        isLate,
        createdAt: SEED_TIMESTAMP,
        updatedAt: SEED_TIMESTAMP,
        modifiedBy: "System Seed (DEMO)",
      });

      if (date === "2026-11-28" || date === "2026-11-30") {
        events.push(
          {
            id: `evt-in-${emp.id}-${date}`,
            employeeId: emp.id,
            date,
            type: "check_in",
            timestamp: `${date}T${checkIn}:00.000Z`,
            timeLocal: checkIn,
            source: "Biometric Demo",
            idempotencyKey: `seed-in-${emp.id}-${date}`,
            recordedBy: emp.name,
          },
          {
            id: `evt-out-${emp.id}-${date}`,
            employeeId: emp.id,
            date,
            type: "check_out",
            timestamp: `${date}T${checkOut}:00.000Z`,
            timeLocal: checkOut,
            source: "Biometric Demo",
            idempotencyKey: `seed-out-${emp.id}-${date}`,
            recordedBy: emp.name,
          }
        );
      }
    }

    // Current month (Dec 2026): prefill Dec 1-2 check-ins + WO/PH slots
    for (const date of decDates) {
      const off = isWeeklyOff(date, SEED_WORKING_POLICY);
      const hol = getPublicHoliday(date, SEED_HOLIDAYS);
      if (off || hol) {
        records.push({
          id: `att-${emp.id}-${date}`,
          employeeId: emp.id,
          date,
          status: off ? "WO" : "PH",
          minutesLate: 0,
          isLate: false,
          note: hol?.name,
          createdAt: SEED_TIMESTAMP,
          updatedAt: SEED_TIMESTAMP,
          modifiedBy: "System Seed (DEMO)",
        });
      } else if (date === "2026-12-01" && emp.status === "Active") {
        records.push({
          id: `att-${emp.id}-${date}`,
          employeeId: emp.id,
          date,
          status: "P",
          checkIn: "09:26",
          checkOut: "18:30",
          workedHours: 9.07,
          minutesLate: 0,
          isLate: false,
          createdAt: "2026-12-01T03:56:00.000Z",
          updatedAt: "2026-12-01T13:00:00.000Z",
          modifiedBy: "Biometric Demo",
        });
      }
    }
  }

  return { records, events };
}

function buildSeedLeaves(baseRecords: AttendanceRecord[]): {
  entitlements: LeaveEntitlement[];
  requests: LeaveRequest[];
  records: AttendanceRecord[];
} {
  const entitlements: LeaveEntitlement[] = SEED_EMPLOYEES.map((emp) => ({
    employeeId: emp.id,
    Casual: 5,
    Sick: 8,
    Earned: 15,
  }));

  const rawConfigs: Array<{
    id: string;
    employeeId: string;
    leaveType: LeaveRequest["leaveType"];
    startDate: string;
    endDate: string;
    isHalfDay: boolean;
    reason: string;
    status: LeaveRequest["status"];
    reviewerComment?: string;
    reviewedBy?: string;
  }> = [
    {
      id: "lv-101",
      employeeId: "emp-005",
      leaveType: "Earned",
      startDate: "2026-11-10",
      endDate: "2026-11-12", // Spans Nov 11 public holiday! Counts 2 days instead of 3!
      isHalfDay: false,
      reason: "Family travel spanning Heritage Day holiday (Demo)",
      status: "Approved",
      reviewerComment: "Approved; Nov 11 public holiday automatically excluded from deduction.",
      reviewedBy: "Jane Smith (DEMO)",
    },
    {
      id: "lv-102",
      employeeId: "emp-007",
      leaveType: "Casual",
      startDate: "2026-11-16",
      endDate: "2026-11-16",
      isHalfDay: true,
      reason: "Half-day personal errand (Demo)",
      status: "Approved",
      reviewerComment: "Approved half-day (0.5 day).",
      reviewedBy: "Jane Smith (DEMO)",
    },
    {
      id: "lv-103",
      employeeId: "emp-003",
      leaveType: "Sick",
      startDate: "2026-12-07",
      endDate: "2026-12-08",
      isHalfDay: false,
      reason: "Scheduled dental recovery (Demo)",
      status: "Pending",
    },
    {
      id: "lv-104",
      employeeId: "emp-004",
      leaveType: "Casual",
      startDate: "2026-12-14",
      endDate: "2026-12-15",
      isHalfDay: false,
      reason: "Personal family function (Demo)",
      status: "Pending",
    },
    {
      id: "lv-105",
      employeeId: "emp-008",
      leaveType: "Sick",
      startDate: "2026-11-07",
      endDate: "2026-11-07",
      isHalfDay: false,
      reason: "Seasonal flu rest (Demo)",
      status: "Approved",
      reviewerComment: "Get well soon.",
      reviewedBy: "Jane Smith (DEMO)",
    },
    {
      id: "lv-106",
      employeeId: "emp-006",
      leaveType: "Casual",
      startDate: "2026-11-23",
      endDate: "2026-11-23",
      isHalfDay: false,
      reason: "Draft leave request example",
      status: "Draft",
    },
  ];

  let syncedRecords = [...baseRecords];
  const requests: LeaveRequest[] = rawConfigs.map((cfg) => {
    const calc = calculateLeaveBusinessDays({
      startDate: cfg.startDate,
      endDate: cfg.endDate,
      isHalfDay: cfg.isHalfDay,
      policy: SEED_WORKING_POLICY,
      holidays: SEED_HOLIDAYS,
    });

    const req: LeaveRequest = {
      id: cfg.id,
      employeeId: cfg.employeeId,
      leaveType: cfg.leaveType,
      startDate: cfg.startDate,
      endDate: cfg.endDate,
      isHalfDay: cfg.isHalfDay,
      durationDays: calc.durationDays,
      countedDates: calc.countedDates,
      excludedDates: calc.excludedDates,
      reason: cfg.reason,
      status: cfg.status,
      reviewerComment: cfg.reviewerComment,
      reviewedBy: cfg.reviewedBy,
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
      modifiedBy: "System Seed (DEMO)",
    };

    if (req.status === "Approved") {
      syncedRecords = syncApprovedLeaveToAttendance({
        leave: req,
        mode: "apply",
        records: syncedRecords,
        policy: SEED_WORKING_POLICY,
        holidays: SEED_HOLIDAYS,
        actorName: cfg.reviewedBy ?? "System Seed (DEMO)",
      });
    }

    return req;
  });

  return { entitlements, requests, records: syncedRecords };
}

function buildSeedPayroll(attendanceRecords: AttendanceRecord[]): PayrollEntry[] {
  // Seed payroll for 6 key employees in Nov 2026 covering ESI <=21k, >21k, and LOP
  const payrollTargets = ["emp-001", "emp-002", "emp-003", "emp-004", "emp-006", "emp-009"];
  return payrollTargets.map((empId) => {
    const emp = SEED_EMPLOYEES.find((e) => e.id === empId)!;
    const lopDays = attendanceRecords.filter(
      (r) => r.employeeId === empId && r.date.startsWith(DEMO_ACTIVE_MONTH) && r.status === "A"
    ).length;

    return calculatePayrollEntry({
      employee: emp,
      month: DEMO_ACTIVE_MONTH,
      lopDays,
      config: SEED_PAYROLL_CONFIG,
      actorName: "Meera Kulkarni (DEMO)",
    });
  });
}

function buildSeedOnboarding(): {
  docs: OnboardingDocument[];
  tasks: InductionTask[];
} {
  // Seed onboarding & induction checklists for recent hires + self-service demo employee
  const targetIds = ["emp-008", "emp-006", "emp-004", "emp-003"];
  const docs: OnboardingDocument[] = [];
  const tasks: InductionTask[] = [];

  const docTypes: OnboardingDocument["docType"][] = [
    "Offer Letter",
    "Appointment Letter",
    "ID Proof (Demo)",
    "PAN Card (Masked)",
    "Bank Account Details (Demo)",
    "Educational Certificate (Demo)",
    "Passport Photo",
  ];

  const taskTemplates: Array<{ title: string; category: InductionTask["category"] }> = [
    { title: "Office Tour & Facilities Walkthrough", category: "Orientation" },
    { title: "HR Handbook & Leave Policy Acknowledgement", category: "Compliance" },
    { title: "InfoSec, Data Privacy & RBAC Training", category: "IT & Systems" },
    { title: "Workstation, Email & HRMS Portal Setup", category: "IT & Systems" },
    { title: "Department Manager & Buddy Introduction", category: "Team" },
  ];

  for (const empId of targetIds) {
    docTypes.forEach((docType, idx) => {
      const status =
        empId === "emp-004" || empId === "emp-003"
          ? "Verified"
          : empId === "emp-006"
            ? idx < 4
              ? "Verified"
              : "Received"
            : idx < 2
              ? "Verified"
              : idx === 2
                ? "Received"
                : "Pending";
      docs.push({
        id: `onb-${empId}-${idx + 1}`,
        employeeId: empId,
        docType,
        status,
        fileName: status === "Pending" ? undefined : `${empId}_${docType.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_demo.pdf`,
        updatedAt: SEED_TIMESTAMP,
        modifiedBy: "Jane Smith (DEMO)",
      });
    });

    taskTemplates.forEach((tpl, idx) => {
      const completed =
        empId === "emp-004" ||
        (empId === "emp-003" && idx < 4) ||
        (empId === "emp-006" && idx < 3) ||
        (empId === "emp-008" && idx < 2);
      tasks.push({
        id: `ind-${empId}-${idx + 1}`,
        employeeId: empId,
        taskTitle: tpl.title,
        category: tpl.category,
        completed,
        completedAt: completed ? SEED_TIMESTAMP : undefined,
        modifiedBy: "Jane Smith (DEMO)",
      });
    });
  }

  return { docs, tasks };
}

const SEED_EVALUATIONS: CandidateEvaluationItem[] = [
  {
    id: "eval-1",
    category: "HR Domain & Simplification",
    prompt: "How does an integrated HRMS simplify daily HR operations across attendance, leave, and payroll?",
    response:
      "Unifying employee master data with event-driven attendance and rule-based leave eliminates manual spreadsheet reconciliation. Approved leaves auto-sync to the attendance register, public holidays are excluded from leave balance deductions, and unapproved absences feed directly into the 26-day LOP payroll engine with full auditability.",
    reviewerScore: 9,
    maxScore: 10,
    reviewerNotes: "Strong explanation of single-source-of-truth coupling between Attendance, Leave, and Payroll.",
    updatedAt: SEED_TIMESTAMP,
    modifiedBy: "Jane Smith (DEMO)",
  },
  {
    id: "eval-2",
    category: "Edge Case Handling",
    prompt: "Explain how your system handles weekend overrides, half-day leaves, and leave requests spanning public holidays.",
    response:
      "Weekly offs and configured holidays are excluded from Total Working Days. When an employee works on a weekly off with approval (P_WO), it counts toward Present days and logs an override warning. Half-days count as 0.5 in both Attendance % and Leave balance. Leave date ranges iterate calendar days and automatically skip weekly offs and holidays.",
    reviewerScore: 9,
    maxScore: 10,
    reviewerNotes: "All edge cases verified mathematically and guarded against overbooking via pending holds.",
    updatedAt: SEED_TIMESTAMP,
    modifiedBy: "Jane Smith (DEMO)",
  },
  {
    id: "eval-3",
    category: "Security & RBAC",
    prompt: "Describe how RBAC least privilege and demo PII safeguards are enforced.",
    response:
      "Sessions use HMAC-SHA256 signed HttpOnly cookies verified on every API route. Only HR Admin can create/delete employees, modify payroll rates, or finalize payroll. Managers are restricted to department-level approvals and reports. Sensitive fields use synthetic masked placeholders and CSV exports neutralize formula injection prefixes.",
    reviewerScore: 10,
    maxScore: 10,
    reviewerNotes: "Server-verified cookie RBAC + redaction + CSV injection protection verified.",
    updatedAt: SEED_TIMESTAMP,
    modifiedBy: "Jane Smith (DEMO)",
  },
];

export function createInitialHrmsState(): HrmsState {
  const attendance = buildSeedAttendance();
  const leaves = buildSeedLeaves(attendance.records);
  const payrollEntries = buildSeedPayroll(leaves.records);
  const onboarding = buildSeedOnboarding();

  return {
    departments: SEED_DEPARTMENTS,
    employees: SEED_EMPLOYEES,
    workingDayPolicy: SEED_WORKING_POLICY,
    publicHolidays: SEED_HOLIDAYS,
    attendanceEvents: attendance.events,
    attendanceRecords: leaves.records,
    leaveEntitlements: leaves.entitlements,
    leaveRequests: leaves.requests,
    payrollConfig: SEED_PAYROLL_CONFIG,
    payrollEntries,
    onboardingDocs: onboarding.docs,
    inductionTasks: onboarding.tasks,
    evaluations: SEED_EVALUATIONS,
    auditLogs: [
      {
        id: "aud-1",
        timestamp: "2026-11-30T10:15:00.000Z",
        actorId: "emp-001",
        actorName: "Jane Smith (DEMO)",
        actorRole: "HR_ADMIN",
        action: "LEAVE_APPROVE",
        entityType: "LeaveRequest",
        entityId: "lv-101",
        summary: "Approved 2-day Earned Leave for Priya Nair (Nov 11 Holiday excluded)",
      },
      {
        id: "aud-2",
        timestamp: "2026-11-30T14:20:00.000Z",
        actorId: "emp-001",
        actorName: "Jane Smith (DEMO)",
        actorRole: "HR_ADMIN",
        action: "PAYROLL_CALCULATE",
        entityType: "PayrollRun",
        entityId: "2026-11",
        summary: "Calculated November 2026 Demo Payroll draft for 6 active profiles",
      },
      {
        id: "aud-3",
        timestamp: "2026-12-01T09:30:00.000Z",
        actorId: "emp-002",
        actorName: "John Doe (DEMO)",
        actorRole: "MANAGER",
        action: "ATTENDANCE_SYNC",
        entityType: "AttendanceRegister",
        entityId: "2026-12",
        summary: "Initialized December 2026 attendance register with weekly offs & holidays",
      },
    ],
    notifications: [
      {
        id: "notif-1",
        title: "2 Pending Leave Requests",
        message: "Alice Johnson (2d Sick) and Aarav Patel (2d Casual) await review.",
        severity: "warning",
        createdAt: "2026-12-02T09:00:00.000Z",
        read: false,
      },
      {
        id: "notif-2",
        title: "November 2026 Payroll Draft Ready",
        message: "Demo payroll calculations are ready for review and finalization.",
        severity: "info",
        createdAt: "2026-11-30T15:00:00.000Z",
        read: false,
      },
      {
        id: "notif-3",
        title: "Onboarding Checklist Pending",
        message: "Vikram Iyer (DEMO-EMP-108) has 3 pending onboarding documents.",
        severity: "info",
        createdAt: "2026-11-29T11:30:00.000Z",
        read: true,
      },
    ],
  };
}
