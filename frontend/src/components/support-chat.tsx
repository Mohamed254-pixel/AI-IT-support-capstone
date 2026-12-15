"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  KeyRound,
  LifeBuoy,
  LoaderCircle,
  Mail,
  Package,
  PanelRight,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
  Wifi,
} from "lucide-react";
import { useBackend } from "./backend-provider";
import { useDemo } from "./demo-provider";
import { SupportAgentPanel } from "./agent-panel";
import { Badge, Dialog, LogoMark } from "./ui";
import { NewTicketDialog } from "./tickets";
import { modeLabel, sendSupport, type SupportReply } from "@/lib/api/support";
interface Entry {
  id: string;
  role: "user" | "assistant";
  content: string;
  reply?: SupportReply;
  feedback?: "resolved" | "help";
}
const prompts = [
  { title: "VPN", text: "My VPN keeps disconnecting", icon: ShieldCheck },
  {
    title: "Wi-Fi",
    text: "How do I fix Wi-Fi connection problems?",
    icon: Wifi,
  },
  {
    title: "Password",
    text: "What should I do if my account is locked?",
    icon: KeyRound,
  },
  { title: "Email", text: "How do I troubleshoot Outlook?", icon: Mail },
  {
    title: "Software",
    text: "How do I install approved software?",
    icon: Package,
  },
];
const headings = {
  workflow_pending: "Workflow pending",
  workflow_blocked: "Action not performed",
  escalation_pending: "Human review pending",
};
function Answer({ reply }: { reply: SupportReply }) {
  const lines = reply.answer.split("\n");
  if (
    reply.outcome !== "guidance" ||
    lines.length < 3 ||
    !lines.every((line, i) => line.startsWith(`${i + 1}. `))
  )
    return <p className="support-answer">{reply.answer}</p>;
  return (
    <>
      <strong>
        {reply.category === "VPN"
          ? "Here’s how to troubleshoot your VPN:"
          : "Try these steps:"}
      </strong>
      <ol className="support-steps">
        {lines.map((line) => (
          <li key={line}>{line.slice(3)}</li>
        ))}
      </ol>
    </>
  );
}

function Sources({ sources }: { sources: SupportReply["sources"] }) {
  if (!sources.length) return null;
  const articles = sources.filter(
    (hit, index) =>
      sources.findIndex((item) => item.documentId === hit.documentId) === index,
  );
  return (
    <details className="support-sources">
      <summary>
        <BookOpen size={15} /> Retrieved sources ({articles.length})
      </summary>
      <section aria-label="Retrieved sources">
        {articles.map((hit) => (
          <div className="callout" key={hit.documentId}>
            <Link
              className="text-button"
              href={`/knowledge?article=${encodeURIComponent(hit.documentId)}`}
            >
              {hit.title}
            </Link>
            <small>{hit.sourceReference}</small>
          </div>
        ))}
      </section>
    </details>
  );
}

