import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

let cachedPublicClient: SupabaseClient | null = null;

export function hasPublicSupabaseEnv(): boolean {
  return Boolean(supabaseUrl.trim() && supabaseAnonKey.trim());
}

/**
 * Browser/public anon Supabase client. Uses ONLY NEXT_PUBLIC_* keys.
 * All privileged queries and mutations route through server API handlers.
 */
export function getSupabasePublicClient(): SupabaseClient | null {
  if (!hasPublicSupabaseEnv()) return null;
  if (!cachedPublicClient) {
    cachedPublicClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return cachedPublicClient;
}
