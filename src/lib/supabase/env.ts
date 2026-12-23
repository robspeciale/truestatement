/** Public browser config. Never include a secret or service-role key here. */
export interface PublicSupabaseConfig {
  url: string;
  publishableKey: string;
}

/** Server-only config for /api/sync storage. Secret must never ship to the client. */
export interface ServerSupabaseConfig {
  url: string;
  secretKey: string;
}

function trimUrl(url: string): string {
  return url.replace(/\/$/, "");
}

function readEnv(...names: string[]): string {
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) {
      return value;
    }
  }
  return "";
}

/** True when the client may sign in (URL + publishable key). */
export function publicSupabaseConfig(): PublicSupabaseConfig | null {
  const url = readEnv("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL");
  const publishableKey = readEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  if (!url || !publishableKey) {
    return null;
  }
  if (publishableKey.startsWith("sb_secret_") || publishableKey.includes("service_role")) {
    return null;
  }
  return { url: trimUrl(url), publishableKey };
}

/** True when the server can store ciphertext (URL + secret). */
export function serverSupabaseConfig(): ServerSupabaseConfig | null {
  const url = readEnv("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL");
  const secretKey = readEnv("SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !secretKey) {
    return null;
  }
  return { url: trimUrl(url), secretKey };
}

export function isAuthConfigured(): boolean {
  return publicSupabaseConfig() !== null;
}

export function isSyncConfigured(): boolean {
  return serverSupabaseConfig() !== null;
}
