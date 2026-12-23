import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PublicSupabaseConfig } from "./env";

let client: SupabaseClient | null = null;
let clientKey = "";

/** Browser client with cookie session (PKCE). Call only with public config. */
export function createBrowserSupabase(config: PublicSupabaseConfig): SupabaseClient {
  const key = `${config.url}:${config.publishableKey}`;
  if (client && clientKey === key) {
    return client;
  }
  client = createBrowserClient(config.url, config.publishableKey);
  clientKey = key;
  return client;
}
