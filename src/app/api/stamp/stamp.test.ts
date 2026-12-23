import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { handleStamp, POST } from "./route";
import { resetRateLimits } from "@/lib/rate-limit";
import { memorySession } from "@/lib/session";

const HASH = "a".repeat(64);

const AUTH_KEYS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_URL",
  "SUPABASE_SECRET_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
] as const;

function clearAuthEnv() {
  for (const key of AUTH_KEYS) {
    delete process.env[key];
  }
}

function enableAuthEnv() {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
}

function stampRequest(init: { jwt?: string | null; hash?: string } = {}): Request {
  const headers = new Headers({ "content-type": "application/json" });
  if (init.jwt) {
    headers.set("authorization", `Bearer ${init.jwt}`);
  }
  return new Request("http://local/api/stamp", {
    method: "POST",
    headers,
    body: JSON.stringify({ hash: init.hash ?? HASH, method: "opentimestamps" }),
  });
}

describe("/api/stamp", () => {
  beforeEach(() => {
    resetRateLimits();
    clearAuthEnv();
  });

  afterEach(() => {
    clearAuthEnv();
  });

  it("returns 400 for invalid JSON", async () => {
    const res = await POST(
      new Request("http://local/api/stamp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{not-json",
      }),
    );
    expect(res.status).toBe(400);
    expect(await res.text()).toBe("Request failed");
  });

  it("returns 400 for a missing hash", async () => {
    const res = await POST(
      new Request("http://local/api/stamp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ method: "opentimestamps" }),
      }),
    );
    expect(res.status).toBe(400);
  });

  it("returns 401 when supabase is configured and the caller is unauthenticated", async () => {
    enableAuthEnv();
    const res = await handleStamp(stampRequest(), { session: memorySession(null) });
    expect(res.status).toBe(401);
    expect(await res.text()).toBe("Request failed");
  });

  it("stamps when supabase is configured and the session is valid", async () => {
    enableAuthEnv();
    const fetchFn: typeof fetch = async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 });
    const res = await handleStamp(stampRequest({ jwt: "aaa.bbb.ccc" }), {
      session: memorySession("user-1"),
      fetchFn,
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { method?: string; proofBase64?: string };
    expect(body.method).toBe("opentimestamps");
    expect(body.proofBase64).toBeTruthy();
  });
});
