"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Plus,
  Ticket as TicketIcon,
  X,
  CircleDot,
  CircleCheck,
  CornerUpRight,
} from "lucide-react";
import { useDemo } from "@/components/demo-provider";
import {
  DemoNote,
  EmptyState,
  PageHeading,
  SearchField,
  Select,
} from "@/components/ui";
import {
  NewTicketDialog,
  TicketCountBadge,
  TicketDetail,
  TicketTable,
} from "@/components/tickets";
import { filterTickets } from "@/lib/demo-api";
import { categories, type Ticket } from "@/lib/types";

function TicketsContent() {
  const { tickets } = useDemo();
  const params = useSearchParams();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All statuses");
  const [category, setCategory] = useState("All categories");
  const [selected, setSelected] = useState<Ticket | null>(null);
  const [dismissedParam, setDismissedParam] = useState(false);
  const [create, setCreate] = useState(false);
  const visible = filterTickets(tickets, query, status, category);
  const deepLinked = !dismissedParam
    ? (tickets.find((ticket) => ticket.id === params.get("ticket")) ?? null)
    : null;
  const tabs = [
    { name: "All statuses", label: "All tickets", icon: TicketIcon },
    { name: "Open", label: "Open", icon: CircleDot },
    { name: "In progress", label: "In progress", icon: CircleDot },
    { name: "Resolved", label: "Resolved", icon: CircleCheck },
    { name: "Escalated", label: "Escalated", icon: CornerUpRight },
  ];
  function clear() {
    setQuery("");
    setStatus("All statuses");
    setCategory("All categories");
  }
  return (
    <>
      <PageHeading
        eyebrow="KEEP WORK MOVING"
        title="Tickets"
        description="Every request, one clear place. Track progress from reported to resolved."
        action={
          <button className="button primary" onClick={() => setCreate(true)}>
            <Plus size={17} />
            New ticket
          </button>
        }
      />
      <DemoNote>
        Sample tickets and browser-local requests · No real support requests are
        submitted.
      </DemoNote>
      <section className="panel tickets-panel">
        <div className="ticket-tabs" aria-label="Filter tickets by status">
          {tabs.map(({ name, label, icon: Icon }) => (
            <button
              key={name}
              aria-pressed={status === name}
              onClick={() => setStatus(name)}
              className={status === name ? "selected" : ""}
            >
              <Icon size={15} />
              {label}
              <span>
                {name === "All statuses"
                  ? tickets.length
                  : tickets.filter((ticket) => ticket.status === name).length}
              </span>
            </button>
          ))}
        </div>
        <div className="ticket-filters">
          <SearchField
            label="Search tickets"
            placeholder="Search by ticket, title, or team…"
            value={query}
            onChange={setQuery}
          />
          <Select
            label="Ticket category"
            options={["All categories", ...categories]}
            value={category}
            onChange={setCategory}
          />
          {(query ||
            category !== "All categories" ||
            status !== "All statuses") && (
            <button className="text-button" onClick={clear}>
              <X size={14} />
              Clear filters
            </button>
          )}
        </div>
        {visible.length ? (
          <TicketTable tickets={visible} onSelect={setSelected} />
        ) : (
          <EmptyState
            title="No tickets found"
            description="Try a different search or clear your filters."
            action={
              <button className="button secondary" onClick={clear}>
                Clear filters
              </button>
            }
          />
        )}
        <div className="table-footer">
          <span>
            Showing {visible.length} of {tickets.length} tickets
          </span>
          <TicketCountBadge count={visible.length} />
        </div>
      </section>
      <div className="ticket-help">
        <span className="soft-icon">
          <TicketIcon size={20} />
        </span>
        <div>
          <h3>A little detail goes a long way.</h3>
          <p>
            Include the app or device, what happened, and any error message.
            Leave out sensitive information.
          </p>
        </div>
      </div>
      <NewTicketDialog open={create} onClose={() => setCreate(false)} />
      <TicketDetail
        ticket={selected ?? deepLinked}
        onClose={() => {
          setSelected(null);
          setDismissedParam(true);
        }}
      />
    </>
  );
}
function TicketsQuery() {
  const params = useSearchParams();
  return <TicketsContent key={params.toString()} />;
}
export default function TicketsPage() {
  return (
    <Suspense fallback={<p className="muted">Loading ticket workspace…</p>}>
      <TicketsQuery />
    </Suspense>
  );
}
