import type { PublicSupabaseConfig } from "./supabase/env";

export type PublicConfigResult =
  | { kind: "configured"; supabase: PublicSupabaseConfig }
  | { kind: "unconfigured" }
  | { kind: "error" };

function isConfigured(value: unknown): value is PublicSupabaseConfig {
  if (!value || typeof value !== "object") {
    return false;
  }
  const url = (value as { url?: unknown }).url;
  const publishableKey = (value as { publishableKey?: unknown }).publishableKey;
  if (typeof url !== "string" || !url.trim()) {
    return false;
  }
  if (typeof publishableKey !== "string" || !publishableKey.trim()) {
    return false;
  }
  if (publishableKey.startsWith("sb_secret_") || publishableKey.includes("service_role")) {
    return false;
  }
  return true;
}

/**
 * HTTP 200 `{ supabase: null }` means Auth is not configured.
 * Non-OK responses, HTML, and malformed JSON are errors — not local-only setup.
 */
export async function parsePublicConfigResponse(response: Response): Promise<PublicConfigResult> {
  if (!response.ok) {
    return { kind: "error" };
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return { kind: "error" };
  }
  if (!body || typeof body !== "object" || !("supabase" in body)) {
    return { kind: "error" };
  }
  const supabase = (body as { supabase: unknown }).supabase;
  if (supabase === null) {
    return { kind: "unconfigured" };
  }
  if (!isConfigured(supabase)) {
    return { kind: "error" };
  }
  return {
    kind: "configured",
    supabase: { url: supabase.url.replace(/\/$/, ""), publishableKey: supabase.publishableKey },
  };
}

export async function loadPublicConfig(
  fetchFn: typeof fetch = fetch,
): Promise<PublicConfigResult> {
  try {
    const response = await fetchFn("/api/public-config");
    return await parsePublicConfigResponse(response);
  } catch {
    return { kind: "error" };
  }
}
