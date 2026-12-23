import { beforeEach, describe, expect, it } from "vitest";
import { handleSync, type SyncConfig } from "./handler";
import { RATE_LIMIT_MAX, resetRateLimits } from "@/lib/rate-limit";
import { memorySession } from "@/lib/session";
import { hashSyncToken, MAX_SYNC_BYTES, memoryTokenStore, SYNC_TOKEN_HEADER } from "@/lib/sync-auth";
import { memoryOwnerStore } from "@/lib/vault-owner";

const VAULT = "a1b2c3d4-e5f6-7890-abcd-ef1234567890";
const OTHER_VAULT = "b1b2c3d4-e5f6-7890-abcd-ef1234567890";
const USER = "11111111-1111-4111-8111-111111111111";
const OTHER_USER = "22222222-2222-4222-8222-222222222222";
const JWT = "aaa.bbb.ccc";
const TOKEN = "a".repeat(64);
const OTHER = "b".repeat(64);
const CFG: SyncConfig = { url: "https://example.supabase.co", key: "service-role" };

function request(
  url: string,
  init: RequestInit & { jwt?: string | null; vaultToken?: string } = {},
): Request {
  const headers = new Headers(init.headers);
  if (init.jwt !== null) {
    headers.set("authorization", `Bearer ${init.jwt ?? JWT}`);
  }
  if (init.vaultToken) {
    headers.set(SYNC_TOKEN_HEADER, init.vaultToken);
  }
  return new Request(url, { ...init, headers });
}

function ownersFor(userId = USER, vaultId = VAULT) {
  return memoryOwnerStore(new Map([[userId, vaultId]]));
}

function deps(
  extra: {
    fetchFn?: typeof fetch;
    store?: ReturnType<typeof memoryTokenStore>;
    owners?: ReturnType<typeof memoryOwnerStore>;
    session?: ReturnType<typeof memorySession>;
  } = {},
) {
  return {
    cfg: CFG,
    session: memorySession(USER),
    owners: ownersFor(),
    store: memoryTokenStore(),
    ...extra,
  };
}

