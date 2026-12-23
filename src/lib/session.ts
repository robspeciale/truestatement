import { fetchTimeout } from "./sync-auth";

export interface SessionVerifier {
  getUserId(request: Request): Promise<string | null>;
}

/** JWT from Authorization: Bearer. Vault tokens go on x-vault-token, not here. */
export function readAccessToken(request: Request): string | null {
  const dedicated = request.headers.get("x-supabase-access-token")?.trim();
  if (dedicated) {
    return dedicated;
  }
  const auth = request.headers.get("authorization");
  if (!auth?.toLowerCase().startsWith("bearer ")) {
    return null;
  }
  const token = auth.slice(7).trim();
  if (!token || token.split(".").length !== 3) {
    return null;
  }
  return token;
}

export function memorySession(userId: string | null): SessionVerifier {
  return {
    async getUserId() {
      return userId;
    },
  };
}

/**
 * Verifies the presented access token with GoTrue and returns auth.uid().
 * Any network, parse, or status failure is null (fail closed).
 */
export function supabaseSessionVerifier(
  cfg: { url: string; apikey: string },
  fetchFn: typeof fetch = fetch,
): SessionVerifier {
  return {
    async getUserId(request) {
      const token = readAccessToken(request);
      if (!token) {
        return null;
      }
      try {
        const response = await fetchFn(`${cfg.url}/auth/v1/user`, {
          headers: {
            apikey: cfg.apikey,
            Authorization: `Bearer ${token}`,
          },
          signal: fetchTimeout(),
        });
        if (response.status !== 200) {
          return null;
        }
        const body = (await response.json()) as { id?: unknown };
        return typeof body.id === "string" && body.id.length > 0 ? body.id : null;
      } catch {
        return null;
      }
    },
  };
}
