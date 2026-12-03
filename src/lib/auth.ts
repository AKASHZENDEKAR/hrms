import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import type { Employee, Role, SessionUser } from "@/types/hrms";

export const SESSION_COOKIE_NAME = "hrms_demo_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export interface DemoAccountRecord {
  id: string;
  employeeId: string;
  name: string;
  email: string;
  role: Role;
  departmentId: string;
  title: string;
  passcode: string;
}

/**
 * Demo-only synthetic login accounts. No real credentials or PII.
 */
export const DEMO_ACCOUNTS: DemoAccountRecord[] = [
  {
    id: "usr-admin-01",
    employeeId: "emp-001",
    name: "Jane Smith (DEMO)",
    email: "jane.smith@example.com",
    role: "HR_ADMIN",
    departmentId: "dept-hr",
    title: "Head of People Operations (HR Admin)",
    passcode: "DEMO-HR-2026",
  },
  {
    id: "usr-mgr-01",
    employeeId: "emp-002",
    name: "John Doe (DEMO)",
    email: "john.doe@example.com",
    role: "MANAGER",
    departmentId: "dept-it",
    title: "Engineering Manager (Dept Manager)",
    passcode: "DEMO-MGR-2026",
  },
  {
    id: "usr-emp-01",
    employeeId: "emp-003",
    name: "Alice Johnson (DEMO)",
    email: "alice.johnson@example.com",
    role: "EMPLOYEE",
    departmentId: "dept-it",
    title: "Software Engineer (Self-Service)",
    passcode: "DEMO-EMP-2026",
  },
];

interface SignedTokenPayload {
  user: SessionUser;
  iat: number;
  exp: number;
}

function getSessionSecret(): string {
  // Use environment secret in production Vercel if provided; fallback keeps zero-config demo running.
  return (
    process.env.HRMS_SESSION_SECRET ||
    "hrms-candidate-assessment-demo-ephemeral-signing-key-2026"
  );
}

function signPayload(encodedPayload: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(encodedPayload)
    .digest("base64url");
}

export function createSessionToken(user: SessionUser): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: SignedTokenPayload = {
    user,
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = signPayload(encoded);
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string | undefined): SessionUser | null {
  if (!token || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = signPayload(encoded);
  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");

  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SignedTokenPayload;

    const nowSec = Math.floor(Date.now() / 1000);
    if (!parsed?.user?.role || typeof parsed.exp !== "number" || parsed.exp < nowSec) {
      return null;
    }
    return parsed.user;
  } catch {
    return null;
  }
}

export async function getServerSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(rawToken);
}

export function attachSessionCookie(res: NextResponse, user: SessionUser): void {
  const token = createSessionToken(user);
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });
}

function timingSafePasscodeEqual(provided: string, expected: string): boolean {
  const hashProvided = crypto.createHash("sha256").update(provided, "utf8").digest();
  const hashExpected = crypto.createHash("sha256").update(expected, "utf8").digest();
  return crypto.timingSafeEqual(hashProvided, hashExpected);
}

export function authenticateDemoUser(
  emailOrRole: string,
  passcode: string
): SessionUser | null {
  const normalized = emailOrRole.trim().toLowerCase();
  const matched = DEMO_ACCOUNTS.find(
    (acc) =>
      acc.email.toLowerCase() === normalized ||
      acc.role.toLowerCase() === normalized
  );
  if (!matched) return null;

  if (!timingSafePasscodeEqual(passcode.trim(), matched.passcode)) return null;

  return {
    id: matched.id,
    employeeId: matched.employeeId,
    name: matched.name,
    email: matched.email,
    role: matched.role,
    departmentId: matched.departmentId,
    title: matched.title,
  };
}

export interface WorkspaceLoginCandidate {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  departmentId: string;
  designation: string;
  status: string;
  demoPortalPasscode?: string;
}

