#!/usr/bin/env node
/**
 * In-memory GoTrue + PostgREST + Storage stand-in for Playwright.
 * Not for production. Tokens and ciphertext stay in process memory.
 */
import http from "node:http";

const PORT = Number(process.env.E2E_SUPABASE_PORT ?? 4177);
const users = new Map();
const sessions = new Map();
const owners = new Map();
const objects = new Map();
const invites = new Map();

function send(res, status, body, extra = {}) {
  const json = typeof body === "string" ? body : JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, x-supabase-api-version, prefer, x-upsert",
    "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    ...extra,
  });
  res.end(json);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function bearer(req) {
  const auth = req.headers.authorization || "";
  if (!auth.toLowerCase().startsWith("bearer ")) return "";
  return auth.slice(7).trim();
}

function jwtFor(user) {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      sub: user.id,
      email: user.email,
      aud: "authenticated",
      role: "authenticated",
      iat: now,
      exp: now + 3600,
    }),
  ).toString("base64url");
  const token = `${header}.${payload}.e2e`;
  sessions.set(token, user.id);
  return token;
}

function userFrom(req) {
  const token = bearer(req);
  const id = sessions.get(token);
  if (!id) return null;
  return [...users.values()].find((u) => u.id === id) ?? null;
}

function isServiceRole(req) {
  const token = bearer(req);
  const key = String(req.headers.apikey || "");
  return token.startsWith("sb_secret") || key.startsWith("sb_secret");
}

function sessionBody(user) {
  const access = jwtFor(user);
  const now = Math.floor(Date.now() / 1000);
  return {
    access_token: access,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: now + 3600,
    refresh_token: `refresh-${user.id}`,
    user: { id: user.id, email: user.email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {} },
  };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);
  if (req.method === "OPTIONS") {
    send(res, 204, "");
    return;
  }
  if (url.pathname === "/health") {
    send(res, 200, { ok: true });
    return;
  }
  try {
    const raw = await readBody(req);
    const text = raw.length ? raw.toString("utf8") : "";
    let json = {};
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = {};
    }

    if (url.pathname === "/auth/v1/settings" && req.method === "GET") {
      send(res, 200, { disable_signup: true, mailer_autoconfirm: true, external: {} });
      return;
    }
    if (url.pathname === "/e2e/seed" && req.method === "POST") {
      const email = String(json.email || "").toLowerCase();
      if (!email) {
        send(res, 400, { error: "invalid", msg: "invalid" });
        return;
      }
      const user = users.get(email) ?? { id: crypto.randomUUID(), email, password: "" };
      if (json.password) {
        user.password = String(json.password);
      }
      users.set(email, user);
      if (json.invited && json.token_hash) {
        invites.set(String(json.token_hash), email);
        send(res, 200, { user: { id: user.id, email: user.email } });
        return;
      }
      send(res, 200, sessionBody(user));
      return;
    }
    if (url.pathname === "/auth/v1/signup" && req.method === "POST") {
      send(res, 403, { error: "signup_disabled", msg: "Signups not allowed for this instance" });
      return;
    }
    if (url.pathname === "/auth/v1/verify" && req.method === "POST") {
      const type = String(json.type || "");
      const tokenHash = String(json.token_hash || "");
      const email = invites.get(tokenHash);
      if ((type === "invite" || type === "recovery") && email) {
        const user = users.get(email);
        if (!user) {
          send(res, 403, { error: "otp_expired", msg: "Email link is invalid or has expired" });
          return;
        }
        invites.delete(tokenHash);
        send(res, 200, sessionBody(user));
        return;
      }
      send(res, 403, { error: "otp_expired", msg: "Email link is invalid or has expired" });
      return;
    }
    if (url.pathname === "/auth/v1/token" && req.method === "POST") {
      const email = String(json.email || "").toLowerCase();
      const password = String(json.password || "");
      const grant = url.searchParams.get("grant_type") || json.grant_type;
      if (grant === "refresh_token") {
        const id = String(json.refresh_token || "").replace("refresh-", "");
        const user = [...users.values()].find((u) => u.id === id);
        if (!user) {
          send(res, 401, { error: "invalid_grant" });
          return;
        }
        send(res, 200, sessionBody(user));
        return;
      }
      const user = users.get(email);
      if (!user || !user.password || user.password !== password) {
        send(res, 400, {
          error: "invalid_grant",
          error_description: "Invalid login credentials",
          msg: "Invalid login credentials",
          code: "invalid_credentials",
          error_code: "invalid_credentials",
        });
        return;
      }
      send(res, 200, sessionBody(user));
      return;
    }
    if (url.pathname === "/auth/v1/recover" && req.method === "POST") {
      send(res, 200, {});
      return;
    }
    if (url.pathname === "/auth/v1/logout" && req.method === "POST") {
      sessions.delete(bearer(req));
      send(res, 204, "");
      return;
    }
    if (url.pathname === "/auth/v1/user" && req.method === "GET") {
      const user = userFrom(req);
      if (!user) {
        send(res, 401, { message: "invalid claim" });
        return;
      }
      send(res, 200, { id: user.id, email: user.email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {} });
      return;
    }
    if (url.pathname === "/auth/v1/user" && req.method === "PUT") {
      const user = userFrom(req);
      if (!user) {
        send(res, 401, { message: "invalid claim" });
        return;
      }
      if (json.password) {
        const next = String(json.password);
        if (next.length < 12) {
          send(res, 422, {
            msg: "Password should be at least 12 characters",
            code: "weak_password",
          });
          return;
        }
        user.password = next;
      }
      send(res, 200, { id: user.id, email: user.email });
      return;
    }
    if (url.pathname.startsWith("/rest/v1/") && !isServiceRole(req)) {
      send(res, 403, { message: "permission denied", code: "42501" });
      return;
    }
    if (url.pathname === "/rest/v1/vault_owners" && req.method === "GET") {
      const match = /user_id=eq\.([^&]+)/.exec(url.search);
      const userId = match?.[1] ? decodeURIComponent(match[1]) : "";
      const vaultId = owners.get(userId);
      send(res, 200, vaultId ? [{ vault_id: vaultId }] : []);
      return;
    }
    if (url.pathname === "/rest/v1/vault_owners" && req.method === "POST") {
      if ([...owners.values()].includes(json.vault_id) && owners.get(json.user_id) !== json.vault_id) {
        send(res, 409, { message: "conflict" });
        return;
      }
      owners.set(json.user_id, json.vault_id);
      send(res, 201, "");
      return;
    }
    if (url.pathname === "/rest/v1/vault_snapshots" && req.method === "POST") {
      send(res, 201, "");
      return;
    }
    if (url.pathname === "/rest/v1/vault_auth") {
      send(res, 200, []);
      return;
    }
    if (url.pathname.startsWith("/storage/v1/object/sign/") && req.method === "POST") {
      send(res, 200, { signedURL: "/object/download/ok" });
      return;
    }
    if (url.pathname.startsWith("/storage/v1/object/upload/sign/") && req.method === "POST") {
      send(res, 200, { url: "/object/upload/ok", token: "upload-token" });
      return;
    }
    if (url.pathname === "/storage/v1/object/upload/ok" && req.method === "PUT") {
      objects.set("latest", text);
      send(res, 200, {});
      return;
    }
    if (url.pathname === "/storage/v1/object/download/ok" && req.method === "GET") {
      send(res, 200, objects.get("latest") || "{}");
      return;
    }
    send(res, 404, { message: "not found", path: url.pathname });
  } catch (error) {
    send(res, 500, { message: String(error) });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  process.stdout.write(`mock-supabase listening on ${PORT}\n`);
});
