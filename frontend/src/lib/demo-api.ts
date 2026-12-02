import { articles, services } from "@/data/mock-data";
import type { Category, ChatReply, CreateTicketRequest, Ticket } from "./types";

const keywords: [Category, RegExp][] = [
  ["Password", /password|login|log.?in|sign.?in|locked|account|mfa/i],
  ["VPN", /vpn|remote access|gateway/i],
  ["Wi-Fi", /wi.?fi|wireless|internet|network/i],
  ["Email", /outlook|email|mailbox|calendar|mail/i],
  ["Software", /software|install|application|figma|license/i],
  ["Hardware", /laptop|computer|monitor|slow|device|screen|battery/i],
];

export function classifyIssue(message: string): Category | null {
  // Product-specific keywords take priority over generic sign-in symptoms.
  if (/outlook|email|mailbox|calendar/i.test(message)) return "Email";
  if (/vpn/i.test(message)) return "VPN";
  return (
    keywords.find(([, expression]) => expression.test(message))?.[0] ?? null
  );
}

export function generateReply(message: string): ChatReply {
  const category = classifyIssue(message);
  const article = articles.find((item) => item.category === category);
  if (!article)
    return {
      category: null,
      content:
        "Let’s narrow this down. Which app or device is affected, what were you trying to do, and what error do you see? Please leave out passwords and verification codes.",
      steps: [],
      sources: [],
      workflow: null,
      simulated: true,
    };
  return {
    category,
    content: `I can help with that. Here are a few safe steps for your ${article.category.toLowerCase()} issue. Try them in order, and let me know how it goes.`,
    steps: article.steps,
    sources: [article.id],
    workflow:
      category === "VPN" || category === "Wi-Fi"
        ? "Connection diagnostic"
        : null,
    simulated: true,
  };
}

export function createDemoTicket(
  input: CreateTicketRequest,
  existing: Ticket[],
  now = new Date(),
): Ticket {
  if (!input.title.trim() || !input.description.trim())
    throw new Error("A title and description are required.");
  const highest = Math.max(
    1048,
    ...existing.map((ticket) => Number(ticket.id.split("-")[1]) || 0),
  );
  const team =
    input.category === "VPN" || input.category === "Wi-Fi"
      ? "Network Operations"
      : input.category === "Password"
        ? "Identity & Access"
        : input.category === "Software" || input.category === "Hardware"
          ? "Endpoint Services"
          : "Service Desk";
  return {
    ...input,
    title: input.title.trim(),
    description: input.description.trim(),
    id: `IT-${highest + 1}`,
    status: "Open",
    createdAt: now.toISOString(),
    team,
    origin: "demo",
  };
}

export function filterTickets(
  tickets: Ticket[],
  query: string,
  status: string,
  category: string,
) {
  const search = query.trim().toLowerCase();
  return tickets.filter(
    (ticket) =>
      `${ticket.id} ${ticket.title} ${ticket.team}`
        .toLowerCase()
        .includes(search) &&
      (status === "All statuses" || ticket.status === status) &&
      (category === "All categories" || ticket.category === category),
  );
}

// Read-only mock adapter. Mutations are owned by DemoProvider until a backend exists.
export const demoReadApi = {
  async listArticles(query = "") {
    return articles.filter((article) =>
      `${article.title} ${article.summary} ${article.category}`
        .toLowerCase()
        .includes(query.toLowerCase()),
    );
  },
  async getServices() {
    return services;
  },
  async sendMessage(input: { message: string }) {
    return generateReply(input.message);
  },
};
