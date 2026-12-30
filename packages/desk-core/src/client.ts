import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { DeskConfig } from "./types.js";

export function createDeskClient(config: DeskConfig, accessToken?: string): SupabaseClient {
  return createClient(config.url, config.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    ...(accessToken ? { global: { headers: { Authorization: `Bearer ${accessToken}` } } } : {}),
  });
}
