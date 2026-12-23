import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { allowedEmailOtpType, GET } from "./route";

describe("allowedEmailOtpType", () => {
  it("allowlists recovery, signup, email, and magiclink", () => {
    expect(allowedEmailOtpType("recovery")).toBe("recovery");
    expect(allowedEmailOtpType("signup")).toBe("signup");
    expect(allowedEmailOtpType("email")).toBe("email");
    expect(allowedEmailOtpType("magiclink")).toBe("magiclink");
  });

  it("rejects anything else", () => {
    expect(allowedEmailOtpType("invite")).toBeNull();
    expect(allowedEmailOtpType("email_change")).toBeNull();
    expect(allowedEmailOtpType("recovery ")).toBeNull();
    expect(allowedEmailOtpType("RECOVERY")).toBeNull();
    expect(allowedEmailOtpType("")).toBeNull();
    expect(allowedEmailOtpType(null)).toBeNull();
  });
});

describe("/auth/confirm", () => {
  it("redirects unknown OTP types to the error page", async () => {
    const res = await GET(
      new NextRequest("http://local/auth/confirm?token_hash=abc&type=invite"),
    );
    expect(res.status).toBeGreaterThanOrEqual(300);
    expect(res.status).toBeLessThan(400);
    expect(res.headers.get("location")).toBe("http://local/auth/error");
  });
});
