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
