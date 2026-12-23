import type { BackupFile } from "./types";

export function isBackupFile(value: unknown): value is BackupFile {
  if (!value || typeof value !== "object") {
    return false;
  }
  const file = value as Partial<BackupFile>;
  const kdf = file.kdf;
  return (
    file.version === 1 &&
    typeof file.vaultId === "string" &&
    typeof file.ivBase64 === "string" &&
    typeof file.ciphertextBase64 === "string" &&
    !!kdf &&
    kdf.name === "PBKDF2" &&
    kdf.hash === "SHA-256" &&
    typeof kdf.iterations === "number" &&
    typeof kdf.saltBase64 === "string"
  );
}
