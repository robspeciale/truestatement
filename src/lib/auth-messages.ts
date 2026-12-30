/** User-facing copy. Account password and vault passphrase are different secrets. */

export const ACCOUNT_PASSWORD_HINT =
  "Used to sign in on another phone. This is not the passphrase that seals your record.";

export const VAULT_PASSPHRASE_HINT =
  "Seals this record on the device. If you forget it, the records cannot be recovered.";

export const CREATE_VAULT_LOCAL_HINT =
  "Create a passphrase to lock this record. If you forget it, the records cannot be recovered.";

export const CREATE_VAULT_SIGNED_IN_HINT =
  "This vault passphrase encrypts your records on this device. It is separate from your account password. If you forget it, the records cannot be recovered.";

export const FILE_BACKUP_SETUP_HINT =
  "Restore an encrypted backup file before creating a new vault. Creating a vault first links this account to a new empty record.";

export const SIGNED_OUT_HINT =
  "Access is by invitation only. Sign in with the email you were invited on. The account password is not the passphrase that seals your record.";

export const RESET_PASSWORD_HINT =
  "This resets your sign-in password only. It cannot unlock sealed records. You still need your vault passphrase.";

export const RESET_SENT =
  "If that email is registered, we sent a reset link. It does not change your vault passphrase.";

export const SIGN_IN_TO_SYNC = "Sign in to save an encrypted copy on other devices.";

export const AUTH_UNAVAILABLE = "Account sign-in is not enabled on this server. Records stay on this device.";

export const CONFIG_LOAD_FAILED =
  "Could not reach sign-in. Check your connection and try again.";

export const CONTINUE_OFFLINE = "Use this device only";

export const CLOUD_RESTORE_FAILED =
  "Could not open the encrypted copy. Check the passphrase and try again.";

export const FIRST_COPY_FAILED = "Could not save an encrypted copy. You can retry from You.";

/** Generic account error. Never echo provider strings (they can leak whether an email exists). */
export const AUTH_FAILED = "Could not continue. Check the details and try again.";

export const ACCOUNT_PASSWORD_MIN_LENGTH = 12;

export const AUTH_INVALID_CREDENTIALS = "Email or password is incorrect.";

export const AUTH_PASSWORD_TOO_SHORT = `Use at least ${ACCOUNT_PASSWORD_MIN_LENGTH} characters.`;

export const AUTH_LINK_EXPIRED = "This link has expired. Request a new email and try again.";

export const RECOVERY_TITLE = "Choose a new sign-in password";

export const RECOVERY_BODY =
  "This is your account password, not your vault passphrase. Sealed records still need the passphrase you created on this record.";

export const INVITE_TITLE = "Welcome, set your password";

export const INVITE_BODY =
  "Choose an account password to finish your invitation. This is not the passphrase that seals your record.";

export const NO_CLOUD_COPY =
  "No encrypted copy is linked to this account yet. Create a vault on this phone to start one.";

export const CLOUD_COPY_CHECK_FAILED = "Could not check for an encrypted copy. Try again.";

/** Map provider errors to safe copy. Unknown strings stay generic. */
export function authMessageFromError(error: { message?: string | null; code?: string | null } | null | undefined): string {
  const code = (error?.code ?? "").toLowerCase();
  const message = (error?.message ?? "").toLowerCase();
  if (code === "invalid_credentials" || message.includes("invalid login credentials")) {
    return AUTH_INVALID_CREDENTIALS;
  }
  if (
    code === "weak_password" ||
    message.includes("password should be at least") ||
    message.includes("password is too short")
  ) {
    return AUTH_PASSWORD_TOO_SHORT;
  }
  if (
    code === "otp_expired" ||
    message.includes("email link is invalid or has expired") ||
    message.includes("token has expired or is invalid")
  ) {
    return AUTH_LINK_EXPIRED;
  }
  return AUTH_FAILED;
}
