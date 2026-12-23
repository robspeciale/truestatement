import { encryptBackup, decryptBackup, type VaultSnapshot } from "./backup";
import {
  deriveVaultSecrets,
  KDF_ITERATIONS,
  kdfIterationsInRange,
  makeVerifier,
  randomBytes,
  verifyPassphrase,
} from "./crypto";
import { bytesToBase64, base64ToBytes } from "./bytes";
import {
  clearFiles,
  insertMetaExclusive,
  loadChildren,
  loadDraft,
  loadEntries,
  loadFile,
  loadMeta,
  loadSettings,
  listFileIds,
  saveChildren,
  saveDraft,
  saveEntries,
  saveFile,
  saveMeta,
  saveSettings,
  VaultExistsError,
} from "./db";
import { RestoreError, type RestoreMode, inspectBackup, assertRestoreAllowed } from "./restore";
import type { BackupFile, Child, Draft, SealedEntry, Settings, VaultMeta } from "./types";

export interface OpenVault {
  key: CryptoKey;
  syncToken: string;
  meta: VaultMeta;
  entries: SealedEntry[];
  children: Child[];
  draft: Draft | null;
  settings: Settings;
  /** Previous sync token after a salt/KDF change; rotate the server hash with this. */
  replacedSyncToken?: string;
}

async function persistOpen(open: OpenVault): Promise<void> {
  const { key, meta } = open;
  await saveMeta(meta);
  await saveEntries(key, meta.vaultId, open.entries);
  await saveChildren(key, meta.vaultId, open.children);
  await saveDraft(key, meta.vaultId, open.draft);
  await saveSettings(key, meta.vaultId, open.settings);
}

async function persistNewOpen(open: OpenVault): Promise<void> {
  const { key, meta } = open;
  await insertMetaExclusive(meta);
  await saveEntries(key, meta.vaultId, open.entries);
  await saveChildren(key, meta.vaultId, open.children);
  await saveDraft(key, meta.vaultId, open.draft);
  await saveSettings(key, meta.vaultId, open.settings);
}

export async function createVault(passphrase: string, displayName: string): Promise<OpenVault> {
  const salt = randomBytes(16);
  const { key, syncToken } = await deriveVaultSecrets(passphrase, salt, KDF_ITERATIONS);
  const vaultId = globalThis.crypto.randomUUID();
  const verifier = await makeVerifier(key, vaultId);
  const meta: VaultMeta = {
    vaultId,
    saltBase64: bytesToBase64(salt),
    iterations: KDF_ITERATIONS,
    verifierIvBase64: verifier.ivBase64,
    verifierCtBase64: verifier.ciphertextBase64,
    createdAt: new Date().toISOString(),
    aadBound: true,
  };
  const settings: Settings = {
    displayName: displayName.trim(),
    syncEnabled: false,
    timestampPref: "opentimestamps",
    appearance: "system",
  };
  const open: OpenVault = { key, syncToken, meta, entries: [], children: [], draft: null, settings };
  await persistNewOpen(open);
  return open;
}

async function migrateKdf(open: OpenVault, passphrase: string): Promise<OpenVault> {
  if (open.meta.iterations === KDF_ITERATIONS) {
    return open;
  }
  const previousToken = open.syncToken;
  const salt = randomBytes(16);
  const { key, syncToken } = await deriveVaultSecrets(passphrase, salt, KDF_ITERATIONS);
  const verifier = await makeVerifier(key, open.meta.vaultId);
  const ids = await listFileIds();
  const files: { id: string; bytes: Uint8Array }[] = [];
  for (const id of ids) {
    const bytes = await loadFile(open.key, open.meta.vaultId, id);
    if (bytes) {
      files.push({ id, bytes });
    }
  }
  const next: OpenVault = {
    ...open,
    key,
    syncToken,
    replacedSyncToken: previousToken,
    meta: {
      ...open.meta,
      saltBase64: bytesToBase64(salt),
      iterations: KDF_ITERATIONS,
      verifierIvBase64: verifier.ivBase64,
      verifierCtBase64: verifier.ciphertextBase64,
      aadBound: true,
    },
  };
  for (const file of files) {
    await saveFile(next.key, next.meta.vaultId, file.id, file.bytes);
  }
  await persistOpen(next);
  return next;
}

export async function unlockVault(passphrase: string): Promise<OpenVault> {
  const meta = await loadMeta();
  if (!meta) {
    throw new Error("No vault on this device");
  }
  if (!kdfIterationsInRange(meta.iterations) && meta.iterations !== 210_000) {
    throw new Error("Vault key derivation is invalid.");
  }
  const { key, syncToken } = await deriveVaultSecrets(
    passphrase,
    base64ToBytes(meta.saltBase64),
    meta.iterations,
  );
  const verifier = {
    ivBase64: meta.verifierIvBase64,
    ciphertextBase64: meta.verifierCtBase64,
  };
  const okAad = await verifyPassphrase(key, verifier, meta.vaultId);
  const legacy = !okAad;
  if (legacy) {
    const okLegacy = await verifyPassphrase(key, { ...verifier, legacy: true });
    if (!okLegacy) {
      throw new Error("That passphrase does not unlock this vault");
    }
  }
  const [entries, children, draft, settings] = await Promise.all([
    loadEntries(key, meta.vaultId, legacy),
    loadChildren(key, meta.vaultId, legacy),
    loadDraft(key, meta.vaultId, legacy),
    loadSettings(key, meta.vaultId, legacy),
  ]);
  let nextMeta = meta.aadBound ? meta : { ...meta, aadBound: true };
  if (legacy || !meta.aadBound) {
    const bound = await makeVerifier(key, meta.vaultId);
    nextMeta = {
      ...nextMeta,
      verifierIvBase64: bound.ivBase64,
      verifierCtBase64: bound.ciphertextBase64,
      aadBound: true,
    };
    await saveMeta(nextMeta);
  }
  if (legacy) {
    const ids = await listFileIds();
    for (const id of ids) {
      await loadFile(key, meta.vaultId, id, true);
    }
  }
  const open: OpenVault = { key, syncToken, meta: nextMeta, entries, children, draft, settings };
  return migrateKdf(open, passphrase);
}

