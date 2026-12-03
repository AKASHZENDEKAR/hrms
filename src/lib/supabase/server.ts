import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cachedAdminClient: SupabaseClient | null = null;

/**
 * Checks whether server-side Supabase PostgreSQL credentials are configured.
 * SUPABASE_SERVICE_ROLE_KEY is strictly server-only and never prefixed with NEXT_PUBLIC_.
 */
export function isSupabaseDbConfigured(): boolean {
  if (typeof window !== "undefined") return false;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return Boolean(
    url &&
      serviceKey &&
      url.startsWith("http") &&
      !url.includes("your-project-ref") &&
      !serviceKey.includes("your-supabase-service-role") &&
      !serviceKey.includes("your-service-role")
  );
}

/**
 * Returns a privileged server-side Supabase client that bypasses anon restrictions
 * only inside Next.js Route Handlers after verifying signed HMAC session RBAC.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  if (typeof window !== "undefined") {
    throw new Error("Security violation: getSupabaseAdmin() cannot execute in browser code.");
  }
  if (!isSupabaseDbConfigured()) return null;

  if (!cachedAdminClient) {
    cachedAdminClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!.trim(),
      process.env.SUPABASE_SERVICE_ROLE_KEY!.trim(),
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    );
  }
  return cachedAdminClient;
}
