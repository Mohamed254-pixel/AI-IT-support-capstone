import type { Article, Preferences, ServiceHealth, Ticket } from "@/lib/types";

export const defaultPreferences: Preferences = {
  displayName: "Alex Morgan",
  email: "alex.morgan@example.com",
  notifications: true,
  showAgents: true,
  compactTables: false,
};

export const sampleTickets: Ticket[] = [
  {
    id: "IT-1048",
    title: "VPN disconnects during video calls",
    description:
      "The remote connection drops every 10–15 minutes while using the company VPN.",
    category: "VPN",
    priority: "High",
    status: "In progress",
    createdAt: "2026-11-30T09:42:00Z",
    team: "Network Operations",
    origin: "sample",
  },
  {
    id: "IT-1047",
    title: "Unable to sign in to Outlook",
    description:
      "Outlook keeps asking for credentials after a recent password update.",
    category: "Email",
    priority: "Medium",
    status: "Open",
    createdAt: "2026-11-30T09:18:00Z",
    team: "Service Desk",
    origin: "sample",
  },
  {
    id: "IT-1046",
    title: "Figma installation request",
    description: "Requesting an approved design application for a new project.",
    category: "Software",
    priority: "Low",
    status: "Resolved",
    createdAt: "2026-11-29T15:30:00Z",
    team: "Endpoint Services",
    origin: "sample",
  },
  {
    id: "IT-1045",
    title: "Account locked after sign-in attempts",
    description:
      "Account remains locked after waiting and requires human identity verification.",
    category: "Password",
    priority: "Urgent",
    status: "Escalated",
    createdAt: "2026-11-29T14:05:00Z",
    team: "Identity & Access",
    origin: "sample",
  },
  {
    id: "IT-1044",
    title: "Meeting room Wi-Fi unavailable",
    description:
      "Wireless network is not available in the third-floor meeting room.",
    category: "Wi-Fi",
    priority: "High",
    status: "Open",
    createdAt: "2026-11-29T11:20:00Z",
    team: "Network Operations",
    origin: "sample",
  },
  {
    id: "IT-1043",
    title: "Laptop running slowly after update",
    description:
      "Applications take several minutes to launch after a system update.",
    category: "Hardware",
    priority: "Medium",
    status: "In progress",
    createdAt: "2026-11-28T10:15:00Z",
    team: "Endpoint Services",
    origin: "sample",
  },
  {
    id: "IT-1042",
    title: "Password recovery assistance",
    description: "Employee followed the approved account recovery process.",
    category: "Password",
    priority: "Medium",
    status: "Resolved",
    createdAt: "2026-11-28T08:50:00Z",
    team: "Identity & Access",
    origin: "sample",
  },
  {
    id: "IT-1041",
    title: "Shared mailbox not syncing",
    description: "New messages are delayed in the team mailbox.",
    category: "Email",
    priority: "Low",
    status: "Resolved",
    createdAt: "2026-11-27T16:40:00Z",
    team: "Service Desk",
    origin: "sample",
  },
  {
    id: "IT-1040",
    title: "External monitor not detected",
    description: "The connected monitor is not recognized by the laptop.",
    category: "Hardware",
    priority: "Medium",
    status: "Escalated",
    createdAt: "2026-11-27T13:10:00Z",
    team: "Endpoint Services",
    origin: "sample",
  },
  {
    id: "IT-1039",
    title: "Unable to connect to office network",
    description:
      "Wi-Fi connection restored after reconnecting to the approved network.",
    category: "Wi-Fi",
    priority: "Low",
    status: "Resolved",
    createdAt: "2026-11-26T09:00:00Z",
    team: "Network Operations",
    origin: "sample",
  },
];

