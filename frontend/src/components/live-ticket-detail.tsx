"use client";
import { useState } from "react";
import { request } from "@/lib/api/client";
import { ticketView, type TicketDetailRecord } from "@/lib/api/types";
import {
  categories,
  type Category,
  type Priority,
  type TicketStatus,
} from "@/lib/types";
import { useBackend, useResource, DataState } from "./backend-provider";
import { Dialog, StatusBadge } from "./ui";
export function LiveTicketDetail({
  id,
  onClose,
}: {
  id: string | null;
  onClose: () => void;
}) {
  const { revision, refresh } = useBackend();
  const resource = useResource<TicketDetailRecord>(
    id ? `tickets/${encodeURIComponent(id)}` : null,
    revision,
  );
  return (
    <Dialog open={!!id} title={id ?? "Ticket details"} onClose={onClose} wide>
      <DataState {...resource} retry={resource.reload} />
      {resource.data && (
        <TicketEditor
          key={resource.data.id + resource.data.updatedAt}
          ticket={resource.data}
          refresh={refresh}
        />
      )}
    </Dialog>
  );
}
function TicketEditor({
  ticket,
  refresh,
}: {
  ticket: TicketDetailRecord;
  refresh: () => void;
}) {
  const view = ticketView(ticket);
  const [title, setTitle] = useState(view.title);
  const [description, setDescription] = useState(view.description);
  const [status, setStatus] = useState<TicketStatus>(view.status);
  const [category, setCategory] = useState<Category>(view.category);
  const [priority, setPriority] = useState<Priority>(view.priority);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  return (
    <>
      <div className="detail-title">
        <h2>{view.title}</h2>
        <StatusBadge status={view.status} />
      </div>
      <p className="muted">
        Stored in PostgreSQL ·{" "}
        {ticket.synthetic ? "Synthetic capstone record" : "Local record"} ·
        Assigned team: {ticket.team}
      </p>
      <p className="text-sm muted">
        Updated {new Date(ticket.updatedAt).toLocaleString()} · No IT
        notification is sent.
      </p>
      <form
        className="ticket-form"
        onSubmit={async (event) => {
          event.preventDefault();
          if (pending) return;
          setPending(true);
          setError("");
          setSaved(false);
          try {
            await request(`tickets/${encodeURIComponent(ticket.id)}`, {
              method: "PATCH",
              body: JSON.stringify({
                title: title.trim(),
                description: description.trim(),
                status,
                category,
                priority,
              }),
            });
            setSaved(true);
            refresh();
          } catch (cause) {
            setError((cause as Error).message);
          } finally {
            setPending(false);
          }
        }}
      >
        <fieldset className="ticket-fields" disabled={pending}>
          <label>
            Issue title
            <input
              required
              minLength={3}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label>
            Description
            <textarea
              required
              minLength={5}
              maxLength={5000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <div className="form-row">
            <label>
              Status
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TicketStatus)}
              >
                {["Open", "In progress", "Resolved", "Escalated"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Priority
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
              >
                {["Low", "Medium", "High", "Urgent"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Category
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as Category)}
            >
              {categories.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <button
            className="button primary"
            disabled={
              pending ||
              title.trim().length < 3 ||
              description.trim().length < 5
            }
          >
            {pending ? "Saving…" : "Save changes"}
          </button>
        </fieldset>
        {error && (
          <p className="callout" role="alert">
            {error}
          </p>
        )}
        {saved && <p role="status">Changes saved.</p>}
      </form>
      <h3>Ticket history</h3>
      <ol className="article-steps">
        {ticket.events.map((event) => (
          <li key={event.id}>
            <p>
              {event.eventType}:{" "}
              {event.previousStatus ? `${event.previousStatus} → ` : ""}
              {event.newStatus}
              <br />
              <small>{new Date(event.timestamp).toLocaleString()}</small>
            </p>
          </li>
        ))}
      </ol>
    </>
  );
}
