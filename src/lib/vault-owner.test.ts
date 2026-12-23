import { describe, expect, it } from "vitest";
import { hashSyncToken } from "./sync-auth";
import { memoryOwnerStore, resolveOwnedVault } from "./vault-owner";

const USER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const VAULT = "a1b2c3d4-e5f6-7890-abcd-ef1234567890";
const OTHER_VAULT = "b1b2c3d4-e5f6-7890-abcd-ef1234567890";

describe("resolveOwnedVault", () => {
  it("binds on first use and then requires a match", async () => {
    const store = memoryOwnerStore();
    expect(await resolveOwnedVault(USER, null, store)).toBe("unbound");
    expect(await resolveOwnedVault(USER, VAULT, store)).toEqual({ vaultId: VAULT });
    expect(await store.getVaultId(USER)).toBe(VAULT);
    expect(await resolveOwnedVault(USER, null, store)).toEqual({ vaultId: VAULT });
    expect(await resolveOwnedVault(USER, VAULT, store)).toEqual({ vaultId: VAULT });
    expect(await resolveOwnedVault(USER, OTHER_VAULT, store)).toBe("unauthorized");
  });

  it("does not let a second user take an existing vault", async () => {
    const store = memoryOwnerStore();
    expect(await resolveOwnedVault(USER, VAULT, store)).toEqual({ vaultId: VAULT });
    expect(await resolveOwnedVault(OTHER, VAULT, store)).toBe("unauthorized");
    expect(await store.getVaultId(OTHER)).toBeNull();
  });

  it("requires the existing vault token before binding a legacy vault", async () => {
    const store = memoryOwnerStore();
    const token = "a".repeat(64);
    const hash = await hashSyncToken(token);
    const hashes = new Map([[VAULT, hash]]);
    const claim = {
      tokenHashFor: async (vaultId: string) => hashes.get(vaultId) ?? null,
      vaultToken: null as string | null,
    };
    expect(await resolveOwnedVault(USER, VAULT, store, claim)).toBe("unauthorized");
    expect(await store.getVaultId(USER)).toBeNull();
    claim.vaultToken = "b".repeat(64);
    expect(await resolveOwnedVault(USER, VAULT, store, claim)).toBe("unauthorized");
    claim.vaultToken = token;
    expect(await resolveOwnedVault(USER, VAULT, store, claim)).toEqual({ vaultId: VAULT });
  });
});
