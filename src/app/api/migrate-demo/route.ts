import { NextResponse } from "next/server";
import { parseJsonBody, requireAuth } from "@/lib/api-guards";
import { createInitialHrmsState } from "@/lib/seed-data";
import {
  loadFullStateFromDb,
  migrateDemoWorkspaceToDb,
  scopeWorkspaceForSession,
} from "@/lib/supabase/repository";
import { isSupabaseDbConfigured } from "@/lib/supabase/server";
import type { HrmsState } from "@/types/hrms";

interface MigrateDemoBody {
  state?: HrmsState;
  seedDefaults?: boolean;
}

export async function POST(req: Request) {
  const auth = await requireAuth(["HR_ADMIN"]);
  if (auth.errorResponse) return auth.errorResponse;

  if (!isSupabaseDbConfigured()) {
    return NextResponse.json(
      {
        error:
          "Supabase PostgreSQL is not configured. Add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to .env.local first.",
      },
      { status: 400 }
    );
  }

  const parsed = await parseJsonBody<MigrateDemoBody>(req);
  if (parsed.errorResponse) return parsed.errorResponse;

  try {
    const sourceState =
      parsed.data.seedDefaults || !parsed.data.state
        ? createInitialHrmsState()
        : parsed.data.state;

    const report = await migrateDemoWorkspaceToDb(sourceState, auth.session);
    const fullState = await loadFullStateFromDb();
    const scopedState = scopeWorkspaceForSession(fullState, auth.session);

    return NextResponse.json({
      ...report,
      state: scopedState,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Demo migration failed.",
      },
      { status: 500 }
    );
  }
}