export function authenticateEmployeeRecord(
  emp: Employee,
  passcode: string
): SessionUser | null {
  if (emp.status !== "Active" || !passcode.trim()) {
    return null;
  }
  const emailLower = emp.email.trim().toLowerCase();
  const matchedDemo = DEMO_ACCOUNTS.find(
    (a) => a.email.toLowerCase() === emailLower || a.employeeId === emp.id
  );
  if (matchedDemo) {
    const matchesPreset = timingSafePasscodeEqual(passcode.trim(), matchedDemo.passcode);
    const matchesCustom =
      Boolean(emp.demoPortalPasscode) &&
      timingSafePasscodeEqual(passcode.trim(), emp.demoPortalPasscode!);
    if (!matchesPreset && !matchesCustom) {
      return null;
    }
    return {
      id: matchedDemo.id,
      employeeId: emp.id,
      name: emp.name,
      email: emp.email,
      role: matchedDemo.role,
      departmentId: emp.departmentId,
      title: matchedDemo.title,
    };
  }
  if (!emp.demoPortalPasscode || !timingSafePasscodeEqual(passcode.trim(), emp.demoPortalPasscode)) {
    return null;
  }
  return {
    id: `usr-${emp.id}`,
    employeeId: emp.id,
    name: emp.name,
    email: emp.email,
    role: "EMPLOYEE",
    departmentId: emp.departmentId,
    title: `${emp.designation} (Self-Service)`,
  };
}

/**
 * Authenticates newly onboarded or seeded active demo employees strictly
 * into least-privilege EMPLOYEE self-service role (never HR_ADMIN/MANAGER).
 * Rejects malformed client objects and prevents fallback impersonation of
 * privileged DEMO_ACCOUNTS (emp-001..emp-003).
 */
export function authenticateWorkspaceEmployee(
  identifier: string,
  passcode: string,
  candidates: WorkspaceLoginCandidate[]
): SessionUser | null {
  if (!Array.isArray(candidates) || !passcode.trim()) return null;

  const normalized = identifier.trim().toLowerCase();
  const reservedAccountIds = new Set(DEMO_ACCOUNTS.map((a) => a.employeeId.toLowerCase()));
  const reservedEmails = new Set(DEMO_ACCOUNTS.map((a) => a.email.toLowerCase()));
  const reservedRoles = new Set(DEMO_ACCOUNTS.map((a) => a.role.toLowerCase()));

  if (reservedEmails.has(normalized) || reservedRoles.has(normalized)) {
    return null;
  }

  const matched = candidates.find((emp) => {
    if (
      !emp ||
      typeof emp !== "object" ||
      typeof emp.id !== "string" ||
      typeof emp.employeeCode !== "string" ||
      typeof emp.name !== "string" ||
      typeof emp.email !== "string" ||
      typeof emp.departmentId !== "string" ||
      typeof emp.designation !== "string" ||
      typeof emp.demoPortalPasscode !== "string" ||
      emp.status !== "Active"
    ) {
      return false;
    }

    const emailLower = emp.email.trim().toLowerCase();
    const codeLower = emp.employeeCode.trim().toLowerCase();
    if (reservedAccountIds.has(emp.id.toLowerCase()) || reservedEmails.has(emailLower)) {
      return false;
    }

    return emailLower === normalized || codeLower === normalized;
  });

  if (!matched || typeof matched.demoPortalPasscode !== "string" || !matched.demoPortalPasscode) {
    return null;
  }

  if (!timingSafePasscodeEqual(passcode.trim(), matched.demoPortalPasscode)) return null;

  return {
    id: `usr-${matched.id}`,
    employeeId: matched.id,
    name: matched.name,
    email: matched.email,
    role: "EMPLOYEE",
    departmentId: matched.departmentId,
    title: `${matched.designation} (Self-Service)`,
  };
}

export function canViewOrActOnEmployee(
  actor: SessionUser,
  target: Pick<Employee, "id" | "departmentId">
): boolean {
  if (actor.role === "HR_ADMIN") return true;
  if (actor.role === "MANAGER") return actor.departmentId === target.departmentId;
  return actor.employeeId === target.id;
}
