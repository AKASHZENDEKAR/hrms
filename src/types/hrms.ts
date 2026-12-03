export type Role = "HR_ADMIN" | "MANAGER" | "EMPLOYEE";

export interface SessionUser {
  id: string;
  employeeId: string;
  name: string;
  email: string;
  role: Role;
  departmentId: string;
  title: string;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  headEmployeeId?: string;
}

export type GenderOption = "Female" | "Male" | "Non-Binary" | "Prefer not to say";
export type EmploymentType = "Full-Time" | "Contract" | "Intern";
export type EmployeeStatus = "Active" | "Inactive" | "Exited";

export interface SalaryStructure {
  basic: number;
  hra: number;
  otherAllowances: number;
}

export interface Employee {
  id: string;
  employeeCode: string;
  name: string;
  gender: GenderOption;
  designation: string;
  departmentId: string;
  joiningDate: string; // YYYY-MM-DD
  exitDate?: string; // YYYY-MM-DD
  email: string; // synthetic @example.com
  phone: string; // synthetic +91-90000-XXXXX
  employmentType: EmploymentType;
  status: EmployeeStatus;
  aadhaarMasked: string;
  panMasked: string;
  bankAccountMasked: string;
  demoPortalPasscode?: string;
  salaryStructure: SalaryStructure;
  isDemoRecord: true;
  createdAt: string;
  updatedAt: string;
  modifiedBy: string;
}

export interface WorkingDayPolicy {
  id: string;
  name: string;
  weeklyOffDays: number[]; // 0 = Sun ... 6 = Sat
  shiftStart: string; // HH:MM (24h)
  shiftEnd: string; // HH:MM (24h)
  graceMinutes: number;
  halfDayHoursThreshold: number;
  countWeekendOverrideAsWork: boolean;
}

export interface PublicHoliday {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
}

/**
 * P = Present (1.0)
 * L = Late Present (1.0 present + late flag)
 * HD = Half-Day Present (0.5 present)
 * LE = Approved Leave (0 unapproved absence)
 * HD_LE = Half-Day Leave + Half-Day Present (0.5 present + 0.5 leave)
 * A = Unapproved Absence (1.0 unplanned absence -> LOP)
 * WO = Weekly Off (excluded from working days)
 * PH = Public Holiday (excluded from working days)
 * P_WO = Approved Work on Weekly Off / Holiday (1.0 present)
 */
export type AttendanceStatus =
  | "P"
  | "L"
  | "HD"
  | "LE"
  | "HD_LE"
  | "A"
  | "WO"
  | "PH"
  | "P_WO";

export type CheckSource = "Web Portal" | "Biometric Demo" | "HR Manual";

export interface AttendanceEvent {
  id: string;
  employeeId: string;
  date: string; // YYYY-MM-DD
  type: "check_in" | "check_out";
  timestamp: string; // ISO string
  timeLocal: string; // HH:MM
  source: CheckSource;
  idempotencyKey: string;
  recordedBy: string;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  checkIn?: string; // HH:MM
  checkOut?: string; // HH:MM
  workedHours?: number;
  minutesLate: number;
  isLate: boolean;
  approvedOverride?: boolean;
  note?: string;
  createdAt: string;
  updatedAt: string;
  modifiedBy: string;
}

export type LeaveType = "Casual" | "Sick" | "Earned";
export type LeaveStatus = "Draft" | "Pending" | "Approved" | "Rejected" | "Cancelled";

export interface LeaveEntitlement {
  employeeId: string;
  Casual: number;
  Sick: number;
  Earned: number;
}

export interface LeaveBalanceBreakdown {
  leaveType: LeaveType;
  initial: number;
  used: number;
  pendingHold: number;
  available: number;
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  leaveType: LeaveType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  isHalfDay: boolean;
  durationDays: number;
  countedDates: string[];
  excludedDates: string[];
  reason: string;
  status: LeaveStatus;
  reviewerComment?: string;
  reviewedBy?: string;
  createdAt: string;
  updatedAt: string;
  modifiedBy: string;
}

export interface PayrollConfig {
  pfEmployeeRate: number; // e.g., 0.12
  pfEmployerRate: number; // e.g., 0.12
  esiEmployeeRate: number; // e.g., 0.0075
  esiEmployerRate: number; // e.g., 0.0325
  esiGrossCeiling: number; // e.g., 21000
  lopDivisor: number; // e.g., 26
  professionalTaxDemo: number; // e.g., 200
  tdsDemoRate: number; // e.g., 0.05
  tdsMonthlyThreshold: number; // e.g., 50000
  isDemoConfig: true;
}

export interface PayrollEntry {
  id: string;
  employeeId: string;
  month: string; // YYYY-MM
  basic: number;
  hra: number;
  otherAllowances: number;
  grossSalary: number;
  pfEmployee: number;
  pfEmployer: number;
  esiEmployee: number;
  esiEmployer: number;
  professionalTax: number;
  tdsDemo: number;
  lopDays: number;
  lopDeduction: number;
  totalDeductions: number;
  netSalary: number;
  status: "Draft" | "Finalized";
  finalizedBy?: string;
  finalizedAt?: string;
  createdAt: string;
  updatedAt: string;
  modifiedBy: string;
}

export type OnboardingDocType =
  | "Offer Letter"
  | "Appointment Letter"
  | "ID Proof (Demo)"
  | "PAN Card (Masked)"
  | "Bank Account Details (Demo)"
  | "Educational Certificate (Demo)"
  | "Passport Photo";

export interface OnboardingDocument {
  id: string;
  employeeId: string;
  docType: OnboardingDocType;
  status: "Pending" | "Received" | "Verified";
  fileName?: string;
  updatedAt: string;
  modifiedBy: string;
}

export interface InductionTask {
  id: string;
  employeeId: string;
  taskTitle: string;
  category: "Orientation" | "Compliance" | "IT & Systems" | "Team";
  completed: boolean;
  completedAt?: string;
  modifiedBy: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: Role;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
}

export interface CandidateEvaluationItem {
  id: string;
  category: string;
  prompt: string;
  response: string;
  reviewerScore: number;
  maxScore: number;
  reviewerNotes: string;
  updatedAt: string;
  modifiedBy: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  severity: "info" | "warning" | "success";
  createdAt: string;
  read: boolean;
}

export interface HrmsState {
  departments: Department[];
  employees: Employee[];
  workingDayPolicy: WorkingDayPolicy;
  publicHolidays: PublicHoliday[];
  attendanceEvents: AttendanceEvent[];
  attendanceRecords: AttendanceRecord[];
  leaveEntitlements: LeaveEntitlement[];
  leaveRequests: LeaveRequest[];
  payrollConfig: PayrollConfig;
  payrollEntries: PayrollEntry[];
  onboardingDocs: OnboardingDocument[];
  inductionTasks: InductionTask[];
  auditLogs: AuditLogEntry[];
  evaluations: CandidateEvaluationItem[];
  notifications: AppNotification[];
}
