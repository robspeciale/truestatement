import { afterEach, describe, expect, it, vi } from "vitest";
import { hasCloudSnapshot } from "./sync";

describe("hasCloudSnapshot", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("treats 404 and 501 as no cloud backup", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("Request failed", { status: 404 })),
    );
    expect(await hasCloudSnapshot({ accessToken: "tok" })).toBe(false);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("Request failed", { status: 501 })),
    );
    expect(await hasCloudSnapshot({ accessToken: "tok" })).toBe(false);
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
