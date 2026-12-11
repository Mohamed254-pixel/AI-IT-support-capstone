"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  LayoutDashboard,
  MessagesSquare,
  Ticket,
  BookOpen,
  Activity,
  Settings2,
  ChevronDown,
  Search,
  Bell,
  Menu,
  X,
  CircleHelp,
  Sparkles,
  Command,
  Check,
} from "lucide-react";
import { useDemo } from "./demo-provider";
import { Badge, Dialog, LogoMark } from "./ui";
import { useBackend } from "./backend-provider";
import { activity } from "@/data/mock-data";

const links = [
  { href: "/", title: "Overview", icon: LayoutDashboard },
  { href: "/chat", title: "AI Support", icon: MessagesSquare },
  { href: "/tickets", title: "Tickets", icon: Ticket },
  { href: "/knowledge", title: "Knowledge base", icon: BookOpen },
  { href: "/status", title: "System status", icon: Activity },
];

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { preferences } = useDemo();
  const { metrics } = useBackend();
  const [mobile, setMobile] = useState(false);
  const [notifications, setNotifications] = useState(false);
  const [read, setRead] = useState(false);
  const [help, setHelp] = useState(false);
  const [workspace, setWorkspace] = useState(false);
  const [query, setQuery] = useState("");
  const active = links.find((link) => link.href === path)?.title ?? "Settings";
  const initials =
    preferences.displayName
      .trim()
      .split(/\s+/)
      .map((part) => part[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "AM";
  const sidebar = (
    <>
      <Link className="brand" href="/" onClick={() => setMobile(false)}>
        <LogoMark />
        <span>
          resolve<span className="brand-period">.</span>
        </span>
      </Link>
      <div className="workspace-wrap">
        <button
          className="workspace-button"
          onClick={() => setWorkspace(!workspace)}
          aria-expanded={workspace}
        >
          <span className="workspace-avatar">W</span>
          <span>
            Workspace<span>Capstone team</span>
          </span>
          <ChevronDown size={14} />
        </button>
        {workspace && (
          <div className="workspace-popover">
            <strong>
              Capstone workspace <Check size={14} />
            </strong>
            <p>
              One demo workspace. Team switching will be available with real
              authentication.
            </p>
          </div>
        )}
      </div>
      <p className="nav-label">WORKSPACE</p>
      <nav aria-label="Main navigation">
        {links.map(({ href, title, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={path === href ? "page" : undefined}
            className={`nav-item ${path === href ? "active" : ""}`}
            onClick={() => setMobile(false)}
          >
            <Icon size={18} />
            <span>{title}</span>
            {href === "/chat" && <span className="nav-ai">AI</span>}
            {href === "/tickets" && (
              <span className="nav-count">{metrics?.openTickets ?? "—"}</span>
            )}
          </Link>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-assistant">
          <span className="sidebar-spark">
            <Sparkles size={18} />
          </span>
          <h3>A little help. A lot faster.</h3>
          <p>Your IT questions, answered in one conversation.</p>
          <Link href="/chat" onClick={() => setMobile(false)}>
            Start a conversation <MessagesSquare size={15} />
          </Link>
        </div>
        <Link
          className={`nav-item ${path === "/settings" ? "active" : ""}`}
          href="/settings"
          onClick={() => setMobile(false)}
        >
          <Settings2 size={18} />
          Settings
        </Link>
        <button
          className="nav-item"
          onClick={() => {
            setHelp(true);
            setMobile(false);
          }}
        >
          <CircleHelp size={18} />
          Help & resources
        </button>
        <Link
          className="profile"
          href="/settings"
          onClick={() => setMobile(false)}
        >
          <span className="avatar">{initials}</span>
          <span>
            <strong>{preferences.displayName}</strong>
            <small>Employee · Demo account</small>
          </span>
          <ChevronDown size={14} />
        </Link>
      </div>
    </>
  );
  return (
    <div className="app-layout">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <aside className="sidebar">{sidebar}</aside>
      <Dialog title="Navigation" open={mobile} onClose={() => setMobile(false)}>
        <div className="mobile-sidebar">{sidebar}</div>
      </Dialog>
      <div className="app-main">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button mobile-menu"
              aria-label="Open navigation"
              onClick={() => setMobile(true)}
            >
              <Menu size={21} />
            </button>
            <span className="breadcrumb-workspace">Workspace</span>
            <span className="breadcrumb-divider">/</span>
            <strong>{active}</strong>
          </div>
          <div className="topbar-actions">
            <form
              className="global-search"
              onSubmit={(event) => {
                event.preventDefault();
                router.push(`/knowledge?q=${encodeURIComponent(query)}`);
                setQuery("");
              }}
            >
              <Search size={15} />
              <input
                aria-label="Search knowledge base"
                placeholder="Search knowledge…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <span>
                <Command size={11} />
              </span>
            </form>
            <Badge tone="blue">Demo workspace</Badge>
            <div className="notification-wrap">
              <button
                className="icon-button notification-button"
                onClick={() => setNotifications(!notifications)}
                aria-label="Notifications"
                aria-expanded={notifications}
              >
                <Bell size={19} />
                {!read && preferences.notifications && <span />}
              </button>
              {notifications && (
                <div className="notifications">
                  <div className="notification-heading">
                    <strong>Sample activity · simulated</strong>
                    <button
                      className="icon-button"
                      aria-label="Close notifications"
                      onClick={() => setNotifications(false)}
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <p className="muted text-sm">
                    Sample workspace notifications
                  </p>
                  {activity.map((item) => (
                    <Link
                      href="/tickets"
                      onClick={() => setNotifications(false)}
                      key={item.id}
                    >
                      <strong>{item.title}</strong>
                      <small>{item.time} · Sample</small>
                    </Link>
                  ))}
                  <button
                    className="text-button"
                    onClick={() => {
                      setRead(true);
                      setNotifications(false);
                    }}
                  >
                    Mark all as read
                  </button>
                </div>
              )}
            </div>
            <Link
              className="avatar avatar-small"
              href="/settings"
              aria-label="Your settings"
            >
              {initials}
            </Link>
          </div>
        </header>
        <main
          id="main-content"
          className={
            path === "/chat" ? "main-content chat-main" : "main-content"
          }
        >
          {children}
        </main>
        <footer className="app-footer">
          <span>Resolve · IT support, simplified.</span>
          <span>
            University capstone <span>·</span> Demo environment
          </span>
        </footer>
      </div>
      <Dialog
        open={help}
        title="A better place to get unstuck"
        onClose={() => setHelp(false)}
      >
        <p className="muted">
          Explore the interactive capstone prototype. No real accounts, devices,
          or company systems are connected.
        </p>
        <div className="help-links">
          <Link href="/chat" onClick={() => setHelp(false)}>
            <MessagesSquare />
            Ask AI Support<span>Try a VPN or email question</span>
          </Link>
          <Link href="/knowledge" onClick={() => setHelp(false)}>
            <BookOpen />
            Browse the knowledge base
            <span>Search PostgreSQL knowledge guides</span>
          </Link>
          <Link href="/tickets" onClick={() => setHelp(false)}>
            <Ticket />
            Manage support tickets
            <span>Persisted through FastAPI and PostgreSQL</span>
          </Link>
        </div>
        <p className="muted text-sm">
          Connected chat history stays on its page; preferences stay in this
          browser. Ticket changes persist in PostgreSQL.
        </p>
      </Dialog>
    </div>
  );
}
