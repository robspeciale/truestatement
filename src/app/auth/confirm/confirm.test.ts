import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { redirectOnRequestHost } from "@/lib/supabase/server";
import { allowedEmailOtpType, defaultNextPath, GET } from "./route";

describe("allowedEmailOtpType", () => {
  it("allowlists recovery, invite, email, and magiclink", () => {
    expect(allowedEmailOtpType("recovery")).toBe("recovery");
    expect(allowedEmailOtpType("invite")).toBe("invite");
    expect(allowedEmailOtpType("email")).toBe("email");
    expect(allowedEmailOtpType("magiclink")).toBe("magiclink");
  });

  it("rejects signup and anything else", () => {
    expect(allowedEmailOtpType("signup")).toBeNull();
    expect(allowedEmailOtpType("email_change")).toBeNull();
    expect(allowedEmailOtpType("recovery ")).toBeNull();
    expect(allowedEmailOtpType("RECOVERY")).toBeNull();
    expect(allowedEmailOtpType("")).toBeNull();
    expect(allowedEmailOtpType(null)).toBeNull();
  });
});

describe("defaultNextPath", () => {
  it("sends invite and recovery to set-password", () => {
    expect(defaultNextPath("recovery")).toBe("/auth/update-password");
    expect(defaultNextPath("invite")).toBe("/auth/update-password?type=invite");
    expect(defaultNextPath("email")).toBe("/");
    expect(defaultNextPath("magiclink")).toBe("/");
  });
});

describe("/auth/confirm", () => {
  it("redirects unknown OTP types to the error page", async () => {
    const res = await GET(
      new NextRequest("http://local/auth/confirm?token_hash=abc&type=signup"),
    );
    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);
    expect(res.headers.get("location")).toBe("http://local/auth/error");
  });
});

describe("redirectOnRequestHost", () => {
  it("uses the Host header, not localhost advertised by the server", () => {
    const request = new NextRequest("http://localhost:3012/auth/confirm", {
      headers: { host: "127.0.0.1:3012" },
    });
    const res = redirectOnRequestHost(request, "/auth/update-password?type=invite");
    expect(res.headers.get("location")).toBe(
      "http://127.0.0.1:3012/auth/update-password?type=invite",
    );
  });
});
