import { fetchTimeout, TokenStoreError } from "./sync-auth";
import { assertVaultId } from "./vault-id";

export type BindResult = "ok" | "conflict";

export interface OwnerStore {
  getVaultId(userId: string): Promise<string | null>;
  bind(userId: string, vaultId: string): Promise<BindResult>;
}

export function memoryOwnerStore(seed?: Map<string, string>): OwnerStore {
  const byUser = seed ?? new Map<string, string>();
  return {
    async getVaultId(userId) {
      return byUser.get(userId) ?? null;
    },
    async bind(userId, vaultId) {
      assertVaultId(vaultId);
      const existing = byUser.get(userId);
      if (existing && existing !== vaultId) {
        return "conflict";
      }
      for (const [otherUser, otherVault] of byUser) {
        if (otherVault === vaultId && otherUser !== userId) {
          return "conflict";
        }
      }
      byUser.set(userId, vaultId);
      return "ok";
    },
  };
}

export function supabaseOwnerStore(
  cfg: { url: string; secretKey: string },
  fetchFn: typeof fetch = fetch,
): OwnerStore {
  const headers = {
    apikey: cfg.secretKey,
    Authorization: `Bearer ${cfg.secretKey}`,
    "Content-Type": "application/json",
  };

  async function getVaultId(userId: string): Promise<string | null> {
    const response = await fetchFn(
      `${cfg.url}/rest/v1/vault_owners?user_id=eq.${encodeURIComponent(userId)}&select=vault_id`,
      { headers, signal: fetchTimeout() },
    );
    if (response.status !== 200) {
      throw new TokenStoreError(`vault_owners read ${response.status}`);
    }
    const rows = (await response.json()) as unknown;
    if (!Array.isArray(rows)) {
      throw new TokenStoreError("vault_owners read shape");
    }
    if (rows.length === 0) {
      return null;
    }
    const vaultId = (rows[0] as { vault_id?: string })?.vault_id;
    return typeof vaultId === "string" ? vaultId : null;
  }

  return {
    getVaultId,
    async bind(userId, vaultId) {
      assertVaultId(vaultId);
      const existing = await getVaultId(userId);
      if (existing === vaultId) {
        return "ok";
      }
      if (existing) {
        return "conflict";
      }
      const response = await fetchFn(`${cfg.url}/rest/v1/vault_owners`, {
        method: "POST",
        headers: { ...headers, Prefer: "return=minimal" },
        body: JSON.stringify({ user_id: userId, vault_id: vaultId }),
        signal: fetchTimeout(),
      });
      if (response.status === 201 || response.status === 200) {
        return "ok";
      }
      if (response.status === 409) {
        return "conflict";
      }
      throw new TokenStoreError(`vault_owners write ${response.status}`);
    },
  };
}

/** Resolve the vault this user may touch. Bind on first use when they present a vault id. */
export async function resolveOwnedVault(
  userId: string,
  presented: string | null,
  store: OwnerStore,
): Promise<{ vaultId: string } | "unauthorized" | "unbound"> {
  const owned = await store.getVaultId(userId);
  if (owned) {
    if (presented && presented !== owned) {
      return "unauthorized";
    }
    return { vaultId: owned };
  }
  if (!presented) {
    return "unbound";
  }
  const bound = await store.bind(userId, presented);
  if (bound !== "ok") {
    return "unauthorized";
  }
  return { vaultId: presented };
}
