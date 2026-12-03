import { NextResponse } from "next/server";
import { parseJsonBody, requireAuth } from "@/lib/api-guards";
import {
  checkSupabaseHealth,
  loadFullStateFromDb,
  markNotificationsReadDb,
  scopeWorkspaceForSession,
} from "@/lib/supabase/repository";
import { isSupabaseDbConfigured } from "@/lib/supabase/server";

export async function GET() {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  if (!isSupabaseDbConfigured()) {
    return NextResponse.json({
      mode: "local_fallback",
      database: { configured: false, connected: false },
      state: null,
      isEmpty: false,
    });
  }

  try {
    const health = await checkSupabaseHealth();
    if (!health.connected) {
      return NextResponse.json(
        {
          mode: "supabase_error",
          database: health,
          error: health.error ?? "Unable to reach Supabase PostgreSQL.",
        },
        { status: 503 }
      );
    }

    const fullState = await loadFullStateFromDb();
    const scopedState = scopeWorkspaceForSession(fullState, auth.session);

    return NextResponse.json({
      mode: "supabase",
      database: health,
      state: scopedState,
      isEmpty: fullState.employees.length === 0,
    });
  } catch (err) {
    return NextResponse.json(
      {
        mode: "supabase_error",
        error: err instanceof Error ? err.message : "Failed to load database workspace.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  const auth = await requireAuth();
  if (auth.errorResponse) return auth.errorResponse;

  const parsed = await parseJsonBody<{ action?: string }>(req);
  if (parsed.errorResponse) return parsed.errorResponse;

  if (parsed.data.action === "mark_notifications_read") {
    if (isSupabaseDbConfigured()) {
      try {
        await markNotificationsReadDb();
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "Failed to mark notifications read." },
          { status: 500 }
        );
      }
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported workspace action." }, { status: 400 });
}