export const articles: Article[] = [
  {
    id: "kb-vpn",
    title: "Get your VPN connection back on track",
    category: "VPN",
    summary: "Fix connection drops, timeouts, and common remote access issues.",
    readMinutes: 4,
    updatedAt: "2026-11-24",
    steps: [
      "Confirm that you can open a public website before connecting to the VPN.",
      "Disconnect the VPN, wait 10 seconds, and reconnect to your organization’s approved gateway.",
      "Check that your VPN client is up to date using your managed software portal.",
      "If it still disconnects, note the error message and connection time for your IT team.",
    ],
  },
  {
    id: "kb-wifi",
    title: "Troubleshoot a Wi-Fi connection",
    category: "Wi-Fi",
    summary:
      "Reconnect to the office network and diagnose an unstable connection.",
    readMinutes: 3,
    updatedAt: "2026-11-22",
    steps: [
      "Check that Wi-Fi is enabled and airplane mode is off.",
      "Confirm you are joining the approved office network rather than a guest network.",
      "Toggle Wi-Fi off, wait 10 seconds, and turn it back on.",
      "Try a different location. Share the network name and location with IT if the issue continues.",
    ],
  },
  {
    id: "kb-password",
    title: "Recover access to your account",
    category: "Password",
    summary: "Safe next steps for forgotten passwords and locked accounts.",
    readMinutes: 3,
    updatedAt: "2026-11-26",
    steps: [
      "Check your keyboard layout and Caps Lock before trying again.",
      "Use your organization’s official self-service recovery portal, if one is available.",
      "Complete the identity verification requested by that portal. Never share a password or MFA code in chat.",
      "If your account remains locked, create a ticket so the Identity & Access team can verify your identity.",
    ],
  },
  {
    id: "kb-email",
    title: "Fix Outlook sign-in and sync errors",
    category: "Email",
    summary:
      "Resolve repeated login prompts, delayed messages, and offline mode.",
    readMinutes: 5,
    updatedAt: "2026-11-20",
    steps: [
      "Check your internet connection and confirm Outlook is not in Work Offline mode.",
      "Save any drafts, then close and reopen Outlook.",
      "Test your organization’s webmail to see whether the issue affects only the desktop app.",
      "Record the exact error message and contact IT if the problem continues.",
    ],
  },
  {
    id: "kb-software",
    title: "Install approved software safely",
    category: "Software",
    summary:
      "Find approved applications and request new software for your work.",
    readMinutes: 3,
    updatedAt: "2026-11-25",
    steps: [
      "Open your organization’s managed software portal on your work device.",
      "Search for the required application and review its approval status.",
      "If available, follow the portal’s installation instructions and restart only after saving your work.",
      "If it is not listed or needs administrator permission, submit a software request. Do not bypass device controls.",
    ],
  },
  {
    id: "kb-hardware",
    title: "Help a slow laptop feel faster",
    category: "Hardware",
    summary:
      "Check resource usage, updates, and common laptop performance issues.",
    readMinutes: 4,
    updatedAt: "2026-11-19",
    steps: [
      "Save your work and close unused applications and browser tabs.",
      "Check Task Manager or Activity Monitor for unusually high resource use.",
      "Review available disk space and pending managed system updates.",
      "Restart when convenient. If performance is still poor, include your device model and symptoms in a ticket.",
    ],
  },
];

export const activity = [
  {
    id: 1,
    title: "VPN issue routed to Network Operations",
    detail: "IT-1048 · Intake Agent",
    time: "12 min ago",
    kind: "ticket",
  },
  {
    id: 2,
    title: "Software request marked as resolved",
    detail: "IT-1046 · Service Desk",
    time: "38 min ago",
    kind: "resolved",
  },
  {
    id: 3,
    title: "Account access escalated to a specialist",
    detail: "IT-1045 · Escalation Agent",
    time: "1 hr ago",
    kind: "escalated",
  },
];
export const weeklyTrend = [
  { day: "Mon", tickets: 28, resolved: 20 },
  { day: "Tue", tickets: 36, resolved: 29 },
  { day: "Wed", tickets: 31, resolved: 24 },
  { day: "Thu", tickets: 46, resolved: 34 },
  { day: "Fri", tickets: 39, resolved: 31 },
  { day: "Sat", tickets: 23, resolved: 18 },
  { day: "Sun", tickets: 30, resolved: 25 },
];
export const services: ServiceHealth[] = [
  {
    id: "network",
    name: "Network",
    description: "Office connectivity & internet",
    status: "Operational",
    uptime: "99.99%",
    history: Array.from({ length: 30 }, () => "ok" as const),
  },
  {
    id: "vpn",
    name: "VPN",
    description: "Remote access gateway",
    status: "Operational",
    uptime: "99.95%",
    history: Array.from({ length: 30 }, (_, i) =>
      i === 7 ? ("incident" as const) : ("ok" as const),
    ),
  },
  {
    id: "email",
    name: "Email",
    description: "Mail delivery & calendar",
    status: "Degraded",
    uptime: "99.82%",
    history: Array.from({ length: 30 }, (_, i) =>
      i === 29 || i === 16 ? ("incident" as const) : ("ok" as const),
    ),
  },
  {
    id: "auth",
    name: "Authentication",
    description: "Single sign-on & account access",
    status: "Operational",
    uptime: "99.99%",
    history: Array.from({ length: 30 }, () => "ok" as const),
  },
  {
    id: "support",
    name: "Support services",
    description: "Help desk & support portal",
    status: "Operational",
    uptime: "100%",
    history: Array.from({ length: 30 }, () => "ok" as const),
  },
];
