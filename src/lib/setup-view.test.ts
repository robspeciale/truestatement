import { describe, expect, it } from "vitest";
import { resolveSetupScreen, type CloudCopyStatus } from "./setup-view";

describe("resolveSetupScreen", () => {
  it("shows loading while auth status is unresolved so create-vault never flashes", () => {
    expect(resolveSetupScreen({ authStatus: "loading", cloudCopy: "idle" })).toEqual({ kind: "loading" });
  });

  it("opens email/password first when signed out", () => {
    expect(resolveSetupScreen({ authStatus: "signed-out", cloudCopy: "idle" })).toEqual({ kind: "account" });
  });

  it("opens local create vault when auth is unavailable", () => {
    expect(resolveSetupScreen({ authStatus: "unavailable", cloudCopy: "idle" })).toEqual({
      kind: "create-vault",
      signedIn: false,
    });
  });

  it("does not fall through to create vault when public config failed to load", () => {
    expect(resolveSetupScreen({ authStatus: "config-error", cloudCopy: "idle" })).toEqual({
      kind: "config-error",
    });
  });

  it("waits on a loading state while a signed-in cloud copy is checked", () => {
    for (const cloudCopy of ["idle", "checking"] as CloudCopyStatus[]) {
      expect(resolveSetupScreen({ authStatus: "signed-in", cloudCopy, email: "a@b.c" })).toEqual({
        kind: "loading",
      });
    }
  });

  it("restores from the cloud copy when the signed-in account already has a backup", () => {
    expect(
      resolveSetupScreen({ authStatus: "signed-in", cloudCopy: "present", email: "parent@example.com" }),
    ).toEqual({ kind: "restore", email: "parent@example.com" });
  });

  it("creates a vault when signed in with no backup", () => {
    expect(
      resolveSetupScreen({ authStatus: "signed-in", cloudCopy: "absent", email: "parent@example.com" }),
    ).toEqual({ kind: "create-vault", signedIn: true, email: "parent@example.com" });
  });

  it("surfaces a retryable error when the backup check fails", () => {
    expect(
      resolveSetupScreen({ authStatus: "signed-in", cloudCopy: "error", email: "parent@example.com" }),
    ).toEqual({ kind: "cloud-error", email: "parent@example.com" });
  });
});
