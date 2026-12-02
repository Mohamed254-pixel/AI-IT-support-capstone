import { describe, expect, it } from "vitest";
import {
  classifyIssue,
  createDemoTicket,
  filterTickets,
  generateReply,
} from "./demo-api";
import { sampleTickets } from "@/data/mock-data";
import type { CreateTicketRequest } from "./types";

describe("deterministic support guidance", () => {
  it.each([
    ["VPN is not connecting", "VPN"],
    ["Outlook sign-in error", "Email"],
    ["I forgot my password", "Password"],
    ["Wi-Fi drops", "Wi-Fi"],
    ["Install Figma", "Software"],
    ["My laptop is slow", "Hardware"],
  ])("classifies %s as %s", (message, expected) =>
    expect(classifyIssue(message)).toBe(expected),
  );
  it("provides identical steps and real sample references for identical input", () => {
    const first = generateReply("VPN keeps dropping");
    expect(first).toEqual(generateReply("VPN keeps dropping"));
    expect(first.steps).toHaveLength(4);
    expect(first.sources).toEqual(["kb-vpn"]);
    expect(first.simulated).toBe(true);
  });
  it("asks for clarification rather than inventing documentation", () => {
    const reply = generateReply("Something is wrong");
    expect(reply.category).toBeNull();
    expect(reply.sources).toEqual([]);
    expect(reply.content).toContain("Which app or device");
  });
});
describe("demo ticket lifecycle", () => {
  const input: CreateTicketRequest = {
    title: " VPN issue ",
    description: "Connection drops",
    category: "VPN",
    priority: "High",
  };
  it("assigns unique sequential IDs without mutating sample data", () => {
    const one = createDemoTicket(
      input,
      sampleTickets,
      new Date("2026-12-01T12:00:00Z"),
    );
    const two = createDemoTicket(input, [...sampleTickets, one]);
    expect(one.id).toBe("IT-1049");
    expect(two.id).toBe("IT-1050");
    expect(one.title).toBe("VPN issue");
    expect(one.origin).toBe("demo");
    expect(one.team).toBe("Network Operations");
    expect(sampleTickets).toHaveLength(10);
  });
  it("rejects empty fields", () =>
    expect(() =>
      createDemoTicket({ ...input, description: " " }, []),
    ).toThrow());
  it("combines search, status, and category filters", () => {
    expect(
      filterTickets(sampleTickets, "outlook", "Open", "Email").map((t) => t.id),
    ).toEqual(["IT-1047"]);
    expect(
      filterTickets(sampleTickets, "IT-1047", "Resolved", "All categories"),
    ).toEqual([]);
    expect(
      filterTickets(sampleTickets, "", "All statuses", "All categories"),
    ).toHaveLength(10);
    expect(
      filterTickets(sampleTickets, "IDENTITY", "All statuses", "Password"),
    ).toHaveLength(2);
  });
});
