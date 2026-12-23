import { saveSettings } from "./db";
import { uploadSnapshot, type SyncResult } from "./sync";
import { exportEncryptedBackup, type OpenVault } from "./vault";

/** First encrypted copy for a signed-in account. */
export async function uploadFirstCloudCopy(
  vault: OpenVault,
  passphrase: string,
  accessToken: string,
): Promise<SyncResult> {
  const backup = await exportEncryptedBackup(vault, passphrase);
  const result = await uploadSnapshot(backup, {
    accessToken,
    vaultToken: vault.syncToken,
  });
  if (!result.ok) {
    return result;
  }
  vault.settings = {
    ...vault.settings,
    lastSyncAt: new Date().toISOString(),
    syncEnabled: true,
  };
  await saveSettings(vault.key, vault.meta.vaultId, vault.settings);
  return result;
}
