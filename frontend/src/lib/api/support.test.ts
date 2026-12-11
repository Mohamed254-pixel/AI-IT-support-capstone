import { describe, expect, it } from "vitest";
import { modeLabel, parseSupportReply } from "./support";
import { guidance } from "@/test/support-fixture";
describe("support reply contract", () => {
  it("accepts real extracts and source metadata", () =>
    expect(parseSupportReply(guidance)).toEqual(guidance));
  it("preserves nested backend handoff keys and pending outcomes", () => {
    const value = {
      ...guidance,
      sources: [],
      trace: ["Intake", "Workflow"],
      outcome: "workflow_pending",
      mode: null,
      handoff: {
        action: "create_ticket",
        executed: false,
        requires_authorization: true,
      },
    };
    expect(parseSupportReply(value).handoff?.executed).toBe(false);
  });
  it.each([
    { trace: ["ImaginedAgent"] },
    { sources: [{ ...guidance.sources[0], distance: NaN }] },
    { mode: "simulated" },
    { handoff: { action: "create_ticket", executed: true } },
    { sources: [] },
    { answer: "" },
  ])("rejects malformed/unconfirmed replies: %o", (change) =>
    expect(() => parseSupportReply({ ...guidance, ...change })).toThrow(
      "unsupported response",
    ),
  );
  it("distinguishes extracts, generation and generation fallback", () => {
    expect(modeLabel("extractive")).toContain("no LLM");
    expect(modeLabel("generated")).toContain("Generated");
    expect(modeLabel("extractive_fallback")).toContain(
      "generation unavailable",
    );
  });
});
