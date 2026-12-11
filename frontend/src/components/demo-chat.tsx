"use client";

import { useEffect, useRef, useState } from "react";
import {
  Wifi,
  ShieldCheck,
  KeyRound,
  Mail,
  Package,
  Send,
  Plus,
  Check,
  ThumbsUp,
  LifeBuoy,
  BookOpen,
  Sparkles,
  CircleHelp,
  LoaderCircle,
  RotateCcw,
  PanelRight,
  X,
  Workflow,
} from "lucide-react";
import { useDemo } from "@/components/demo-provider";
import { AgentPanel } from "@/components/agent-panel";
import { Badge, Dialog, LogoMark } from "@/components/ui";
import { NewTicketDialog, TicketDetail } from "@/components/tickets";
import { generateReply } from "@/lib/demo-api";
import { articles } from "@/data/mock-data";
import type { Message, Article, Ticket } from "@/lib/types";

const prompts = [
  { title: "VPN", text: "My VPN keeps disconnecting", icon: ShieldCheck },
  { title: "Wi-Fi", text: "I can’t connect to the office Wi-Fi", icon: Wifi },
  { title: "Password", text: "I’m locked out of my account", icon: KeyRound },
  { title: "Email", text: "Outlook is not syncing my email", icon: Mail },
  {
    title: "Software",
    text: "How do I install approved software?",
    icon: Package,
  },
];

