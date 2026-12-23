export type SetupAuthStatus =
  | "loading"
  | "unavailable"
  | "config-error"
  | "signed-out"
  | "signed-in"
  | "recovery";

export type CloudCopyStatus = "idle" | "checking" | "present" | "absent" | "error";

export type SetupScreen =
  | { kind: "loading" }
  | { kind: "account" }
  | { kind: "create-vault"; signedIn: boolean; email?: string }
  | { kind: "restore"; email?: string }
  | { kind: "cloud-error"; email?: string }
  | { kind: "config-error" };

/**
 * Which setup screen to show on a device with no local vault.
 * Account password and vault passphrase stay separate secrets.
 */
export function resolveSetupScreen(input: {
  authStatus: SetupAuthStatus;
  cloudCopy: CloudCopyStatus;
  email?: string | null;
}): SetupScreen {
  const email = input.email ?? undefined;
  switch (input.authStatus) {
    case "loading":
      return { kind: "loading" };
    case "unavailable":
      return { kind: "create-vault", signedIn: false };
    case "config-error":
      return { kind: "config-error" };
    case "signed-out":
      return { kind: "account" };
    case "recovery":
      return { kind: "loading" };
    case "signed-in":
      return signedInSetup(input.cloudCopy, email);
    default: {
      const _exhaustive: never = input.authStatus;
      return _exhaustive;
    }
  }
}

function signedInSetup(cloudCopy: CloudCopyStatus, email?: string): SetupScreen {
  switch (cloudCopy) {
    case "idle":
    case "checking":
      return { kind: "loading" };
    case "present":
      return { kind: "restore", email };
    case "absent":
      return { kind: "create-vault", signedIn: true, email };
    case "error":
      return { kind: "cloud-error", email };
    default: {
      const _exhaustive: never = cloudCopy;
      return _exhaustive;
    }
  }
}
