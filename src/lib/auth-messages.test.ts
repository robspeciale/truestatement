import { describe, expect, it } from "vitest";
import {
  ACCOUNT_PASSWORD_MIN_LENGTH,
  AUTH_FAILED,
  AUTH_INVALID_CREDENTIALS,
  AUTH_LINK_EXPIRED,
  AUTH_PASSWORD_TOO_SHORT,
  CONFIG_LOAD_FAILED,
  CREATE_VAULT_SIGNED_IN_HINT,
  FILE_BACKUP_SETUP_HINT,
  INVITE_TITLE,
  SIGNED_OUT_HINT,
  authMessageFromError,
} from "./auth-messages";

describe("auth user-facing errors", () => {
  it("uses a generic failure string with no provider wording", () => {
    expect(AUTH_FAILED.toLowerCase()).not.toMatch(/invalid login|already registered|user not found|email not confirmed/);
    expect(AUTH_FAILED).toMatch(/try again/i);
  });

  it("maps safe provider errors without revealing whether an account exists", () => {
    expect(authMessageFromError({ code: "invalid_credentials" })).toBe(AUTH_INVALID_CREDENTIALS);
    expect(authMessageFromError({ message: "Invalid login credentials" })).toBe(AUTH_INVALID_CREDENTIALS);
    expect(AUTH_INVALID_CREDENTIALS.toLowerCase()).not.toMatch(/not found|already registered|does not exist/);
    expect(authMessageFromError({ code: "weak_password" })).toBe(AUTH_PASSWORD_TOO_SHORT);
    expect(authMessageFromError({ message: "Password should be at least 12 characters" })).toBe(
      AUTH_PASSWORD_TOO_SHORT,
    );
    expect(authMessageFromError({ code: "otp_expired" })).toBe(AUTH_LINK_EXPIRED);
    expect(authMessageFromError({ message: "Email link is invalid or has expired" })).toBe(AUTH_LINK_EXPIRED);
    expect(authMessageFromError({ message: "User already registered" })).toBe(AUTH_FAILED);
    expect(authMessageFromError({ message: "User not found" })).toBe(AUTH_FAILED);
    expect(authMessageFromError(null)).toBe(AUTH_FAILED);
  });

  it("keeps the account password separate from the vault passphrase in setup copy", () => {
    expect(SIGNED_OUT_HINT.toLowerCase()).toMatch(/invitation only/);
    expect(SIGNED_OUT_HINT.toLowerCase()).toMatch(/account password/);
    expect(SIGNED_OUT_HINT.toLowerCase()).not.toMatch(/create an account|same secret|one password/);
    expect(INVITE_TITLE).toBe("Welcome, set your password");
    expect(ACCOUNT_PASSWORD_MIN_LENGTH).toBe(12);
    expect(AUTH_PASSWORD_TOO_SHORT.toLowerCase()).toMatch(/12 characters/);
    expect(CREATE_VAULT_SIGNED_IN_HINT.toLowerCase()).toMatch(/separate from your account password/);
    expect(CREATE_VAULT_SIGNED_IN_HINT.toLowerCase()).toMatch(/cannot be recovered/);
    expect(FILE_BACKUP_SETUP_HINT.toLowerCase()).toMatch(/before creating a new vault/);
    expect(FILE_BACKUP_SETUP_HINT.toLowerCase()).toMatch(/new empty record/);
    expect(CONFIG_LOAD_FAILED.toLowerCase()).toMatch(/try again/);
  });
});