function Handoff({
  reply,
  onManualTicket,
}: {
  reply: SupportReply;
  onManualTicket: () => void;
}) {
  if (reply.outcome === "guidance") return null;
  const ticket = reply.ticket;
  if (reply.outcome === "workflow_executed" && ticket)
    return (
      <section
        className="callout support-handoff"
        aria-label="Ticket created through MCP"
      >
        <strong>Ticket created through MCP</strong>
        <p>{ticket.title}</p>
        <div className="support-metadata">
          <Badge tone="blue">{ticket.status}</Badge>
          <Badge>{ticket.priority} priority</Badge>
          <Badge>{ticket.team}</Badge>
          <span>{ticket.id}</span>
        </div>
        <Link
          className="button secondary"
          href={`/tickets?ticket=${encodeURIComponent(ticket.id)}`}
        >
          View ticket
        </Link>
      </section>
    );
  return (
    <div className="callout support-handoff">
      <strong>
        {headings[reply.outcome as keyof typeof headings] ?? "Not confirmed"}
      </strong>
      <p>
        No action executed. No ticket or notification was created by the agents.
      </p>
      {reply.reason && <p>{reply.reason}</p>}
      {reply.handoff?.team && <p>Recommended team: {reply.handoff.team}</p>}
      <button className="button secondary" onClick={onManualTicket}>
        Create a database ticket
      </button>
    </div>
  );
}
export function SupportChat() {
  const { preferences, notify } = useDemo();
  const { refresh } = useBackend();
  const [messages, setMessages] = useState<Entry[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [failedMessage, setFailedMessage] = useState<string | null>(null);
  const [latest, setLatest] = useState<SupportReply | null>(null);
  const [newTicket, setNewTicket] = useState(false);
  const [agentDrawer, setAgentDrawer] = useState(false);
  const [resetDialog, setResetDialog] = useState(false);
  const active = useRef<AbortController | null>(null);
  const lastReply = useRef<HTMLElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  useEffect(
    () => () => {
      const controller = active.current;
      active.current = null;
      controller?.abort();
    },
    [],
  );
  useEffect(() => {
    if (!busy && messages.at(-1)?.role === "assistant") {
      lastReply.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [messages, busy, error]);
  async function send(text = input, retry = false) {
    const message = text.trim();
    if (active.current || message.length < 3 || message.length > 1000) return;
    const controller = new AbortController();
    active.current = controller;
    const timeout = setTimeout(() => controller.abort(), 65000);
    if (!retry)
      setMessages((current) => [
        ...current,
        { id: crypto.randomUUID(), role: "user", content: message },
      ]);
    setInput("");
    setBusy(true);
    setError("");
    setFailedMessage(null);
    setLatest(null);
    try {
      const reply = await sendSupport(message, controller.signal);
      if (controller.signal.aborted) return;
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: reply.answer,
          reply,
        },
      ]);
      setLatest(reply);
      // Reload dashboard counts and ticket lists so the new ticket appears.
      if (reply.outcome === "workflow_executed") refresh();
    } catch (cause) {
      // Navigation aborts must not produce a late response in a different conversation.
      if (active.current !== controller) return;
      setError(
        controller.signal.aborted
          ? "The support request timed out. A ticket may still have been created; check Tickets before retrying."
          : cause instanceof Error
            ? cause.message
            : "Support is unavailable. Please check the local backend.",
      );
      setInput(message);
      setFailedMessage(message);
    } finally {
      clearTimeout(timeout);
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
        textarea.current?.focus();
      }
    }
  }
  function feedback(id: string, value: "resolved" | "help") {
    setMessages((current) =>
      current.map((message) =>
        message.id === id ? { ...message, feedback: value } : message,
      ),
    );
    notify(
      value === "resolved"
        ? "Feedback noted on this page only. No ticket status was changed."
        : "You can create a database ticket manually. No human handoff has been executed.",
    );
    if (value === "help") setNewTicket(true);
  }
  const panel = (
    <SupportAgentPanel
      trace={latest?.trace ?? []}
      busy={busy}
      failed={!!error}
    />
  );
  return (
    <div
      className={`chat-layout ${!preferences.showAgents ? "agents-hidden" : ""}`}
    >
      <section className="chat-workspace">
        <div className="chat-toolbar">
          <div>
            <span className="chat-toolbar-icon">
              <Sparkles size={17} />
            </span>
            <strong>AI Support</strong>
            <Badge tone="blue">Connected</Badge>
          </div>
          <div>
            <Link className="text-button" href="/chat?mode=demo">
              Demo mode
            </Link>
            <button
              className="icon-button agent-toggle"
              onClick={() => setAgentDrawer(true)}
              aria-label="Show agent activity"
            >
              <PanelRight size={18} />
            </button>
            <button
              className="button secondary small-button"
              disabled={busy}
              onClick={() =>
                messages.length
                  ? setResetDialog(true)
                  : textarea.current?.focus()
              }
            >
              <Plus size={15} />
              New conversation
            </button>
          </div>
        </div>
        <div
          className={`conversation ${!messages.length ? "conversation-empty" : ""}`}
        >
          <div className="chat-content">
            {!messages.length ? (
              <div className="chat-welcome">
                <div className="welcome-logo">
                  <LogoMark />
                </div>
                <span className="eyebrow">YOUR EVERYDAY IT COPILOT</span>
                <h1>
                  How can we help
                  <br />
                  you today?
                </h1>
                <p>
                  Get guidance from the local support graph and your knowledge
                  base.
                </p>
                <div className="prompt-categories">
                  {prompts.map(({ title, text, icon: Icon }) => (
                    <button
                      key={title}
                      disabled={busy}
                      onClick={() => send(text)}
                      className="category-prompt"
                    >
                      <Icon size={18} />
                      <span>{title}</span>
                    </button>
                  ))}
                </div>
                <div className="starter-cards">
                  <button onClick={() => send("My VPN keeps disconnecting")}>
                    <span className="starter-icon blue">
                      <Wifi size={19} />
                    </span>
                    <strong>Can’t get connected?</strong>
                    <span>Search approved troubleshooting guidance.</span>
                  </button>
                  <button onClick={() => setNewTicket(true)}>
                    <span className="starter-icon purple">
                      <LifeBuoy size={19} />
                    </span>
                    <strong>Prefer a support ticket?</strong>
                    <span>Save a request in PostgreSQL.</span>
                  </button>
                </div>
                <p className="welcome-privacy">
                  <ShieldCheck size={14} />
                  Use fictional information. Never share passwords or
                  verification codes.
                </p>
              </div>
            ) : (
              <div
                className="messages"
                role="log"
                aria-label="Support conversation"
                aria-live="polite"
              >
                {messages.map((message, index) =>
                  message.role === "user" ? (
                    <div key={message.id} className="user-message">
                      <span className="message-label">You</span>
                      <div>{message.content}</div>
                    </div>
                  ) : (
                    <article
                      className="assistant-message"
                      key={message.id}
                      ref={index === messages.length - 1 ? lastReply : null}
                    >
                      <div className="assistant-avatar">
                        <LogoMark small />
                      </div>
                      <div className="assistant-content">
                        <div className="assistant-name">
                          Resolve assistant{" "}
                          <Badge>{modeLabel(message.reply!.mode)}</Badge>
                        </div>
                        <Answer reply={message.reply!} />
                        <div className="support-metadata">
                          <Badge>
                            {message.reply!.category ?? "Unclassified"}
                          </Badge>
                          <Badge>{message.reply!.priority} priority</Badge>
                          <span>
                            Executed: {message.reply!.trace.join(" → ")}
                          </span>
                        </div>
                        <Handoff
                          reply={message.reply!}
                          onManualTicket={() => setNewTicket(true)}
                        />
                        {message.reply!.outcome === "guidance" &&
                          !message.feedback && (
                            <strong>Did this fix your issue?</strong>
                          )}
                        {!message.feedback ? (
                          <div className="feedback-actions">
                            <button
                              className="button secondary small-button"
                              onClick={() => feedback(message.id, "resolved")}
                            >
                              <ThumbsUp size={14} />
                              Resolved my issue
                            </button>
                            <button
                              className="button ghost small-button"
                              onClick={() => feedback(message.id, "help")}
                            >
                              <LifeBuoy size={14} />
                              Still need help
                            </button>
                          </div>
                        ) : (
                          <div className="feedback-result">
                            <Check size={16} />
                            {message.feedback === "resolved"
                              ? "Glad that helped. Feedback stays on this page only."
                              : "Manual ticket creation offered. No automatic handoff occurred."}
                          </div>
                        )}
                        <Sources sources={message.reply!.sources} />
                      </div>
                    </article>
                  ),
                )}
              </div>
            )}
            {busy && (
              <div className="typing-message" role="status">
                <LoaderCircle size={18} className="spin" />
                <span>Waiting for support response…</span>
              </div>
            )}
            {error && (
              <div className="callout support-error" role="alert">
                <strong>Support unavailable</strong>
                <p>{error}</p>
                <p>
                  Your message is retained below. No simulated answer was
                  substituted.
                </p>
                <button
                  className="button secondary"
                  disabled={busy || !failedMessage}
                  onClick={() => failedMessage && send(failedMessage, true)}
                >
                  Retry request
                </button>
                <button
                  className="text-button"
                  onClick={() => setNewTicket(true)}
                >
                  Create a database ticket
                </button>
              </div>
            )}
            <div ref={bottom} />
          </div>
        </div>
        <div className="composer-area">
          <form
            className="composer"
            onSubmit={(event) => {
              event.preventDefault();
              send();
            }}
          >
            <textarea
              ref={textarea}
              aria-label="Describe your IT issue"
              placeholder="Describe your IT issue…"
              value={input}
              disabled={busy}
              minLength={3}
              maxLength={1000}
              rows={2}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  send();
                }
              }}
            />
            <div className="composer-bottom">
              <span>
                <Sparkles size={14} />
                Each message is a separate request · {input.length}/1000
              </span>
              <button
                className="send-button"
                aria-label="Send message"
                disabled={input.trim().length < 3 || busy}
                type="submit"
              >
                {busy ? (
                  <LoaderCircle size={18} className="spin" />
                ) : (
                  <Send size={18} />
                )}
              </button>
            </div>
          </form>
          <p className="chat-disclaimer">
            Local capstone · History stays on this page; the backend has no
            conversation memory. Verify guidance before acting.{" "}
            <button onClick={() => setNewTicket(true)}>
              Create a database ticket?
            </button>
          </p>
        </div>
      </section>
      {preferences.showAgents && <div className="agent-desktop">{panel}</div>}
      <Dialog
        open={agentDrawer}
        title="Agent activity"
        onClose={() => setAgentDrawer(false)}
      >
        {panel}
      </Dialog>
      <NewTicketDialog open={newTicket} onClose={() => setNewTicket(false)} />
      <Dialog
        open={resetDialog}
        title="Start a new conversation?"
        onClose={() => setResetDialog(false)}
      >
        <p className="muted">
          Clear this page’s conversation? PostgreSQL tickets and the separate
          demo history remain.
        </p>
        <div className="dialog-actions">
          <button
            className="button secondary"
            onClick={() => setResetDialog(false)}
          >
            Cancel
          </button>
          <button
            className="button primary"
            onClick={() => {
              setMessages([]);
              setLatest(null);
              setError("");
              setFailedMessage(null);
              setInput("");
              setResetDialog(false);
              textarea.current?.focus();
            }}
          >
            Start fresh
          </button>
        </div>
      </Dialog>
    </div>
  );
}
