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
describe("MCP workflow replies", () => {
  const ticket = {
    ticket_id: "IT-1",
    title: "VPN: create a ticket",
    category: "VPN",
    priority: "Medium",
    status: "Open",
    team: "Network Operations",
  };
  const confirmed = { ...ticket, id: ticket.ticket_id, team: "Database team" };
  const executed = {
    ticket: confirmed,
    ...guidance,
    sources: [],
    mode: null,
    trace: ["Intake", "Workflow", "MCP"],
    outcome: "workflow_executed",
    handoff: {
      action: "create_ticket",
      executed: true,
      requires_authorization: false,
      result: ticket,
    },
  };
  it("accepts a confirmed ticket", () =>
    expect(parseSupportReply(executed).ticket?.team).toBe("Database team"));
  it("accepts a blocked action", () =>
    expect(
      parseSupportReply({
        ...executed,
        trace: ["Intake", "Workflow"],
        ticket: null,
        outcome: "workflow_blocked",
        handoff: { action: "check_logs", executed: false, reason: "No" },
      }).outcome,
    ).toBe("workflow_blocked"));
  it.each([
    { ticket: null },
    { ticket: undefined },
    { ticket: { ...confirmed, id: "IT-2" } },
    { ticket: { ...confirmed, team: "" } },
    { trace: ["Intake", "Workflow"] },
    { handoff: { ...executed.handoff, executed: false } },
    { handoff: { ...executed.handoff, result: undefined } },
    {
      handoff: { ...executed.handoff, result: { ...ticket, ticket_id: "" } },
    },
  ])("rejects an unconfirmed ticket: %o", (change) =>
    expect(() => parseSupportReply({ ...executed, ...change })).toThrow(
      "unsupported response",
    ),
  );
});
