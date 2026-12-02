export const categories = [
  "VPN",
  "Wi-Fi",
  "Password",
  "Email",
  "Software",
  "Hardware",
] as const;
export type Category = (typeof categories)[number];
export type TicketStatus = "Open" | "In progress" | "Resolved" | "Escalated";
export type Priority = "Low" | "Medium" | "High" | "Urgent";

export interface Ticket {
  id: string;
  title: string;
  description: string;
  category: Category;
  priority: Priority;
  status: TicketStatus;
  createdAt: string;
  team: string;
  origin: "sample" | "demo" | "database";
}
export interface CreateTicketRequest {
  title: string;
  description: string;
  category: Category;
  priority: Priority;
}
export interface Article {
  id: string;
  title: string;
  category: Category;
  summary: string;
  readMinutes: number;
  updatedAt: string;
  steps: string[];
}
export type AgentName = "Intake" | "Knowledge" | "Workflow" | "Escalation";
export interface ChatRequest {
  message: string;
  conversationId: string;
}
export interface ChatReply {
  category: Category | null;
  content: string;
  steps: string[];
  sources: string[];
  workflow: string | null;
  simulated: true;
}
export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  reply?: ChatReply;
  feedback?: "resolved" | "help";
  ticketId?: string;
}
export interface Preferences {
  displayName: string;
  email: string;
  notifications: boolean;
  showAgents: boolean;
  compactTables: boolean;
}
export interface ServiceHealth {
  id: string;
  name: string;
  description: string;
  status: "Operational" | "Degraded";
  uptime: string;
  history: ("ok" | "incident")[];
}
export interface SupportApi {
  listTickets(): Promise<Ticket[]>;
  createTicket(input: CreateTicketRequest): Promise<Ticket>;
  listArticles(query?: string): Promise<Article[]>;
  sendMessage(input: ChatRequest): Promise<ChatReply>;
  getServices(): Promise<ServiceHealth[]>;
}
