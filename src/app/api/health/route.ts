import { NextResponse } from "next/server";
import { checkSupabaseHealth } from "@/lib/supabase/repository";

export async function GET() {
  const database = await checkSupabaseHealth();
  return NextResponse.json({
    status: "ok",
    environment: database.connected ? "SUPABASE_POSTGRES" : "DEMO_LOCAL_FALLBACK",
    database,
    timestamp: new Date().toISOString(),
  });
}