export default function Chat() {
  const {
    messages,
    tickets,
    setMessages,
    feedback,
    createTicket,
    preferences,
    notify,
  } = useDemo();
  const [demoArticle, setDemoArticle] = useState<Article | null>(null);
  const [demoTicket, setDemoTicket] = useState<Ticket | null>(null);
  const [input, setInput] = useState("");
  const [stage, setStage] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [newTicket, setNewTicket] = useState(false);
  const [agentDrawer, setAgentDrawer] = useState(false);
  const [resetDialog, setResetDialog] = useState(false);
  const [diagnostic, setDiagnostic] = useState<string | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const bottom = useRef<HTMLDivElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    if (messages.length)
      bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, stage]);
  function send(text = input) {
    const content = text.trim();
    if (!content || busy) return;
    const user: Message = { id: crypto.randomUUID(), role: "user", content };
    const updated = [...messages, user];
    setMessages(updated);
    setInput("");
    setBusy(true);
    setStage(0);
    timers.current = [
      setTimeout(() => setStage(1), 450),
      setTimeout(() => setStage(2), 950),
      setTimeout(() => {
        const reply = generateReply(content);
        setMessages([
          ...updated,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            content: reply.content,
            reply,
          },
        ]);
        setBusy(false);
        setStage(-1);
        textarea.current?.focus();
      }, 1600),
    ];
  }
  function escalate(message: Message) {
    if (message.ticketId) return;
    const index = messages.findIndex((item) => item.id === message.id);
    const question =
      messages.slice(0, index).findLast((item) => item.role === "user")
        ?.content ?? "Further support requested";
    const ticket = createTicket(
      {
        title: question.slice(0, 120),
        description: `${question}\n\nEmployee requested further help after demo AI guidance.`,
        category: message.reply?.category ?? "Hardware",
        priority: "Medium",
      },
      true,
    );
    feedback(message.id, "help", ticket.id);
  }
  const hasReply = messages.some((message) => message.role === "assistant");
  const escalated = messages.some((message) => !!message.ticketId);
  const panel = (
    <AgentPanel
      stage={stage}
      completed={hasReply && !busy}
      escalated={escalated}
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
            <Badge tone="blue">Demo</Badge>
          </div>
          <div>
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
                  From small hiccups to bigger roadblocks,
                  <br className="desktop-break" /> let’s get you back to what
                  you do best.
                </p>
                <div className="prompt-categories">
                  {prompts.map(({ title, text, icon: Icon }) => (
                    <button
                      key={title}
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
                    <span>Let’s troubleshoot your network.</span>
                  </button>
                  <button
                    onClick={() => send("How do I install approved software?")}
                  >
                    <span className="starter-icon purple">
                      <Package size={19} />
                    </span>
                    <strong>Need the right tools?</strong>
                    <span>Find help with apps and software.</span>
                  </button>
                </div>
                <p className="welcome-privacy">
                  <ShieldCheck size={14} />
                  Don’t share passwords or verification codes.
                </p>
              </div>
            ) : (
              <div
                className="messages"
                role="log"
                aria-label="Support conversation"
                aria-live="polite"
              >
                {messages.map((message) =>
                  message.role === "user" ? (
                    <div key={message.id} className="user-message">
                      <span className="message-label">You</span>
                      <div>{message.content}</div>
                    </div>
                  ) : (
                    <article key={message.id} className="assistant-message">
                      <div className="assistant-avatar">
                        <LogoMark small />
                      </div>
                      <div className="assistant-content">
                        <div className="assistant-name">
                          Resolve assistant <Badge>Simulated</Badge>
                        </div>
                        <p>{message.content}</p>
                        {!!message.reply?.steps.length && (
                          <>
                            <div className="troubleshooting-card">
                              <div className="troubleshooting-title">
                                <Workflow size={17} />
                                <strong>Let’s try this together</strong>
                                <Badge>{message.reply.category}</Badge>
                              </div>
                              <ol>
                                {message.reply.steps.map((step, index) => (
                                  <li key={step}>
                                    <span>{index + 1}</span>
                                    <p>{step}</p>
                                  </li>
                                ))}
                              </ol>
                              {message.reply.workflow && (
                                <div className="workflow-demo">
                                  <span>
                                    <ShieldCheck size={15} />
                                    {message.reply.workflow}
                                  </span>
                                  <button
                                    className="text-button"
                                    onClick={() =>
                                      setDiagnostic(message.reply!.workflow)
                                    }
                                  >
                                    Preview demo check
                                  </button>
                                </div>
                              )}
                            </div>
                            <div className="source-list">
                              <span>
                                <BookOpen size={14} />
                                Sample sources
                              </span>
                              {message.reply.sources.map((id) => (
                                <button
                                  className="text-button"
                                  key={id}
                                  onClick={() =>
                                    setDemoArticle(
                                      articles.find(
                                        (article) => article.id === id,
                                      ) ?? null,
                                    )
                                  }
                                >
                                  {articles.find((article) => article.id === id)
                                    ?.title ?? id}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                        {!message.feedback ? (
                          <div className="feedback-actions">
                            <button
                              className="button secondary small-button"
                              onClick={() => {
                                feedback(message.id, "resolved");
                                notify(
                                  "Thanks for your feedback. This demo conversation is marked resolved.",
                                );
                              }}
                            >
                              <ThumbsUp size={14} />
                              Resolved my issue
                            </button>
                            <button
                              className="button ghost small-button"
                              onClick={() => escalate(message)}
                            >
                              <LifeBuoy size={14} />
                              Still need help
                            </button>
                          </div>
                        ) : (
                          <div
                            className={`feedback-result ${message.feedback === "resolved" ? "resolved-feedback" : ""}`}
                          >
                            {message.feedback === "resolved" ? (
                              <>
                                <Check size={16} />
                                Glad that helped. Your demo feedback is saved.
                              </>
                            ) : (
                              <>
                                <LifeBuoy size={16} />
                                <span>
                                  Demo ticket{" "}
                                  <button
                                    className="text-button"
                                    onClick={() =>
                                      setDemoTicket(
                                        tickets.find(
                                          (ticket) =>
                                            ticket.id === message.ticketId,
                                        ) ?? null,
                                      )
                                    }
                                  >
                                    {message.ticketId}
                                  </button>{" "}
                                  saved only in this browser. No PostgreSQL
                                  ticket was created. No IT team was contacted.
                                </span>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </article>
                  ),
                )}
                {busy && (
                  <div className="typing-message">
                    <div className="assistant-avatar">
                      <LogoMark small />
                    </div>
                    <span className="typing-dots">
                      <i />
                      <i />
                      <i />
                    </span>
                    <span>
                      {
                        [
                          "Understanding your issue",
                          "Finding a sample guide",
                          "Preparing troubleshooting steps",
                        ][stage]
                      }
                      …
                    </span>
                  </div>
                )}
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
              maxLength={2000}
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
                <Sparkles size={14} />A clearer path to a solution
              </span>
              <button
                className="send-button"
                aria-label="Send message"
                disabled={!input.trim() || busy}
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
            Simulated AI · Verify guidance before acting.{" "}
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
      <TicketDetail ticket={demoTicket} onClose={() => setDemoTicket(null)} />
      <Dialog
        open={!!demoArticle}
        title="Sample guide · chat demo"
        onClose={() => setDemoArticle(null)}
      >
        <h2>{demoArticle?.title}</h2>
        <p>
          Browser-only illustrative guide. This is not a pgvector retrieval
          result.
        </p>
        <ol className="article-steps">
          {demoArticle?.steps.map((step) => (
            <li key={step}>
              <p>{step}</p>
            </li>
          ))}
        </ol>
      </Dialog>
      <NewTicketDialog open={newTicket} onClose={() => setNewTicket(false)} />
      <Dialog
        open={resetDialog}
        title="Start a new conversation?"
        onClose={() => setResetDialog(false)}
      >
        <p className="muted">
          The current demo conversation will be cleared. Any tickets you created
          will remain.
        </p>
        <div className="dialog-actions">
          <button
            className="button secondary"
            onClick={() => setResetDialog(false)}
          >
            <X size={15} />
            Cancel
          </button>
          <button
            className="button primary"
            onClick={() => {
              setMessages([]);
              setStage(-1);
              setResetDialog(false);
              textarea.current?.focus();
            }}
          >
            <RotateCcw size={15} />
            Start fresh
          </button>
        </div>
      </Dialog>
      <Dialog
        open={!!diagnostic}
        title="Connection diagnostic preview"
        onClose={() => setDiagnostic(null)}
      >
        <div className="callout">
          <CircleHelp size={20} />
          <strong>This is a simulated workflow</strong>
          <p>No network requests, device checks, or MCP tools are executed.</p>
        </div>
        <ul className="diagnostic-list">
          <li>
            <Check size={17} />
            Sample: internet connection available
          </li>
          <li>
            <Check size={17} />
            Sample: approved gateway reachable
          </li>
          <li>
            <Check size={17} />
            Sample: client version check complete
          </li>
        </ul>
        <p className="muted">
          Real diagnostics will require approved tools and explicit user consent
          during backend integration.
        </p>
        <div className="dialog-actions">
          <button
            className="button primary"
            onClick={() => setDiagnostic(null)}
          >
            Done
          </button>
        </div>
      </Dialog>
    </div>
  );
}
