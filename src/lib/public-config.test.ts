import { describe, expect, it } from "vitest";
import { parsePublicConfigResponse } from "./public-config";

describe("parsePublicConfigResponse", () => {
  it("treats HTTP 200 with supabase null as unconfigured", async () => {
    const response = new Response(JSON.stringify({ supabase: null }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
    expect(await parsePublicConfigResponse(response)).toEqual({ kind: "unconfigured" });
  });

  it("accepts a configured publishable pair", async () => {
    const response = new Response(
      JSON.stringify({
        supabase: { url: "https://example.supabase.co/", publishableKey: "sb_publishable_test" },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
    expect(await parsePublicConfigResponse(response)).toEqual({
      kind: "configured",
      supabase: { url: "https://example.supabase.co", publishableKey: "sb_publishable_test" },
    });
  });

  it("treats non-OK HTTP as an error, not unconfigured", async () => {
    const response = new Response("<html>error</html>", { status: 500, headers: { "content-type": "text/html" } });
    expect(await parsePublicConfigResponse(response)).toEqual({ kind: "error" });
  });

  it("treats HTML or malformed JSON as an error", async () => {
    const html = new Response("<!doctype html>", {
      status: 200,
      headers: { "content-type": "text/html" },
    });
    expect(await parsePublicConfigResponse(html)).toEqual({ kind: "error" });
  });

  it("rejects a secret key in the public payload", async () => {
    const response = new Response(
      JSON.stringify({
        supabase: { url: "https://example.supabase.co", publishableKey: "sb_secret_nope" },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
    expect(await parsePublicConfigResponse(response)).toEqual({ kind: "error" });
  });
});
