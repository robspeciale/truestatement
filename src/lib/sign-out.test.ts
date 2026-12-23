import { describe, expect, it, vi } from "vitest";
import { signOutAndClear } from "./sign-out";

describe("signOutAndClear", () => {
  it("clears the local session after a successful remote sign-out", async () => {
    const remote = vi.fn().mockResolvedValue(undefined);
    const clear = vi.fn();
    await signOutAndClear(remote, clear);
    expect(remote).toHaveBeenCalledOnce();
    expect(clear).toHaveBeenCalledOnce();
  });

  it("still clears the local session when remote sign-out throws", async () => {
    const remote = vi.fn().mockRejectedValue(new Error("network"));
    const clear = vi.fn();
    await expect(signOutAndClear(remote, clear)).rejects.toThrow("network");
    expect(clear).toHaveBeenCalledOnce();
  });
});
