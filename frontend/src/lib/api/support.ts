import {
  categories,
  type AgentName,
  type Category,
  type Priority,
} from "@/lib/types";
import { ApiError, request } from "./client";
import type { SearchResult } from "./types";
/** Ticket fields returned by the MCP create_ticket tool. */
export interface CreatedTicket {
  ticket_id: string;
  title: string;
  category: Category;
  priority: Priority;
  status: string;
  team: string;
}
export interface SupportReply {
  category: Category | null;
  priority: Priority;
  intent: "knowledge" | "workflow" | "escalate";
  trace: (AgentName | "MCP")[];
  sources: SearchResult["results"];
  answer: string;
  outcome:
    | "guidance"
    | "workflow_pending"
    | "workflow_executed"
    | "workflow_blocked"
    | "escalation_pending";
  reason: string | null;
  handoff: {
    action: string;
    executed: boolean;
    requires_authorization?: boolean;
    team?: string;
    reason?: string;
    result?: CreatedTicket;
  } | null;
  mode: "extractive" | "generated" | "extractive_fallback" | null;
}
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const oneOf = (value: unknown, choices: readonly unknown[]) =>
  choices.includes(value);
/** Validate the real endpoint contract before displaying evidence or claiming a node ran. */
export function parseSupportReply(value: unknown): SupportReply {
  const invalid = () => {
    throw new ApiError(
      "The support service returned an unsupported response. No action is confirmed.",
      502,
    );
  };
  if (!record(value)) return invalid();
  if (
    !oneOf(value.category, [null, ...categories]) ||
    !oneOf(value.priority, ["Low", "Medium", "High", "Urgent"]) ||
    !oneOf(value.intent, ["knowledge", "workflow", "escalate"]) ||
    !oneOf(value.outcome, [
      "guidance",
      "workflow_pending",
      "workflow_executed",
      "workflow_blocked",
      "escalation_pending",
    ]) ||
    !oneOf(value.mode, [
      null,
      "extractive",
      "generated",
      "extractive_fallback",
    ]) ||
    typeof value.answer !== "string" ||
    !value.answer.trim() ||
    !(value.reason === null || typeof value.reason === "string")
  )
    return invalid();
  if (
    !Array.isArray(value.trace) ||
    !value.trace.length ||
    value.trace.length > 5 ||
    !value.trace.every((node) =>
      oneOf(node, ["Intake", "Knowledge", "Workflow", "MCP", "Escalation"]),
    )
  )
    return invalid();
  if (
    !Array.isArray(value.sources) ||
    !value.sources.every(
      (hit) =>
        record(hit) &&
        ["chunkId", "documentId", "title", "text", "sourceReference"].every(
          (key) => typeof hit[key] === "string",
        ) &&
        oneOf(hit.category, categories) &&
        hit.distanceMetric === "cosine" &&
        typeof hit.distance === "number" &&
        Number.isFinite(hit.distance) &&
        hit.distance >= 0 &&
        hit.distance <= 2,
    )
  )
    return invalid();
  const { handoff, outcome } = value;
  if (outcome === "guidance") {
    if (handoff !== null || !value.sources.length || value.mode === null)
      return invalid();
  } else {
    if (
      !record(handoff) ||
      typeof handoff.action !== "string" ||
      !(handoff.team === undefined || typeof handoff.team === "string")
    )
      return invalid();
    // A ticket is only claimed when the tool confirmed it and returned its ID.
    if (outcome === "workflow_executed") {
      const ticket = handoff.result;
      if (
        handoff.executed !== true ||
        !value.trace.includes("MCP") ||
        !record(ticket) ||
        !["ticket_id", "title", "status", "team"].every(
          (key) => typeof ticket[key] === "string" && ticket[key],
        ) ||
        !oneOf(ticket.category, categories) ||
        !oneOf(ticket.priority, ["Low", "Medium", "High", "Urgent"])
      )
        return invalid();
    } else if (
      handoff.executed !== false ||
      (outcome !== "workflow_blocked" &&
        handoff.requires_authorization !== true)
    )
      return invalid();
  }
  return value as unknown as SupportReply;
}
export async function sendSupport(message: string, signal: AbortSignal) {
  return parseSupportReply(
    await request<unknown>("support", {
      method: "POST",
      body: JSON.stringify({ message }),
      signal,
    }),
  );
}
export const modeLabel = (mode: SupportReply["mode"]) =>
  mode === "generated"
    ? "Generated from retrieved evidence"
    : mode === "extractive_fallback"
      ? "Retrieved excerpts · generation unavailable"
      : mode === "extractive"
        ? "Retrieved excerpts · no LLM generation"
        : "Agent response";
