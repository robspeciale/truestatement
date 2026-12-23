import { clientIp, rateLimitAllow } from "@/lib/rate-limit";
import { serverSupabaseConfig } from "@/lib/supabase/env";
import {
  supabaseSessionVerifier,
  type SessionVerifier,
} from "@/lib/session";
import {
  fetchTimeout,
  genericErrorResponse,
  MAX_SYNC_BYTES,
  objectUrlPath,
  parseVaultIdParam,
  readVaultToken,
  rotateVaultToken,
  SYNC_TOKEN_HEADER,
  TokenConflictError,
  TokenStoreError,
  type TokenStore,
  withinSizeCap,
} from "@/lib/sync-auth";
import { timingSafeEqual } from "@/lib/timing";
import {
  resolveOwnedVault,
  supabaseOwnerStore,
  type OwnerStore,
} from "@/lib/vault-owner";

const BUCKET = "vault-backups";

export interface SyncConfig {
  url: string;
  key: string;
}

export function supabaseConfig(): SyncConfig | null {
  const cfg = serverSupabaseConfig();
  if (!cfg) {
    return null;
  }
  return { url: cfg.url, key: cfg.secretKey };
}

function restHeaders(key: string, extra?: Record<string, string>) {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

export function supabaseTokenStore(cfg: SyncConfig, fetchFn: typeof fetch = fetch): TokenStore {
  async function getHash(vaultId: string): Promise<string | null> {
    const response = await fetchFn(
      `${cfg.url}/rest/v1/vault_auth?vault_id=eq.${vaultId}&select=token_hash`,
      { headers: restHeaders(cfg.key), signal: fetchTimeout() },
    );
    if (response.status !== 200) {
      throw new TokenStoreError(`vault_auth read ${response.status}`);
    }
    const rows = (await response.json()) as unknown;
    if (!Array.isArray(rows)) {
      throw new TokenStoreError("vault_auth read shape");
    }
    if (rows.length === 0) {
      return null;
    }
    const hash = (rows[0] as { token_hash?: string })?.token_hash;
    return typeof hash === "string" ? hash : null;
  }

  return {
    getHash,
    async putHash(vaultId, tokenHash) {
      const response = await fetchFn(`${cfg.url}/rest/v1/vault_auth`, {
        method: "POST",
        headers: restHeaders(cfg.key, { Prefer: "return=minimal" }),
        body: JSON.stringify({ vault_id: vaultId, token_hash: tokenHash }),
        signal: fetchTimeout(),
      });
      if (response.status === 201) {
        return;
      }
      if (response.status === 409) {
        const existing = await getHash(vaultId);
        if (existing && timingSafeEqual(existing, tokenHash)) {
          return;
        }
        throw new TokenConflictError();
      }
      throw new TokenStoreError(`vault_auth write ${response.status}`);
    },
    async replaceHash(vaultId, tokenHash) {
      const response = await fetchFn(`${cfg.url}/rest/v1/vault_auth?vault_id=eq.${vaultId}`, {
        method: "PATCH",
        headers: restHeaders(cfg.key, { Prefer: "return=minimal" }),
        body: JSON.stringify({ token_hash: tokenHash }),
        signal: fetchTimeout(),
      });
      if (response.status !== 200 && response.status !== 204) {
        throw new TokenStoreError(`vault_auth rotate ${response.status}`);
      }
    },
  };
}

export async function handleSync(
  request: Request,
  deps: {
    cfg: SyncConfig | null;
    store?: TokenStore;
    owners?: OwnerStore;
    session?: SessionVerifier;
    fetchFn?: typeof fetch;
  } = { cfg: supabaseConfig() },
): Promise<Response> {
  const ip = clientIp(request);
  if (!rateLimitAllow(`sync:${ip}`)) {
    return genericErrorResponse(429);
  }
  const cfg = deps.cfg;
  if (!cfg) {
    return genericErrorResponse(501);
  }
  const fetchFn = deps.fetchFn ?? fetch;
  const session =
    deps.session ?? supabaseSessionVerifier({ url: cfg.url, apikey: cfg.key }, fetchFn);
  const userId = await session.getUserId(request);
  if (!userId) {
    return genericErrorResponse(401);
  }
  const store = deps.store ?? supabaseTokenStore(cfg, fetchFn);
  const owners = deps.owners ?? supabaseOwnerStore({ url: cfg.url, secretKey: cfg.key }, fetchFn);

  try {
    if (request.method === "GET") {
      return await handleGet(request, cfg, store, owners, userId, fetchFn);
    }
    if (request.method === "POST") {
      return await handlePost(request, cfg, store, owners, userId, fetchFn);
    }
    return genericErrorResponse(405);
  } catch {
    return genericErrorResponse(500);
  }
}

function signedUrlPayload(data: { signedURL?: string; signedUrl?: string }, cfg: SyncConfig): string | null {
  const signed = data.signedURL ?? data.signedUrl;
  if (!signed) {
    return null;
  }
  return signed.startsWith("http") ? signed : `${cfg.url}/storage/v1${signed}`;
}

function claimFrom(request: Request, store: TokenStore) {
  return {
    tokenHashFor: (vaultId: string) => store.getHash(vaultId),
    vaultToken: request.headers.get(SYNC_TOKEN_HEADER)?.trim() || null,
  };
}

async function ownedVault(
  userId: string,
  presented: string | null,
  owners: OwnerStore,
  store: TokenStore,
  request: Request,
) {
  return resolveOwnedVault(userId, presented, owners, claimFrom(request, store));
}

function presentedVaultId(raw: string | null): string | null | "invalid" {
  if (raw == null || raw === "") {
    return null;
  }
  return parseVaultIdParam(raw) ?? "invalid";
}

async function handleGet(
  request: Request,
  cfg: SyncConfig,
  store: TokenStore,
  owners: OwnerStore,
  userId: string,
  fetchFn: typeof fetch,
): Promise<Response> {
  const presented = presentedVaultId(new URL(request.url).searchParams.get("vaultId"));
  if (presented === "invalid") {
    return genericErrorResponse(400);
  }
  const resolved = await ownedVault(userId, presented, owners, store, request);
  if (resolved === "unauthorized") {
    return genericErrorResponse(401);
  }
  if (resolved === "unbound") {
    return genericErrorResponse(404);
  }
  const path = objectUrlPath(resolved.vaultId);
  const sign = await fetchFn(`${cfg.url}/storage/v1/object/sign/${BUCKET}/${path}`, {
    method: "POST",
    headers: restHeaders(cfg.key),
    body: JSON.stringify({ expiresIn: 60 }),
    signal: fetchTimeout(),
  });
  if (sign.status === 404) {
    return genericErrorResponse(404);
  }
  if (!sign.ok) {
    return genericErrorResponse(502);
  }
  const data = (await sign.json()) as { signedURL?: string; signedUrl?: string };
  const downloadUrl = signedUrlPayload(data, cfg);
  if (!downloadUrl) {
    return genericErrorResponse(502);
  }
  return Response.json({ downloadUrl, vaultId: resolved.vaultId });
}

async function handlePost(
  request: Request,
  cfg: SyncConfig,
  store: TokenStore,
  owners: OwnerStore,
  userId: string,
  fetchFn: typeof fetch,
): Promise<Response> {
  let body: { action?: string; vaultId?: string; size?: number; token?: string };
  try {
    body = (await request.json()) as { action?: string; vaultId?: string; size?: number; token?: string };
  } catch {
    return genericErrorResponse(400);
  }
  const presented = presentedVaultId(body.vaultId ?? null);
  if (presented === "invalid") {
    return genericErrorResponse(400);
  }
  const resolved = await ownedVault(userId, presented, owners, store, request);
  if (resolved === "unauthorized") {
    return genericErrorResponse(401);
  }
  if (resolved === "unbound") {
    return genericErrorResponse(400);
  }
  const vaultId = resolved.vaultId;
  const path = objectUrlPath(vaultId);

  if (body.action === "rotate-token") {
    const result = await rotateVaultToken(vaultId, readVaultToken(request), body.token ?? null, store);
    if (result !== "ok") {
      return genericErrorResponse(401);
    }
    return Response.json({ ok: true, vaultId });
  }

  if (body.action === "upload-url") {
    if (!withinSizeCap(body.size ?? MAX_SYNC_BYTES + 1)) {
      return genericErrorResponse(413);
    }
    const sign = await fetchFn(`${cfg.url}/storage/v1/object/upload/sign/${BUCKET}/${path}`, {
      method: "POST",
      headers: restHeaders(cfg.key, { "x-upsert": "true" }),
      body: JSON.stringify({ expiresIn: 120 }),
      signal: fetchTimeout(),
    });
    if (!sign.ok) {
      return genericErrorResponse(502);
    }
    const data = (await sign.json()) as { url?: string; token?: string };
    if (!data.url) {
      return genericErrorResponse(502);
    }
    const uploadUrl = data.url.startsWith("http") ? data.url : `${cfg.url}/storage/v1${data.url}`;
    return Response.json({ uploadUrl, token: data.token, vaultId });
  }
  if (body.action === "commit") {
    await fetchFn(`${cfg.url}/rest/v1/vault_snapshots`, {
      method: "POST",
      headers: restHeaders(cfg.key, { Prefer: "resolution=merge-duplicates" }),
      body: JSON.stringify({
        vault_id: vaultId,
        storage_path: path,
        updated_at: new Date().toISOString(),
        user_id: userId,
      }),
      signal: fetchTimeout(),
    });
    return Response.json({ ok: true, vaultId });
  }
  return genericErrorResponse(400);
}
