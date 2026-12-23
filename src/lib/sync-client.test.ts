import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadSnapshot, hasCloudSnapshot } from "./sync";

describe("hasCloudSnapshot", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("treats 404 as no cloud backup", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("Request failed", { status: 404 })),
    );
    expect(await hasCloudSnapshot({ accessToken: "tok" })).toBe(false);
  });

  it("treats 501 as an error, not as no backup", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("Request failed", { status: 501 })),
    );
    await expect(hasCloudSnapshot({ accessToken: "tok" })).rejects.toThrow(/encrypted copy/);
  });

  it("treats 200 as a present backup without requiring a body", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 200 })));
    expect(await hasCloudSnapshot({ accessToken: "tok" })).toBe(true);
  });

  it("throws on other failures so the UI can retry", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("no", { status: 500 })));
    await expect(hasCloudSnapshot({ accessToken: "tok" })).rejects.toThrow(/encrypted copy/);
  });
});

describe("downloadSnapshot", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rejects a failed storage download", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ downloadUrl: "https://storage.example/backup" }), { status: 200 }),
        )
        .mockResolvedValueOnce(new Response("missing", { status: 500 })),
    );
    await expect(downloadSnapshot({ accessToken: "tok" })).rejects.toThrow(/encrypted copy/);
  });

  it("rejects a storage payload that is not a backup file", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ downloadUrl: "https://storage.example/backup" }), { status: 200 }),
        )
        .mockResolvedValueOnce(new Response(JSON.stringify({ hello: "nope" }), { status: 200 })),
    );
    await expect(downloadSnapshot({ accessToken: "tok" })).rejects.toThrow(/encrypted copy/);
  });
});
