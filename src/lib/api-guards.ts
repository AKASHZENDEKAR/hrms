import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import type { AuditLogEntry, Role, SessionUser } from "@/types/hrms";

export async function requireAuth(allowedRoles?: Role[]): Promise<
  | { session: SessionUser; errorResponse?: undefined }
  | { session?: undefined; errorResponse: NextResponse }
> {
  const session = await getServerSession();
  if (!session) {
    return {
      errorResponse: NextResponse.json(
        { error: "Authentication required. Please sign in with a demo role." },
        { status: 401 }
      ),
    };
  }
  if (allowedRoles && !allowedRoles.includes(session.role)) {
    return {
      errorResponse: NextResponse.json(
        {
          error: `Forbidden: ${session.role} does not have permission for this action (requires ${allowedRoles.join(" or ")}).`,
        },
        { status: 403 }
      ),
    };
  }
  return { session };
}

export async function parseJsonBody<T>(req: Request): Promise<
  | { data: T; errorResponse?: undefined }
  | { data?: undefined; errorResponse: NextResponse }
> {
  try {
    const data = (await req.json()) as T;
    if (!data || typeof data !== "object") {
      return {
        errorResponse: NextResponse.json(
          { error: "Invalid JSON request body." },
          { status: 400 }
        ),
      };
    }
    return { data };
  } catch {
    return {
      errorResponse: NextResponse.json(
        { error: "Malformed JSON payload." },
        { status: 400 }
      ),
    };
  }
}

export function createAuditEntry(
  actor: SessionUser,
  action: string,
  entityType: string,
  entityId: string,
  summary: string
): AuditLogEntry {
  return {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    actorId: actor.employeeId,
    actorName: actor.name,
    actorRole: actor.role,
    action,
    entityType,
    entityId,
    summary,
  };
}
