"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Users,
  Tag,
  Plus,
  Ticket as TicketIcon,
} from "lucide-react";
import {
  categories,
  type Category,
  type Priority,
  type Ticket,
} from "@/lib/types";
import { useDemo } from "./demo-provider";
import { Badge, Dialog, StatusBadge, shortDate } from "./ui";
import { request, ApiError } from "@/lib/api/client";
import { useBackend } from "./backend-provider";

export function TicketTable({
  tickets,
  onSelect,
}: {
  tickets: Ticket[];
  onSelect: (ticket: Ticket) => void;
}) {
  const { preferences } = useDemo();
  return (
    <div className="table-scroll">
      <table
        className={`ticket-table ${preferences.compactTables ? "compact" : ""}`}
      >
        <thead>
          <tr>
            <th scope="col">Ticket</th>
            <th scope="col">Status</th>
            <th scope="col">Priority</th>
            <th scope="col">Category</th>
            <th scope="col">Created</th>
            <th scope="col">Assigned team</th>
          </tr>
        </thead>
        <tbody>
          {tickets.map((ticket) => (
            <tr key={ticket.id}>
              <td>
                <button
                  className="ticket-title"
                  onClick={() => onSelect(ticket)}
                >
                  <span>{ticket.id}</span>
                  <strong>{ticket.title}</strong>
                </button>
              </td>
              <td>
                <StatusBadge status={ticket.status} />
              </td>
              <td>
                <span
                  className={`priority priority-${ticket.priority.toLowerCase()}`}
                >
                  <span />
                  {ticket.priority}
                </span>
              </td>
              <td>{ticket.category}</td>
              <td>{shortDate(ticket.createdAt)}</td>
              <td>
                <span className="team-cell">
                  <Users size={14} />
                  {ticket.team}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function TicketDetail({
  ticket,
  onClose,
}: {
  ticket: Ticket | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={!!ticket}
      onClose={onClose}
      title={ticket?.id ?? "Ticket details"}
      wide
    >
      {ticket && (
        <>
          <div className="detail-title">
            <h2>{ticket.title}</h2>
            <StatusBadge status={ticket.status} />
          </div>
          <p className="detail-description">{ticket.description}</p>
          <div className="detail-grid">
            <div>
              <Tag size={16} />
              <span>
                Category<strong>{ticket.category}</strong>
              </span>
            </div>
            <div>
              <TicketIcon size={16} />
              <span>
                Priority<strong>{ticket.priority}</strong>
              </span>
            </div>
            <div>
              <Users size={16} />
              <span>
                Assigned team<strong>{ticket.team}</strong>
              </span>
            </div>
            <div>
              <CalendarDays size={16} />
              <span>
                Created
                <strong>
                  {new Date(ticket.createdAt).toLocaleString("en-US", {
                    timeZone: "UTC",
                  })}{" "}
                  UTC
                </strong>
              </span>
            </div>
          </div>
          <div className="callout">
            <strong>
              {ticket.origin === "database"
                ? "Stored in PostgreSQL"
                : ticket.origin === "demo"
                  ? "Created in this browser"
                  : "Sample ticket"}
            </strong>
            <p>
              This local capstone record does not notify an IT team. Database
              tickets persist on the server; chat demo tickets stay in this
              browser.
            </p>
          </div>
          <div className="dialog-actions">
            <Link className="button secondary" href="/chat" onClick={onClose}>
              Ask AI Support
            </Link>
            <button className="button primary" onClick={onClose}>
              Done
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
export function NewTicketDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { refresh } = useBackend();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<Category>("VPN");
  const [priority, setPriority] = useState<Priority>("Medium");
  return (
    <Dialog open={open} onClose={onClose} title="Create a support ticket">
      <p className="muted">
        Tell us what’s happening. This saves a ticket in PostgreSQL under the
        configured demo user.
      </p>
      <form
        className="ticket-form"
        onSubmit={async (event) => {
          event.preventDefault();
          if (pending) return;
          setPending(true);
          setError(null);
          try {
            await request("tickets", {
              method: "POST",
              body: JSON.stringify({
                title: title.trim(),
                description: description.trim(),
                category,
                priority,
              }),
            });
            refresh();
            setTitle("");
            setDescription("");
            onClose();
          } catch (cause) {
            setError(
              cause instanceof ApiError
                ? `${cause.message}${Object.keys(cause.fields).length ? ": " + Object.keys(cause.fields).join(", ") : ""}`
                : "Could not save ticket. Refresh tickets before retrying.",
            );
          } finally {
            setPending(false);
          }
        }}
      >
        {error && (
          <p className="callout" role="alert">
            {error}
          </p>
        )}
        <fieldset disabled={pending} className="ticket-fields">
          <label>
            Issue title
            <input
              required
              maxLength={120}
              minLength={3}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. VPN keeps disconnecting"
            />
          </label>
          <div className="form-row">
            <label>
              Category
              <select
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as Category)
                }
              >
                {categories.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              Priority
              <select
                value={priority}
                onChange={(event) =>
                  setPriority(event.target.value as Priority)
                }
              >
                {["Low", "Medium", "High", "Urgent"].map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Description
            <textarea
              required
              minLength={5}
              maxLength={5000}
              rows={4}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What were you trying to do? Include any error messages."
            />
          </label>
          <p className="muted text-sm">
            Do not include passwords, MFA codes, or sensitive company
            information.
          </p>
          <div className="dialog-actions">
            <button
              type="button"
              className="button secondary"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              className="button primary"
              disabled={
                pending ||
                title.trim().length < 3 ||
                description.trim().length < 5
              }
            >
              <Plus size={16} />
              {pending ? "Saving…" : "Create ticket"}
            </button>
          </div>
        </fieldset>
      </form>
    </Dialog>
  );
}
export function TicketCountBadge({ count }: { count: number }) {
  return <Badge>{count} tickets</Badge>;
}
