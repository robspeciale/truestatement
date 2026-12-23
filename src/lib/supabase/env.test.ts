import { afterEach, describe, expect, it } from "vitest";
import { isAuthConfigured, isSyncConfigured, publicSupabaseConfig, serverSupabaseConfig } from "./env";

const KEYS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_URL",
  "SUPABASE_SECRET_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
] as const;

const saved: Record<string, string | undefined> = {};

function clearEnv() {
  for (const key of KEYS) {
    saved[key] = process.env[key];
    delete process.env[key];
  }
}

function restoreEnv() {
  for (const key of KEYS) {
    if (saved[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = saved[key];
    }
  }
}

describe("supabase env", () => {
  afterEach(() => {
    restoreEnv();
  });

  it("is local-only when nothing is set", () => {
    clearEnv();
    expect(publicSupabaseConfig()).toBeNull();
    expect(serverSupabaseConfig()).toBeNull();
    expect(isAuthConfigured()).toBe(false);
    expect(isSyncConfigured()).toBe(false);
  });

  it("exposes only the publishable key to the client", () => {
    clearEnv();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co/";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
    process.env.SUPABASE_SECRET_KEY = "sb_secret_test";
    expect(publicSupabaseConfig()).toEqual({
      url: "https://example.supabase.co",
      publishableKey: "sb_publishable_test",
    });
    expect(JSON.stringify(publicSupabaseConfig())).not.toContain("sb_secret");
  });

  it("refuses a secret key in the publishable slot", () => {
    clearEnv();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_secret_oops";
    expect(publicSupabaseConfig()).toBeNull();
  });

  it("accepts SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY on the server", () => {
    clearEnv();
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "legacy-service-role";
    expect(serverSupabaseConfig()?.secretKey).toBe("legacy-service-role");
    process.env.SUPABASE_SECRET_KEY = "sb_secret_new";
    expect(serverSupabaseConfig()?.secretKey).toBe("sb_secret_new");
  });
});
