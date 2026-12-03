import type {
  Employee,
  EmployeeStatus,
  EmploymentType,
  GenderOption,
  LeaveType,
  PayrollConfig,
} from "@/types/hrms";

export interface ValidationErrors {
  [field: string]: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_24H_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidIsoDate(raw: unknown): raw is string {
  if (typeof raw !== "string" || !ISO_DATE_REGEX.test(raw)) return false;
  const [y, m, d] = raw.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export interface EmployeePayloadInput {
  employeeCode: string;
  name: string;
  gender: GenderOption;
  designation: string;
  departmentId: string;
  joiningDate: string;
  exitDate?: string;
  email: string;
  phone: string;
  employmentType: EmploymentType;
  status: EmployeeStatus;
  basic: number;
  hra: number;
  otherAllowances: number;
}

export function validateEmployeeInput(
  input: EmployeePayloadInput,
  existingEmployees: Employee[],
  editingId?: string
): ValidationErrors {
  const errors: ValidationErrors = {};

  const code = input.employeeCode.trim();
  if (!code || code.length < 3) {
    errors.employeeCode = "Employee ID is required (min 3 characters, e.g. DEMO-EMP-111).";
  } else if (
    existingEmployees.some(
      (e) => e.id !== editingId && e.employeeCode.toLowerCase() === code.toLowerCase()
    )
  ) {
    errors.employeeCode = `Employee ID "${code}" already exists.`;
  }

  if (!input.name.trim() || input.name.trim().length < 2) {
    errors.name = "Full name is required (at least 2 characters).";
  }

  if (!input.designation.trim()) {
    errors.designation = "Designation is required.";
  }

  if (!input.departmentId.trim()) {
    errors.departmentId = "Department selection is required.";
  }

  if (!isValidIsoDate(input.joiningDate)) {
    errors.joiningDate = "Valid calendar joining date (YYYY-MM-DD) is required.";
  }

  if (input.exitDate && !isValidIsoDate(input.exitDate)) {
    errors.exitDate = "Exit date must be a valid YYYY-MM-DD calendar date.";
  } else if (input.exitDate && input.joiningDate && input.exitDate < input.joiningDate) {
    errors.exitDate = "Exit date cannot precede joining date.";
  }

  const email = input.email.trim().toLowerCase();
  if (!email || !EMAIL_REGEX.test(email)) {
    errors.email = "Valid synthetic email (e.g. name@example.com) is required.";
  } else if (
    existingEmployees.some(
      (e) => e.id !== editingId && e.email.toLowerCase() === email
    )
  ) {
    errors.email = `Email "${email}" is already assigned to another employee.`;
  }

  if (!input.phone.trim() || input.phone.trim().length < 8) {
    errors.phone = "Demo phone placeholder is required (e.g. +91-90000-00011).";
  }

  if (!Number.isFinite(input.basic) || input.basic < 0) {
    errors.basic = "Basic salary must be a non-negative number.";
  }
  if (!Number.isFinite(input.hra) || input.hra < 0) {
    errors.hra = "HRA must be a non-negative number.";
  }
  if (!Number.isFinite(input.otherAllowances) || input.otherAllowances < 0) {
    errors.otherAllowances = "Other allowances must be a non-negative number.";
  }

  return errors;
}

export function validateLeaveInput(params: {
  employeeId: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  isHalfDay: boolean;
  reason: string;
  durationDays: number;
  availableBalance: number;
}): ValidationErrors {
  const errors: ValidationErrors = {};

  if (!params.employeeId) {
    errors.employeeId = "Employee is required.";
  }
  if (!isValidIsoDate(params.startDate)) {
    errors.startDate = "Valid start date (YYYY-MM-DD) is required.";
  }
  if (!isValidIsoDate(params.endDate)) {
    errors.endDate = "Valid end date (YYYY-MM-DD) is required.";
  }
  if (
    isValidIsoDate(params.startDate) &&
    isValidIsoDate(params.endDate) &&
    params.endDate < params.startDate
  ) {
    errors.endDate = "End date cannot be earlier than start date.";
  }
  if (params.isHalfDay && params.startDate !== params.endDate) {
    errors.isHalfDay = "Half-day leave must start and end on the same working day.";
  }
  if (params.durationDays <= 0) {
    errors.startDate =
      errors.startDate ??
      "Selected dates contain 0 working days (only weekly offs or public holidays).";
  }
  if (params.durationDays > params.availableBalance) {
    errors.leaveType = `Insufficient ${params.leaveType} Leave balance (${params.availableBalance} day(s) available after pending holds).`;
  }
  if (!params.reason.trim() || params.reason.trim().length < 4) {
    errors.reason = "Please enter a brief reason (at least 4 characters).";
  }

  return errors;
}

export function validateAttendanceCheckInput(params: {
  date: string;
  timeLocal: string;
}): ValidationErrors {
  const errors: ValidationErrors = {};
  if (!isValidIsoDate(params.date)) {
    errors.date = "Date must be a valid YYYY-MM-DD calendar date.";
  }
  if (!TIME_24H_REGEX.test(params.timeLocal)) {
    errors.timeLocal = "Time must be in 24-hour HH:MM format (e.g. 09:35).";
  }
  return errors;
}

export function validatePayrollConfig(cfg: PayrollConfig): ValidationErrors {
  const errors: ValidationErrors = {};
  if (
    !cfg ||
    typeof cfg !== "object"
  ) {
    return { config: "Payroll configuration object is required." };
  }
  if (!Number.isFinite(cfg.pfEmployeeRate) || cfg.pfEmployeeRate < 0 || cfg.pfEmployeeRate > 0.5) {
    errors.pfEmployeeRate = "PF Employee rate must be between 0% and 50%.";
  }
  if (!Number.isFinite(cfg.pfEmployerRate) || cfg.pfEmployerRate < 0 || cfg.pfEmployerRate > 0.5) {
    errors.pfEmployerRate = "PF Employer rate must be between 0% and 50%.";
  }
  if (!Number.isFinite(cfg.esiEmployeeRate) || cfg.esiEmployeeRate < 0 || cfg.esiEmployeeRate > 0.2) {
    errors.esiEmployeeRate = "ESI Employee rate must be between 0% and 20%.";
  }
  if (!Number.isFinite(cfg.esiEmployerRate) || cfg.esiEmployerRate < 0 || cfg.esiEmployerRate > 0.2) {
    errors.esiEmployerRate = "ESI Employer rate must be between 0% and 20%.";
  }
  if (!Number.isFinite(cfg.esiGrossCeiling) || cfg.esiGrossCeiling < 0) {
    errors.esiGrossCeiling = "ESI Gross Ceiling must be a non-negative number.";
  }
  if (!Number.isFinite(cfg.lopDivisor) || cfg.lopDivisor < 1 || cfg.lopDivisor > 31) {
    errors.lopDivisor = "LOP divisor must be between 1 and 31 days.";
  }
  if (!Number.isFinite(cfg.professionalTaxDemo) || cfg.professionalTaxDemo < 0) {
    errors.professionalTaxDemo = "Professional Tax must be a non-negative number.";
  }
  if (!Number.isFinite(cfg.tdsDemoRate) || cfg.tdsDemoRate < 0 || cfg.tdsDemoRate > 0.5) {
    errors.tdsDemoRate = "TDS Demo rate must be between 0% and 50%.";
  }
  if (!Number.isFinite(cfg.tdsMonthlyThreshold) || cfg.tdsMonthlyThreshold < 0) {
    errors.tdsMonthlyThreshold = "TDS monthly threshold must be a non-negative number.";
  }
  return errors;
}

export function sanitizeTextInput(raw: unknown, maxLength = 200): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/[<>]/g, "").trim().slice(0, maxLength);
}
