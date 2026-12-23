import { afterEach, describe, expect, it } from "vitest";
import { GET } from "./route";

const KEYS = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_URL", "SUPABASE_SECRET_KEY"] as const;
const saved: Record<string, string | undefined> = {};

function clearEnv() {
  for (const key of KEYS) {
    saved[key] = process.env[key];
    delete process.env[key];
  }
}

function restore() {
  for (const key of KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
}

describe("GET /api/public-config", () => {
  afterEach(restore);

  it("returns null when auth is not configured", async () => {
    clearEnv();
    const res = await GET();
    expect(await res.json()).toEqual({ supabase: null });
  });

  it("never includes a secret key", async () => {
    clearEnv();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
    process.env.SUPABASE_SECRET_KEY = "sb_secret_hidden";
    const res = await GET();
    const body = JSON.stringify(await res.json());
    expect(body).toContain("sb_publishable_test");
    expect(body).not.toContain("sb_secret");
  });
});
