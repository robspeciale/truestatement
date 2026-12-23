import { beforeEach, describe, expect, it } from "vitest";
import { POST } from "./route";
import { resetRateLimits } from "@/lib/rate-limit";

describe("/api/stamp", () => {
  beforeEach(() => {
    resetRateLimits();
    delete process.env.SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.SUPABASE_SECRET_KEY;
  });

  it("returns 400 for invalid JSON", async () => {
    const res = await POST(
      new Request("http://local/api/stamp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{not-json",
      }),
    );
    expect(res.status).toBe(400);
    expect(await res.text()).toBe("Request failed");
  });

  it("returns 400 for a missing hash", async () => {
    const res = await POST(
      new Request("http://local/api/stamp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ method: "opentimestamps" }),
      }),
    );
    expect(res.status).toBe(400);
  });
});
