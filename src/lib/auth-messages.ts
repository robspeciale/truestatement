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
  "Sign in or create an account. The account password is not the passphrase that seals your record.";

export const RESET_PASSWORD_HINT =
  "This resets your sign-in password only. It cannot unlock sealed records. You still need your vault passphrase.";

export const RESET_SENT =
  "If that email is registered, we sent a reset link. It does not change your vault passphrase.";

export const CONFIRM_EMAIL =
  "Check your email to confirm this address, then sign in. Your vault passphrase stays on this device.";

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

export const RECOVERY_TITLE = "Choose a new sign-in password";

export const RECOVERY_BODY =
  "This is your account password, not your vault passphrase. Sealed records still need the passphrase you created on this record.";

export const NO_CLOUD_COPY =
  "No encrypted copy is linked to this account yet. Create a vault on this phone to start one.";

export const CLOUD_COPY_CHECK_FAILED = "Could not check for an encrypted copy. Try again.";
