"use client";

import {
  ScanLine,
  BookOpen,
  Workflow,
  UserRoundCheck,
  Check,
  LoaderCircle,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "./ui";

const agents = [
  {
    name: "Intake Agent",
    role: "Understand & classify",
    detail: "Identifies the issue and its category.",
    icon: ScanLine,
  },
  {
    name: "Knowledge Agent",
    role: "Find the right answer",
    detail: "Selects a sample knowledge article. Real RAG comes later.",
    icon: BookOpen,
  },
  {
    name: "Workflow Agent",
    role: "Guide the next step",
    detail: "Prepares safe demo troubleshooting steps.",
    icon: Workflow,
  },
  {
    name: "Escalation Agent",
    role: "Bring in a specialist",
    detail: "Creates a local ticket when you still need help.",
    icon: UserRoundCheck,
  },
];
export function AgentPanel({
  stage,
  completed,
  escalated,
}: {
  stage: number;
  completed: boolean;
  escalated: boolean;
}) {
  return (
    <aside className="agent-panel">
      <div className="agent-heading">
        <span className="eyebrow">BEHIND THE CONVERSATION</span>
        <h2>Your support team</h2>
        <p>Four specialists. Working together.</p>
        <Badge tone="purple">Simulated agents</Badge>
      </div>
      <div className="agent-timeline">
        {agents.map(({ name, role, detail, icon: Icon }, index) => {
          const done = index === 3 ? escalated : completed || stage > index;
          const running = stage === index && !completed;
          return (
            <div
              className={`agent-row ${running ? "agent-running" : ""} ${done ? "agent-done" : ""}`}
              key={name}
            >
              <span className="agent-symbol">
                <Icon size={18} />
              </span>
              <div>
                <div className="agent-name">
                  <strong>{name}</strong>
                  {running ? (
                    <LoaderCircle size={14} className="spin" />
                  ) : done ? (
                    <Check size={14} />
                  ) : null}
                </div>
                <span className="agent-role">{role}</span>
                <p>
                  {running
                    ? "Simulating this step…"
                    : done
                      ? index === 3
                        ? "Demo ticket created"
                        : "Demo step complete"
                      : detail}
                </p>
              </div>
            </div>
          );
        })}
      </div>
      <div className="agent-trust">
        <ShieldCheck size={18} />
        <div>
          <strong>You’re always in control</strong>
          <p>
            No live agents, RAG searches, or device actions run in this
            prototype.
          </p>
        </div>
      </div>
      <div className="agent-panel-footer">
        <span className="status-dot" />
        Demo environment · No live connections
      </div>
    </aside>
  );
}

/** Only mark nodes returned by the backend trace; this endpoint does not stream progress. */
export function SupportAgentPanel({
  trace,
  busy,
  failed,
}: {
  trace: string[];
  busy: boolean;
  failed: boolean;
}) {
  const details = [
    "Classifies category and priority using rules.",
    "Searches the PostgreSQL knowledge index.",
    trace.includes("MCP")
      ? "Created a ticket through the MCP tool."
      : "Runs approved actions; only ticket creation is automated.",
    trace.includes("Escalation") && trace.includes("MCP")
      ? "Saved an escalated ticket for human review."
      : "Flags issues for human review.",
  ];
  return (
    <aside className="agent-panel">
      <div className="agent-heading">
        <span className="eyebrow">BACKEND REQUEST TRACE</span>
        <h2>Your support team</h2>
        <p>Completed nodes reported by LangGraph.</p>
        <Badge tone="blue">Connected endpoint</Badge>
      </div>
      <div className="agent-timeline">
        {agents.map(({ name, role, icon: Icon }, index) => {
          const done = trace.includes(name.replace(" Agent", ""));
          return (
            <div
              key={name}
              className={`agent-row ${done ? "agent-done" : ""}`}
              data-executed={done}
            >
              <span className="agent-symbol">
                <Icon size={18} />
              </span>
              <div>
                <div className="agent-name">
                  <strong>{name}</strong>
                  {done && <Check size={14} />}
                </div>
                <span className="agent-role">{role}</span>
                <p>
                  {done ? "Node completed · " : ""}
                  {details[index]}
                </p>
              </div>
            </div>
          );
        })}
      </div>
      <div className="agent-trust">
        <ShieldCheck size={18} />
        <div>
          <strong>
            {busy
              ? "Waiting for backend response"
              : failed
                ? "Request failed · trace unavailable"
                : trace.length
                  ? `Executed: ${trace.join(" → ")}`
                  : "No request completed yet"}
          </strong>
          <p>Escalated tickets await human review. No notification is sent.</p>
        </div>
      </div>
      <div className="agent-panel-footer">
        Local capstone · no authentication
      </div>
    </aside>
  );
}
