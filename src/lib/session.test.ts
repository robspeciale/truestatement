import { describe, expect, it } from "vitest";
import { memorySession, readAccessToken, supabaseSessionVerifier } from "./session";

function requestWith(headers: Record<string, string>): Request {
  return new Request("http://local/api/sync", { headers });
}

describe("readAccessToken", () => {
  it("reads a JWT from Authorization or x-supabase-access-token", () => {
    const jwt = "aaa.bbb.ccc";
    expect(readAccessToken(requestWith({ authorization: `Bearer ${jwt}` }))).toBe(jwt);
    expect(readAccessToken(requestWith({ "x-supabase-access-token": jwt }))).toBe(jwt);
  });

  it("ignores vault tokens that are not JWTs", () => {
    expect(readAccessToken(requestWith({ authorization: `Bearer ${"a".repeat(64)}` }))).toBeNull();
    expect(readAccessToken(requestWith({}))).toBeNull();
  });
});

describe("supabaseSessionVerifier", () => {
  const cfg = { url: "https://example.supabase.co", apikey: "sb_publishable_test" };
  const jwt = "aaa.bbb.ccc";

  it("returns the user id on 200", async () => {
    const fetchFn: typeof fetch = async () =>
      new Response(JSON.stringify({ id: "user-1" }), { status: 200 });
    const id = await supabaseSessionVerifier(cfg, fetchFn).getUserId(
      requestWith({ authorization: `Bearer ${jwt}` }),
    );
    expect(id).toBe("user-1");
  });

  it("fails closed on missing token, 401, 500, and network errors", async () => {
    const verifier = supabaseSessionVerifier(cfg, async () => new Response("no", { status: 401 }));
    expect(await verifier.getUserId(requestWith({}))).toBeNull();
    expect(await verifier.getUserId(requestWith({ authorization: `Bearer ${jwt}` }))).toBeNull();

    const down = supabaseSessionVerifier(cfg, async () => new Response("oops", { status: 500 }));
    expect(await down.getUserId(requestWith({ authorization: `Bearer ${jwt}` }))).toBeNull();

    const boom = supabaseSessionVerifier(cfg, async () => {
      throw new Error("offline");
    });
    expect(await boom.getUserId(requestWith({ authorization: `Bearer ${jwt}` }))).toBeNull();
  });

  it("fails closed when the user payload has no id", async () => {
    const fetchFn: typeof fetch = async () =>
      new Response(JSON.stringify({ email: "a@b.c" }), { status: 200 });
    const id = await supabaseSessionVerifier(cfg, fetchFn).getUserId(
      requestWith({ authorization: `Bearer ${jwt}` }),
    );
    expect(id).toBeNull();
  });
});

describe("memorySession", () => {
  it("returns the seeded user id", async () => {
    expect(await memorySession("u1").getUserId(requestWith({}))).toBe("u1");
    expect(await memorySession(null).getUserId(requestWith({}))).toBeNull();
  });
});