export async function snapshotOf(open: OpenVault): Promise<VaultSnapshot> {
  const ids = await listFileIds();
  const files: { id: string; bytesBase64: string }[] = [];
  for (const id of ids) {
    const bytes = await loadFile(open.key, open.meta.vaultId, id);
    if (bytes) {
      files.push({ id, bytesBase64: bytesToBase64(bytes) });
    }
  }
  return {
    version: 1,
    vaultId: open.meta.vaultId,
    entries: open.entries,
    children: open.children,
    settings: open.settings,
    files,
  };
}

export async function assertVaultPassphrase(open: OpenVault, passphrase: string): Promise<void> {
  if (passphrase.length < 8) {
    throw new Error("Enter your vault passphrase (at least 8 characters).");
  }
  const { key } = await deriveVaultSecrets(
    passphrase,
    base64ToBytes(open.meta.saltBase64),
    open.meta.iterations,
  );
  const ok = await verifyPassphrase(key, {
    ivBase64: open.meta.verifierIvBase64,
    ciphertextBase64: open.meta.verifierCtBase64,
  }, open.meta.vaultId);
  if (!ok) {
    throw new Error("That passphrase does not unlock this vault");
  }
}

export async function exportEncryptedBackup(
  open: OpenVault,
  passphrase: string,
) {
  await assertVaultPassphrase(open, passphrase);
  return encryptBackup(passphrase, await snapshotOf(open), open.meta.iterations);
}

export async function importEncryptedBackup(
  passphrase: string,
  file: Parameters<typeof decryptBackup>[1],
) {
  return decryptBackup(passphrase, file);
}

export async function restoreSnapshot(
  key: CryptoKey,
  meta: VaultMeta,
  snapshot: VaultSnapshot,
  exclusive = false,
): Promise<void> {
  const vaultId = meta.vaultId;
  const nextMeta = { ...meta, vaultId };
  if (exclusive) {
    await insertMetaExclusive(nextMeta);
  } else {
    await saveMeta(nextMeta);
  }
  await saveEntries(key, vaultId, snapshot.entries);
  await saveChildren(key, vaultId, snapshot.children);
  await saveSettings(key, vaultId, snapshot.settings);
  await saveDraft(key, vaultId, null);
  await clearFiles();
  for (const file of snapshot.files) {
    await saveFile(key, vaultId, file.id, base64ToBytes(file.bytesBase64));
  }
}

/** New device: decrypt a cloud or file backup with the vault passphrase and create local meta. */
export async function openVaultFromBackup(
  passphrase: string,
  file: BackupFile,
  options: { freshIdentity?: boolean } = {},
): Promise<OpenVault> {
  const { snapshot } = await inspectBackup(passphrase, file, []);
  const salt = randomBytes(16);
  const { key, syncToken } = await deriveVaultSecrets(passphrase, salt, KDF_ITERATIONS);
  const vaultId = options.freshIdentity ? globalThis.crypto.randomUUID() : snapshot.vaultId;
  const verifier = await makeVerifier(key, vaultId);
  const meta: VaultMeta = {
    vaultId,
    saltBase64: bytesToBase64(salt),
    iterations: KDF_ITERATIONS,
    verifierIvBase64: verifier.ivBase64,
    verifierCtBase64: verifier.ciphertextBase64,
    createdAt: new Date().toISOString(),
    aadBound: true,
  };
  await restoreSnapshot(key, meta, snapshot, true);
  const open: OpenVault = {
    key,
    syncToken,
    meta,
    entries: snapshot.entries,
    children: snapshot.children,
    draft: null,
    settings: snapshot.settings,
  };
  return open;
}

export async function restoreFromBackup(
  open: OpenVault,
  passphrase: string,
  file: BackupFile,
  mode: RestoreMode = "apply",
): Promise<OpenVault> {
  await assertVaultPassphrase(open, passphrase);
  const { snapshot, needsReplace } = await inspectBackup(passphrase, file, open.entries);
  assertRestoreAllowed(needsReplace, mode);
  let meta = open.meta;
  if (snapshot.vaultId !== open.meta.vaultId) {
    const verifier = await makeVerifier(open.key, snapshot.vaultId);
    meta = {
      ...open.meta,
      vaultId: snapshot.vaultId,
      verifierIvBase64: verifier.ivBase64,
      verifierCtBase64: verifier.ciphertextBase64,
    };
  }
  await restoreSnapshot(open.key, meta, snapshot);
  return unlockVault(passphrase);
}

export { RestoreError, VaultExistsError };
export type { RestoreMode };
