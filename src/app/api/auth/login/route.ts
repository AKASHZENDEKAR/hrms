import { NextResponse } from "next/server";
import { parseJsonBody } from "@/lib/api-guards";
import {
  attachSessionCookie,
  authenticateDemoUser,
  authenticateEmployeeRecord,
  authenticateWorkspaceEmployee,
  type WorkspaceLoginCandidate,
} from "@/lib/auth";
import { findEmployeeByIdentifierDb } from "@/lib/supabase/repository";
import { isSupabaseDbConfigured } from "@/lib/supabase/server";
import type { SessionUser } from "@/types/hrms";

interface LoginBody {
  identifier?: string;
  passcode?: string;
  demoEmployees?: WorkspaceLoginCandidate[];
}

export async function POST(req: Request) {
  const parsed = await parseJsonBody<LoginBody>(req);
  if (parsed.errorResponse) return parsed.errorResponse;

  const identifier = String(parsed.data.identifier ?? "").trim();
  const passcode = String(parsed.data.passcode ?? "").trim();

  if (!identifier || !passcode) {
    return NextResponse.json(
      { error: "Demo role/email and passcode are required." },
      { status: 400 }
    );
  }

  let user: SessionUser | null = null;

  if (isSupabaseDbConfigured()) {
    let checkedDb = false;
    try {
      const { employee: dbEmp, dbHasEmployees } =
        await findEmployeeByIdentifierDb(identifier);
      if (dbHasEmployees) {
        checkedDb = true;
        if (dbEmp) {
          user = authenticateEmployeeRecord(dbEmp, passcode);
        } else {
          // Non-email role aliases (e.g. "HR_ADMIN") still resolve via DEMO_ACCOUNTS when active
          const preset = authenticateDemoUser(identifier, passcode);
          if (preset?.role === "HR_ADMIN") {
            user = preset;
          }
        }
      }
    } catch {
      checkedDb = false;
    }

    if (!checkedDb) {
      user = authenticateDemoUser(identifier, passcode);
    }
  } else {
    user = authenticateDemoUser(identifier, passcode);
    if (!user) {
      const demoEmployees = Array.isArray(parsed.data.demoEmployees)
        ? parsed.data.demoEmployees.slice(0, 250)
        : [];
      user = authenticateWorkspaceEmployee(identifier, passcode, demoEmployees);
    }
  }

  if (!user) {
    return NextResponse.json(
      {
        error:
          "Invalid demo credentials or inactive account. Check your email ID and demo passcode.",
      },
      { status: 401 }
    );
  }

  const res = NextResponse.json({ user, demoMode: true });
  attachSessionCookie(res, user);
  return res;
}
