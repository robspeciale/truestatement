import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db, insertMetaExclusive, loadMeta, VaultExistsError } from "./db";
import type { VaultMeta } from "./types";
import { createVault, exportEncryptedBackup, openVaultFromBackup } from "./vault";

const PASS = "passphrase-ok";

function sampleMeta(vaultId: string): VaultMeta {
  return {
    vaultId,
    saltBase64: "AA==",
    iterations: 100_000,
    verifierIvBase64: "AA==",
    verifierCtBase64: "AA==",
    createdAt: "2026-01-01T00:00:00.000Z",
    aadBound: true,
  };
}

describe("exclusive vault create", () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  afterEach(async () => {
    await db.delete();
  });

  it("refuses a second insertMetaExclusive and leaves the first row", async () => {
    const first = sampleMeta("11111111-2222-4333-8444-555555555555");
    await insertMetaExclusive(first);
    await expect(insertMetaExclusive(sampleMeta("99999999-2222-4333-8444-555555555555"))).rejects.toBeInstanceOf(
      VaultExistsError,
    );
    expect((await loadMeta())?.vaultId).toBe(first.vaultId);
  });

  it("refuses a second createVault and leaves the first vault intact", async () => {
    const first = await createVault(PASS, "Ada");
    await expect(createVault("other-pass-ok", "Eve")).rejects.toBeInstanceOf(VaultExistsError);
    expect((await loadMeta())?.vaultId).toBe(first.meta.vaultId);
  }, 60_000);

  it("refuses openVaultFromBackup when a vault already exists", async () => {
    const first = await createVault(PASS, "Ada");
    const backup = await exportEncryptedBackup(first, PASS);
    await expect(openVaultFromBackup(PASS, backup)).rejects.toBeInstanceOf(VaultExistsError);
    expect((await loadMeta())?.vaultId).toBe(first.meta.vaultId);
  }, 60_000);

  it("openVaultFromBackup with freshIdentity binds a new vault id", async () => {
    const first = await createVault(PASS, "Ada");
    const backup = await exportEncryptedBackup(first, PASS);
    const originalId = first.meta.vaultId;
    await db.delete();
    await db.open();
    const opened = await openVaultFromBackup(PASS, backup, { freshIdentity: true });
    expect(opened.meta.vaultId).not.toBe(originalId);
    expect((await loadMeta())?.vaultId).toBe(opened.meta.vaultId);
  }, 60_000);
});
