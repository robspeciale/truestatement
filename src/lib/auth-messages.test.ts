import { describe, expect, it } from "vitest";
import { AUTH_FAILED } from "./auth-messages";

describe("auth user-facing errors", () => {
  it("uses a generic failure string with no provider wording", () => {
    expect(AUTH_FAILED.toLowerCase()).not.toMatch(/invalid login|already registered|user not found|email not confirmed/);
    expect(AUTH_FAILED).toMatch(/try again/i);
  });
});
