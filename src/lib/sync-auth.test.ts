import { describe, expect, it } from "vitest";
import {
  authorizeVaultToken,
  hashSyncToken,
  memoryTokenStore,
  objectUrlPath,
  parseVaultIdParam,
  withinSizeCap,
  MAX_SYNC_BYTES,
} from "./sync-auth";
import { backupObjectPath, isVaultId } from "./vault-id";

const VAULT = "a1b2c3d4-e5f6-7890-abcd-ef1234567890";
const TOKEN = "a".repeat(64);
const OTHER = "b".repeat(64);

describe("vault id and object path", () => {
  it("accepts only a UUID and builds the path from that id", () => {
    expect(isVaultId(VAULT)).toBe(true);
    expect(parseVaultIdParam(VAULT)).toBe(VAULT);
    expect(objectUrlPath(VAULT)).toBe(`${VAULT}.json`);
    expect(backupObjectPath(VAULT)).toBe(`${VAULT}.json`);
  });

  it("rejects path traversal and fragments in vaultId", () => {
    const attacks = [
      "../other-bucket/x#",
      "../other-bucket/x",
      "foo/bar",
      `${VAULT}/../secrets`,
      "not-a-uuid",
      "A1B2C3D4-E5F6-7890-ABCD-EF1234567890",
      null,
      "",
    ];
    for (const value of attacks) {
      expect(isVaultId(value)).toBe(false);
      expect(parseVaultIdParam(value)).toBeNull();
      expect(() => objectUrlPath(String(value))).toThrow(/invalid-vault/);
    }
  });
});

describe("per-vault sync token", () => {
  it("stores only a hash on first use and then requires a match", async () => {
    const store = memoryTokenStore();
    expect(await authorizeVaultToken(VAULT, TOKEN, store)).toBe("ok");
    expect(await store.getHash(VAULT)).toBe(await hashSyncToken(TOKEN));
    expect(await authorizeVaultToken(VAULT, TOKEN, store)).toBe("ok");
    expect(await authorizeVaultToken(VAULT, OTHER, store)).toBe("unauthorized");
    expect(await authorizeVaultToken(VAULT, null, store)).toBe("unauthorized");
  });
});

describe("size cap", () => {
  it("rejects oversized objects", () => {
    expect(withinSizeCap(0)).toBe(true);
    expect(withinSizeCap(MAX_SYNC_BYTES)).toBe(true);
    expect(withinSizeCap(MAX_SYNC_BYTES + 1)).toBe(false);
    expect(withinSizeCap(-1)).toBe(false);
  });
});
