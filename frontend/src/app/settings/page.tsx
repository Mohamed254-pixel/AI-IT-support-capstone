"use client";

import { useState } from "react";
import {
  Bell,
  PanelRight,
  ListFilter,
  ShieldCheck,
  RotateCcw,
  Save,
  UserRound,
  FlaskConical,
} from "lucide-react";
import { useDemo } from "@/components/demo-provider";
import { Badge, DemoNote, Dialog, PageHeading } from "@/components/ui";
import type { Preferences } from "@/lib/types";

function SettingsForm({ initial }: { initial: Preferences }) {
  const { savePreferences, reset } = useDemo();
  const [form, setForm] = useState(initial);
  const [confirm, setConfirm] = useState(false);
  const toggles = [
    {
      key: "notifications" as const,
      title: "Notification indicator",
      description: "Show an unread indicator for sample workspace activity.",
      icon: Bell,
    },
    {
      key: "showAgents" as const,
      title: "Agent activity panel",
      description:
        "Show the backend agent trace alongside your chat on desktop.",
      icon: PanelRight,
    },
    {
      key: "compactTables" as const,
      title: "Compact ticket tables",
      description: "Fit more ticket information into your workspace.",
      icon: ListFilter,
    },
  ];
  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          savePreferences({ ...form, displayName: form.displayName.trim() });
        }}
      >
        <section className="panel settings-panel">
          <div className="panel-heading">
            <div>
              <h2>
                <UserRound size={18} />
                Demo profile
              </h2>
              <p>Make this workspace feel like yours.</p>
            </div>
            <Badge>Local only</Badge>
          </div>
          <div className="settings-body">
            <div className="profile-preview">
              <span className="avatar">
                {form.displayName
                  .trim()
                  .split(/\s+/)
                  .map((word) => word[0])
                  .slice(0, 2)
                  .join("")
                  .toUpperCase() || "AM"}
              </span>
              <div>
                <strong>{form.displayName || "Demo employee"}</strong>
                <span>Employee · Capstone workspace</span>
              </div>
            </div>
            <div className="form-row">
              <label>
                Display name
                <input
                  required
                  maxLength={60}
                  pattern=".*\S.*"
                  value={form.displayName}
                  onChange={(event) =>
                    setForm({ ...form, displayName: event.target.value })
                  }
                />
              </label>
              <label>
                Demo email address
                <input
                  required
                  type="email"
                  maxLength={120}
                  value={form.email}
                  onChange={(event) =>
                    setForm({ ...form, email: event.target.value })
                  }
                />
              </label>
            </div>
            <p className="muted text-sm">
              Use fictional details. This profile does not create or
              authenticate an account.
            </p>
          </div>
        </section>
        <section className="panel settings-panel">
          <div className="panel-heading">
            <div>
              <h2>Workspace preferences</h2>
              <p>Small adjustments for a better daily experience.</p>
            </div>
          </div>
          <div className="preference-list">
            {toggles.map(({ key, title, description, icon: Icon }) => (
              <label className="preference-row" key={key}>
                <Icon size={19} />
                <span>
                  <strong>{title}</strong>
                  <small>{description}</small>
                </span>
                <input
                  className="toggle"
                  type="checkbox"
                  checked={form[key]}
                  onChange={(event) =>
                    setForm({ ...form, [key]: event.target.checked })
                  }
                />
              </label>
            ))}
          </div>
        </section>
        <div className="settings-save">
          <p>Preferences are stored in this browser.</p>
          <button
            className="button primary"
            disabled={!form.displayName.trim()}
          >
            <Save size={16} />
            Save preferences
          </button>
        </div>
      </form>
      <section className="panel settings-panel demo-config">
        <div className="panel-heading">
          <div>
            <h2>
              <FlaskConical size={18} />
              Demo configuration
            </h2>
            <p>A safe space to explore the support experience.</p>
          </div>
          <Badge tone="blue">Demo mode</Badge>
        </div>
        <div className="settings-body">
          <div className="config-row">
            <span>AI responses</span>
            <strong>Retrieved evidence by default</strong>
          </div>
          <div className="config-row">
            <span>Agent orchestration</span>
            <strong>LangGraph trace · demo mode available</strong>
          </div>
          <div className="config-row">
            <span>Data persistence</span>
            <strong>Tickets in PostgreSQL; preferences in this browser</strong>
          </div>
          <div className="config-row">
            <span>Backend connection</span>
            <strong>
              FastAPI via server adapter · see data pages for errors
            </strong>
          </div>
          <div className="callout">
            <ShieldCheck size={18} />
            <strong>No real system access</strong>
            <p>
              This prototype cannot reset accounts, install software, or access
              company services. Do not enter sensitive information.
            </p>
          </div>
          <div className="reset-row">
            <div>
              <strong>Start with a clean workspace</strong>
              <p>
                Reset browser-only chat demos and preferences. PostgreSQL
                tickets are preserved.
              </p>
            </div>
            <button
              type="button"
              className="button danger"
              onClick={() => setConfirm(true)}
            >
              <RotateCcw size={15} />
              Reset demo
            </button>
          </div>
        </div>
      </section>
      <Dialog
        open={confirm}
        title="Reset this demo workspace?"
        onClose={() => setConfirm(false)}
      >
        <p className="muted">
          Your browser-only demo tickets, chat messages, and saved preferences
          will be reset. Tickets stored in PostgreSQL will remain. This local
          reset cannot be undone.
        </p>
        <div className="dialog-actions">
          <button
            className="button secondary"
            onClick={() => setConfirm(false)}
          >
            Keep my data
          </button>
          <button
            className="button danger"
            onClick={() => {
              reset();
              setForm({
                displayName: "Alex Morgan",
                email: "alex.morgan@example.com",
                notifications: true,
                showAgents: true,
                compactTables: false,
              });
              setConfirm(false);
            }}
          >
            Reset demo data
          </button>
        </div>
      </Dialog>
    </>
  );
}
export default function SettingsPage() {
  const { preferences, hydrated } = useDemo();
  return (
    <>
      <PageHeading
        eyebrow="MAKE YOURSELF AT HOME"
        title="Settings"
        description="Your preferences, your workspace. A few small things to make support feel simpler."
      />
      <DemoNote>
        Local capstone without authentication. External answer generation is
        optional and disabled for local verification.
      </DemoNote>
      <div className="settings-layout">
        {hydrated ? (
          <SettingsForm initial={preferences} />
        ) : (
          <p className="muted">Loading your local preferences…</p>
        )}
      </div>
    </>
  );
}
