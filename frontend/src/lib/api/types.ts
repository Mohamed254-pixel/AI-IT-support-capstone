import type { Article, Category, Ticket, TicketStatus } from "../types";
export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}
export interface TicketRecord extends Omit<Ticket, "origin"> {
  userId: string;
  updatedAt: string;
  synthetic: boolean;
}
export interface TicketEvent {
  id: string;
  ticketId: string;
  previousStatus: TicketStatus | null;
  newStatus: TicketStatus;
  eventType: string;
  timestamp: string;
}
export interface TicketDetailRecord extends TicketRecord {
  events: TicketEvent[];
}
export interface KnowledgeRecord extends Article {
  content: string;
  sourceReference: string;
  approved: boolean;
  synthetic: boolean;
}
export interface Metrics {
  totalTickets: number;
  openTickets: number;
  inProgressTickets: number;
  resolvedTickets: number;
  escalatedTickets: number;
  knowledgeArticles: number;
  systemLogs: number;
  dataScope: "local-demo";
  measuredFromDatabase: true;
}
export interface SystemLog {
  id: string;
  service: string;
  severity: "Info" | "Warning" | "Error";
  errorCode: string | null;
  description: string;
  timestamp: string;
  synthetic: boolean;
}
export interface SearchResult {
  results: {
    chunkId: string;
    documentId: string;
    title: string;
    text: string;
    sourceReference: string;
    category: Category;
    distance: number;
    distanceMetric: "cosine";
  }[];
  retrievalOnly: true;
  embeddingModel: string;
}
export const ticketView = (ticket: TicketRecord): Ticket => ({
  ...ticket,
  origin: "database",
});
