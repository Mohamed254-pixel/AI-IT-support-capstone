import {
  categories,
  type AgentName,
  type Category,
  type Priority,
} from "@/lib/types";
import { ApiError, request } from "./client";
import type { SearchResult } from "./types";
export interface SupportReply {
  category: Category | null;
  priority: Priority;
  intent: "knowledge" | "workflow" | "escalate";
  trace: AgentName[];
  sources: SearchResult["results"];
  answer: string;
  outcome: "guidance" | "workflow_pending" | "escalation_pending";
  reason: string | null;
  handoff: {
    action: string;
    executed: false;
    requires_authorization: true;
    team?: string;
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
    value.trace.length > 4 ||
    !value.trace.every((node) =>
      oneOf(node, ["Intake", "Knowledge", "Workflow", "Escalation"]),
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
  if (
    value.handoff !== null &&
    (!record(value.handoff) ||
      typeof value.handoff.action !== "string" ||
      value.handoff.executed !== false ||
      value.handoff.requires_authorization !== true ||
      !(
        value.handoff.team === undefined ||
        typeof value.handoff.team === "string"
      ))
  )
    return invalid();
  if (
    value.outcome === "guidance"
      ? value.handoff !== null || !value.sources.length || value.mode === null
      : value.handoff === null
  )
    return invalid();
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
        : "Agent handoff · pending";
