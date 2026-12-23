import { publicSupabaseConfig } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

/** Public URL + publishable key only. Never includes a secret. */
export async function GET() {
  const config = publicSupabaseConfig();
  return Response.json({
    supabase: config ? { url: config.url, publishableKey: config.publishableKey } : null,
  });
}
