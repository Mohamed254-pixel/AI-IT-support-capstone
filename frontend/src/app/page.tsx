"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Ticket as TicketIcon,
  CircleDot,
  CircleCheck,
  CornerUpRight,
  Sparkles,
  Plus,
  Clock3,
  Check,
  Zap,
  MessagesSquare,
  CalendarDays,
  Wifi,
  ShieldCheck,
  Mail,
  KeyRound,
  Download,
} from "lucide-react";
import { useDemo } from "@/components/demo-provider";
import { Badge, LogoMark, PageHeading } from "@/components/ui";
import { NewTicketDialog, TicketTable } from "@/components/tickets";
import { activity, weeklyTrend } from "@/data/mock-data";
import {
  useBackend,
  useResource,
  DataState,
  DatabaseNote,
} from "@/components/backend-provider";
import { LiveTicketDetail } from "@/components/live-ticket-detail";
import {
  ticketView,
  type Metrics,
  type Page,
  type TicketRecord,
} from "@/lib/api/types";
import type { Ticket } from "@/lib/types";

export default function Overview() {
  const { preferences } = useDemo();
  const { revision } = useBackend();
  const metrics = useResource<Metrics>("dashboard/metrics", revision);
  const recent = useResource<Page<TicketRecord>>(
    "tickets?limit=4&offset=0",
    revision,
  );
  const tickets = recent.data?.items.map(ticketView) ?? [];
  const [newTicket, setNewTicket] = useState(false);
  const [selected, setSelected] = useState<Ticket | null>(null);
  const [period, setPeriod] = useState("Last 7 days");
  const stats = [
    {
      title: "Total tickets",
      value: metrics.data?.totalTickets,
      icon: TicketIcon,
      text: "All persisted workspace tickets",
      tone: "blue",
    },
    {
      title: "Open tickets",
      value: metrics.data
        ? metrics.data.openTickets + metrics.data.inProgressTickets
        : undefined,
      icon: CircleDot,
      text: "Includes tickets in progress",
      tone: "amber",
    },
    {
      title: "Resolved tickets",
      value: metrics.data?.resolvedTickets,
      icon: CircleCheck,
      text: "Issues marked as resolved",
      tone: "green",
    },
    {
      title: "Escalated tickets",
      value: metrics.data?.escalatedTickets,
      icon: CornerUpRight,
      text: "Marked for specialist review; no notification",
      tone: "purple",
    },
  ];
  const trend =
    period === "Previous 7 days"
      ? weeklyTrend.map((point) => ({
          ...point,
          tickets: point.tickets - 5,
          resolved: point.resolved - 4,
        }))
      : weeklyTrend;
  function exportTickets() {
    const blob = new Blob([JSON.stringify(tickets, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "resolve-recent-tickets.json";
    anchor.click();
    URL.revokeObjectURL(url);
  }
  return (
    <>
      <PageHeading
        eyebrow="YOUR SUPPORT WORKSPACE"
        title={`Good morning, ${preferences.displayName.split(" ")[0] || "Alex"}`}
        description="A clearer view of your IT support. A faster way to move forward."
        action={
          <>
            <button
              className="button secondary"
              onClick={exportTickets}
              disabled={!recent.data}
            >
              <Download size={16} />
              Export recent tickets
            </button>
            <button
              className="button primary"
              onClick={() => setNewTicket(true)}
            >
              <Plus size={17} />
              New ticket
            </button>
          </>
        }
      />
      <DatabaseNote />
      <DataState {...metrics} retry={metrics.reload} />
      <section className="welcome-banner">
        <div className="welcome-copy">
          <Badge tone="blue">
            <Sparkles size={12} />
            YOUR FIRST STOP FOR IT HELP
          </Badge>
          <h2>
            Less troubleshooting.
            <br />
            More getting things done.
          </h2>
          <p>
            Get guided answers, find the right resources, and get back to your
            day.
          </p>
          <Link href="/chat" className="button primary">
            <Sparkles size={16} />
            Ask AI Support
          </Link>
          <span className="welcome-footnote">
            Four specialized agents. One simple conversation.{" "}
            <span>Connected LangGraph · actions pending</span>
          </span>
        </div>
        <div className="banner-visual" aria-hidden="true">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="floating-icon icon-wifi">
            <Wifi size={23} />
          </div>
          <div className="floating-icon icon-mail">
            <Mail size={22} />
          </div>
          <div className="floating-icon icon-key">
            <KeyRound size={20} />
          </div>
          <div className="visual-core">
            <LogoMark />
            <span>Always here to help</span>
          </div>
          <div className="visual-status">
            <span />
            <span>Let’s get you back on track</span>
            <Sparkles size={14} />
          </div>
        </div>
      </section>
      <section className="stats-grid" aria-label="Database ticket statistics">
        {stats.map(({ title, value, icon: Icon, text, tone }) => (
          <div className="stat-card" key={title}>
            <div className="stat-top">
              <span>{title}</span>
              <span className={`stat-icon ${tone}`}>
                <Icon size={17} />
              </span>
            </div>
            <strong className="stat-value">
              {value === undefined ? "—" : value.toString().padStart(2, "0")}
            </strong>
            <p>{text}</p>
          </div>
        ))}
      </section>
      <div className="dashboard-charts">
        <section className="panel trend-panel">
          <div className="panel-heading">
            <div>
              <h2>Ticket activity</h2>
              <p>Illustrative weekly volume · separate sample dataset</p>
            </div>
            <label className="period-select">
              <CalendarDays size={14} />
              <select
                aria-label="Ticket activity period"
                value={period}
                onChange={(event) => setPeriod(event.target.value)}
              >
                <option>Last 7 days</option>
                <option>Previous 7 days</option>
              </select>
            </label>
          </div>
          <div className="chart-legend">
            <span>
              <i className="legend-blue" />
              Tickets created
            </span>
            <span>
              <i className="legend-light" />
              Tickets resolved
            </span>
          </div>
          <div
            className="bar-chart"
            role="img"
            aria-label={`${period} sample activity: ${trend.map((p) => `${p.day}, ${p.tickets} created, ${p.resolved} resolved`).join("; ")}`}
          >
            <div className="chart-y">
              <span>50</span>
              <span>40</span>
              <span>30</span>
              <span>20</span>
              <span>10</span>
              <span>0</span>
            </div>
            <div className="chart-plot">
              <div className="chart-grid-lines">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <span key={i} />
                ))}
              </div>
              <div className="bar-groups">
                {trend.map((point) => (
                  <div className="bar-group" key={point.day}>
                    <div className="bars">
                      <div
                        className="chart-bar created"
                        style={{ height: `${point.tickets * 2}%` }}
                        title={`${point.day}: ${point.tickets} created`}
                      />
                      <div
                        className="chart-bar resolved"
                        style={{ height: `${point.resolved * 2}%` }}
                        title={`${point.day}: ${point.resolved} resolved`}
                      />
                    </div>
                    <span>{point.day}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
        <section className="panel ai-performance">
          <div className="panel-heading">
            <div>
              <h2>AI support performance</h2>
              <p>Illustrative metrics · simulated</p>
            </div>
            <span className="soft-icon">
              <Sparkles size={17} />
            </span>
          </div>
          <div className="performance-score">
            <div className="score-ring">
              <svg viewBox="0 0 120 120" aria-hidden="true">
                <circle cx="60" cy="60" r="50" />
                <circle cx="60" cy="60" r="50" />
              </svg>
              <strong>
                84<span>%</span>
              </strong>
            </div>
            <div>
              <h3>AI resolution rate</h3>
              <p>
                A little guidance.
                <br />A big difference.
              </p>
              <Badge tone="green">Sample target metric</Badge>
            </div>
          </div>
          <div className="performance-bottom">
            <div>
              <Clock3 size={15} />
              <span>
                Avg. response<strong>2.4 sec</strong>
              </span>
            </div>
            <div>
              <ShieldCheck size={15} />
              <span>
                Satisfaction
                <strong>
                  4.8 <small>/ 5</small>
                </strong>
              </span>
            </div>
          </div>
        </section>
      </div>
      <section className="panel recent-tickets">
        <div className="panel-heading">
          <div>
            <h2>
              Recent tickets <Badge>{metrics.data?.totalTickets ?? "—"}</Badge>
            </h2>
            <p>Stay on top of the requests that matter.</p>
          </div>
          <Link className="text-button" href="/tickets">
            View all tickets
          </Link>
        </div>
        <DataState {...recent} retry={recent.reload} />
        {recent.data &&
          (tickets.length ? (
            <TicketTable tickets={tickets} onSelect={setSelected} />
          ) : (
            <p className="callout">
              No tickets yet. Create your first request.
            </p>
          ))}
      </section>
      <div className="dashboard-lower">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Recent activity</h2>
              <p>A snapshot of your sample workspace.</p>
            </div>
            <Badge>Sample</Badge>
          </div>
          <div className="activity-list">
            {activity.map((item) => (
              <Link href="/tickets" className="activity-item" key={item.id}>
                <span className={`activity-icon ${item.kind}`}>
                  {item.kind === "resolved" ? (
                    <Check size={15} />
                  ) : item.kind === "escalated" ? (
                    <CornerUpRight size={15} />
                  ) : (
                    <TicketIcon size={15} />
                  )}
                </span>
                <span>
                  <strong>{item.title}</strong>
                  <small>{item.detail}</small>
                </span>
                <time>{item.time}</time>
              </Link>
            ))}
          </div>
        </section>
        <section className="panel common-issues">
          <div className="panel-heading">
            <div>
              <h2>Common IT problems</h2>
              <p>Based on the latest four database tickets only.</p>
            </div>
            <Zap size={18} className="muted" />
          </div>
          <div className="issue-bars">
            {["VPN", "Email", "Password", "Wi-Fi"].map((category) => {
              const count = tickets.filter(
                (t) => t.category === category,
              ).length;
              return (
                <Link
                  key={category}
                  href={`/knowledge?q=${encodeURIComponent(category)}`}
                >
                  <span>
                    {category}
                    <strong>{count} tickets</strong>
                  </span>
                  <span className="issue-track">
                    <span
                      style={{
                        width: `${Math.max(5, (count / Math.max(1, tickets.length)) * 100)}%`,
                      }}
                    />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
      <div className="overview-bottom">
        <MessagesSquare size={15} />
        <span>Good support starts with a conversation.</span>
        <Link href="/chat">Let’s solve something</Link>
      </div>
      <NewTicketDialog open={newTicket} onClose={() => setNewTicket(false)} />
      <LiveTicketDetail
        id={selected?.id ?? null}
        onClose={() => setSelected(null)}
      />
    </>
  );
}
