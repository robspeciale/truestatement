import { describe, expect, it } from "vitest";
import { createSetupGate } from "./setup-gate";

describe("createSetupGate", () => {
  it("stays live until sign-out cancels the in-flight setup", () => {
    const gate = createSetupGate();
    const token = gate.token();
    expect(gate.isLive(token)).toBe(true);
    gate.cancel();
    expect(gate.isLive(token)).toBe(false);
  });

  it("treats work started after cancel as live", () => {
    const gate = createSetupGate();
    gate.cancel();
    const token = gate.token();
    expect(gate.isLive(token)).toBe(true);
  });
});