describe("/api/sync handler", () => {
  beforeEach(() => {
    resetRateLimits();
  });

  it("returns 501 when sync is not configured", async () => {
    const res = await handleSync(request(`http://local/api/sync?vaultId=${VAULT}`), {
      cfg: null,
      session: memorySession(USER),
    });
    expect(res.status).toBe(501);
  });

  it("rejects missing or invalid sessions before touching storage", async () => {
    const calls: string[] = [];
    const fetchFn: typeof fetch = async (input) => {
      calls.push(String(input));
      return new Response("{}", { status: 200 });
    };
    const missing = await handleSync(request(`http://local/api/sync?vaultId=${VAULT}`, { jwt: null }), {
      cfg: CFG,
      session: memorySession(null),
      fetchFn,
    });
    expect(missing.status).toBe(401);
    expect(await missing.text()).toBe("Request failed");
    expect(calls).toEqual([]);

    const fake = await handleSync(request(`http://local/api/sync?vaultId=${VAULT}`), {
      cfg: CFG,
      session: memorySession(null),
      fetchFn,
    });
    expect(fake.status).toBe(401);
    expect(calls).toEqual([]);
  });

  it("does not put an unvalidated vaultId into the storage URL", async () => {
    const calls: string[] = [];
    const fetchFn: typeof fetch = async (input) => {
      calls.push(String(input));
      return new Response("{}", { status: 200 });
    };
    const res = await handleSync(
      request("http://local/api/sync?vaultId=../other-bucket/x%23"),
      deps({ fetchFn }),
    );
    expect(res.status).toBe(400);
    expect(await res.text()).toBe("Request failed");
    expect(calls.some((url) => url.includes("other-bucket") || url.includes(".."))).toBe(false);
  });

  it("rejects another user's vault id", async () => {
    const calls: string[] = [];
    const fetchFn: typeof fetch = async (input) => {
      calls.push(String(input));
      return new Response(JSON.stringify({ signedURL: "/object/sign/ok" }), { status: 200 });
    };
    const res = await handleSync(
      request(`http://local/api/sync?vaultId=${OTHER_VAULT}`),
      deps({ fetchFn }),
    );
    expect(res.status).toBe(401);
    expect(calls.some((url) => url.includes("/object/sign"))).toBe(false);
  });

  it("does not bind a legacy vault without the vault token", async () => {
    const owners = memoryOwnerStore();
    const store = memoryTokenStore(new Map([[VAULT, await hashSyncToken(TOKEN)]]));
    const fetchFn: typeof fetch = async () =>
      new Response(JSON.stringify({ url: "/storage/v1/object/upload/ok" }), { status: 200 });
    const denied = await handleSync(
      request("http://local/api/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "upload-url", vaultId: VAULT, size: 12 }),
      }),
      { cfg: CFG, session: memorySession(USER), owners, store, fetchFn },
    );
    expect(denied.status).toBe(401);
    expect(await owners.getVaultId(USER)).toBeNull();

    const allowed = await handleSync(
      request("http://local/api/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        vaultToken: TOKEN,
        body: JSON.stringify({ action: "upload-url", vaultId: VAULT, size: 12 }),
      }),
      { cfg: CFG, session: memorySession(USER), owners, store, fetchFn },
    );
    expect(allowed.status).toBe(200);
    expect(await owners.getVaultId(USER)).toBe(VAULT);
  });

  it("binds the vault on first authenticated upload", async () => {
    const owners = memoryOwnerStore();
    const fetchFn: typeof fetch = async (input) => {
      if (String(input).includes("/object/upload/sign")) {
        return new Response(JSON.stringify({ url: "/storage/v1/object/upload/ok" }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    };
    const res = await handleSync(
      request("http://local/api/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "upload-url", vaultId: VAULT, size: 12 }),
      }),
      { cfg: CFG, session: memorySession(USER), owners, store: memoryTokenStore(), fetchFn },
    );
    expect(res.status).toBe(200);
    expect(await owners.getVaultId(USER)).toBe(VAULT);
  });

  it("does not let a second user bind the same vault", async () => {
    const owners = memoryOwnerStore(new Map([[USER, VAULT]]));
    const fetchFn: typeof fetch = async () =>
      new Response(JSON.stringify({ signedURL: "/object/sign/ok" }), { status: 200 });
    const res = await handleSync(
      request(`http://local/api/sync?vaultId=${VAULT}`),
      { cfg: CFG, session: memorySession(OTHER_USER), owners, store: memoryTokenStore(), fetchFn },
    );
    expect(res.status).toBe(401);
    expect(await owners.getVaultId(OTHER_USER)).toBeNull();
  });

  it("echoes a generic error instead of upstream text", async () => {
    const fetchFn: typeof fetch = async () => new Response("bucket secrets leaked", { status: 500 });
    const res = await handleSync(
      request("http://local/api/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "upload-url", vaultId: VAULT, size: 12 }),
      }),
      deps({ fetchFn }),
    );
    expect(res.status).toBe(502);
    expect(await res.text()).toBe("Request failed");
  });

  it("caps upload size", async () => {
    const fetchFn: typeof fetch = async () => new Response("{}", { status: 200 });
    const res = await handleSync(
      request("http://local/api/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "upload-url",
          vaultId: VAULT,
          size: MAX_SYNC_BYTES + 10,
        }),
      }),
      deps({ fetchFn }),
    );
    expect(res.status).toBe(413);
  });

  it("rate-limits by IP", async () => {
    const fetchFn: typeof fetch = async () =>
      new Response(JSON.stringify({ signedURL: "/object/sign/ok" }), { status: 200 });
    let last = new Response();
    for (let i = 0; i < RATE_LIMIT_MAX + 1; i += 1) {
      last = await handleSync(
        request(`http://local/api/sync?vaultId=${VAULT}`, {
          headers: { "x-forwarded-for": "203.0.113.9" },
        }),
        deps({ fetchFn }),
      );
    }
    expect(last.status).toBe(429);
  });

  it("does not issue a signed URL when the owner store fails", async () => {
    const calls: string[] = [];
    const fetchFn: typeof fetch = async (input) => {
      calls.push(String(input));
      return new Response("{}", { status: 200 });
    };
    const res = await handleSync(request(`http://local/api/sync?vaultId=${VAULT}`), {
      cfg: CFG,
      session: memorySession(USER),
      owners: {
        async getVaultId() {
          throw new Error("owner-store");
        },
        async bind() {
          return "ok";
        },
      },
      fetchFn,
    });
    expect(res.status).toBe(500);
    expect(calls.some((url) => url.includes("/object/sign"))).toBe(false);
  });

  it("sends x-upsert on the upload sign request", async () => {
    const calls: { url: string; headers: Headers }[] = [];
    const fetchFn: typeof fetch = async (input, init) => {
      const headers = init?.headers ? new Headers(init.headers) : new Headers();
      calls.push({ url: String(input), headers });
      if (String(input).includes("/object/upload/sign")) {
        return new Response(JSON.stringify({ url: "/storage/v1/object/upload/ok" }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    };
    const res = await handleSync(
      request("http://local/api/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "upload-url", vaultId: VAULT, size: 12 }),
      }),
      deps({ fetchFn }),
    );
    expect(res.status).toBe(200);
    const sign = calls.find((call) => call.url.includes("/object/upload/sign"));
    expect(sign?.headers.get("x-upsert")).toBe("true");
  });

  it("rotates the stored hash only when the session owns the vault and the old token matches", async () => {
    const store = memoryTokenStore();
    await store.putHash(VAULT, await hashSyncToken(TOKEN));
    const fetchFn: typeof fetch = async () => new Response(null, { status: 204 });
    const ok = await handleSync(
      request("http://local/api/sync", {
        method: "POST",
        vaultToken: TOKEN,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "rotate-token", vaultId: VAULT, token: OTHER }),
      }),
      deps({ store, fetchFn }),
    );
    expect(ok.status).toBe(200);

    const stale = memoryTokenStore();
    await stale.putHash(VAULT, await hashSyncToken(TOKEN));
    const wrong = await handleSync(
      request("http://local/api/sync", {
        method: "POST",
        vaultToken: OTHER,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "rotate-token", vaultId: VAULT, token: TOKEN }),
      }),
      deps({ store: stale, fetchFn }),
    );
    expect(wrong.status).toBe(401);
  });
});
