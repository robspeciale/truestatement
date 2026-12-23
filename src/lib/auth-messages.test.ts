import { describe, expect, it } from "vitest";
import {
  AUTH_FAILED,
  CONFIG_LOAD_FAILED,
  CREATE_VAULT_SIGNED_IN_HINT,
  FILE_BACKUP_SETUP_HINT,
  SIGNED_OUT_HINT,
} from "./auth-messages";

describe("auth user-facing errors", () => {
  it("uses a generic failure string with no provider wording", () => {
    expect(AUTH_FAILED.toLowerCase()).not.toMatch(/invalid login|already registered|user not found|email not confirmed/);
    expect(AUTH_FAILED).toMatch(/try again/i);
  });

  it("keeps the account password separate from the vault passphrase in setup copy", () => {
    expect(SIGNED_OUT_HINT.toLowerCase()).toMatch(/account password/);
    expect(SIGNED_OUT_HINT.toLowerCase()).not.toMatch(/same secret|one password/);
    expect(CREATE_VAULT_SIGNED_IN_HINT.toLowerCase()).toMatch(/separate from your account password/);
    expect(CREATE_VAULT_SIGNED_IN_HINT.toLowerCase()).toMatch(/cannot be recovered/);
    expect(FILE_BACKUP_SETUP_HINT.toLowerCase()).toMatch(/before creating a new vault/);
    expect(FILE_BACKUP_SETUP_HINT.toLowerCase()).toMatch(/new empty record/);
    expect(CONFIG_LOAD_FAILED.toLowerCase()).toMatch(/try again/);
  });
});
