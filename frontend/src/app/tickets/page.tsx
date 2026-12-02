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
import {
  useBackend,
  useResource,
  DataState,
  DatabaseNote,
  Pagination,
} from "@/components/backend-provider";
import { LiveTicketDetail } from "@/components/live-ticket-detail";
import { queryString } from "@/lib/api/client";
import { ticketView, type Page, type TicketRecord } from "@/lib/api/types";
import { EmptyState, PageHeading, SearchField, Select } from "@/components/ui";
import {
  NewTicketDialog,
  TicketCountBadge,
  TicketTable,
} from "@/components/tickets";
import { categories, type Ticket } from "@/lib/types";

function TicketsContent() {
  const { revision, metrics } = useBackend();
  const [offset, setOffset] = useState(0);
  const params = useSearchParams();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All statuses");
  const [category, setCategory] = useState("All categories");
  const [selected, setSelected] = useState<Ticket | null>(null);
  const [dismissedParam, setDismissedParam] = useState(false);
  const [create, setCreate] = useState(false);
  const resource = useResource<Page<TicketRecord>>(
    `tickets?${queryString({ q: query, status: status === "All statuses" ? undefined : status, category: category === "All categories" ? undefined : category, limit: 20, offset })}`,
    revision,
  );
  const visible = resource.data?.items.map(ticketView) ?? [];
  const deepLinked = !dismissedParam ? params.get("ticket") : null;
  const counts: Record<string, number | undefined> = {
    "All statuses": metrics?.totalTickets,
    Open: metrics?.openTickets,
    "In progress": metrics?.inProgressTickets,
    Resolved: metrics?.resolvedTickets,
    Escalated: metrics?.escalatedTickets,
  };
  const tabs = [
    { name: "All statuses", label: "All tickets", icon: TicketIcon },
    { name: "Open", label: "Open", icon: CircleDot },
    { name: "In progress", label: "In progress", icon: CircleDot },
    { name: "Resolved", label: "Resolved", icon: CircleCheck },
    { name: "Escalated", label: "Escalated", icon: CornerUpRight },
  ];
  function clear() {
    setOffset(0);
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
      <DatabaseNote />
      <section className="panel tickets-panel">
        <div className="ticket-tabs" aria-label="Filter tickets by status">
          {tabs.map(({ name, label, icon: Icon }) => (
            <button
              key={name}
              aria-pressed={status === name}
              onClick={() => {
                setStatus(name);
                setOffset(0);
              }}
              className={status === name ? "selected" : ""}
            >
              <Icon size={15} />
              {label}
              <span>{counts[name] ?? "—"}</span>
            </button>
          ))}
        </div>
        <div className="ticket-filters">
          <SearchField
            label="Search tickets"
            placeholder="Search by ticket, title, or team…"
            value={query}
            onChange={(value) => {
              setQuery(value);
              setOffset(0);
            }}
          />
          <Select
            label="Ticket category"
            options={["All categories", ...categories]}
            value={category}
            onChange={(value) => {
              setCategory(value);
              setOffset(0);
            }}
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
        <DataState {...resource} retry={resource.reload} />
        {resource.data &&
          (visible.length ? (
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
          ))}
        <div className="table-footer">
          <span>
            Showing {visible.length} of {resource.data?.total ?? "—"} tickets
          </span>
          <TicketCountBadge count={visible.length} />
        </div>
        {resource.data && (
          <Pagination {...resource.data} onChange={setOffset} />
        )}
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
      <LiveTicketDetail
        id={selected?.id ?? deepLinked}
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
