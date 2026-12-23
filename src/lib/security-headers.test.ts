import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, STATIC_SECURITY_HEADERS } from "./security-headers";

describe("security headers", () => {
  it("sets CSP with nonce, plus referrer, permissions, COOP, and nosniff", () => {
    const csp = contentSecurityPolicy({ nonce: "abc123" });
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-src 'self' blob:");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("https://*.supabase.co");
    expect(csp).not.toContain("ws:");

    const dev = contentSecurityPolicy({ nonce: "abc123", isDev: true });
    expect(dev).toContain("'unsafe-eval'");
    expect(dev).toContain("ws:");

    const keys = Object.fromEntries(STATIC_SECURITY_HEADERS.map((h) => [h.key, h.value]));
    expect(keys["Referrer-Policy"]).toBe("no-referrer");
    expect(keys["Permissions-Policy"]).toMatch(/microphone=\(self\)/);
    expect(keys["Cross-Origin-Opener-Policy"]).toBe("same-origin");
    expect(keys["X-Content-Type-Options"]).toBe("nosniff");
  });
});
