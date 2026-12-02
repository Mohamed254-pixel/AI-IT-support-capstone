"use client";

import {
  createContext,
  useContext,
  useEffect,
  useReducer,
  useState,
  type ReactNode,
} from "react";
import { defaultPreferences, sampleTickets } from "@/data/mock-data";
import { createDemoTicket } from "@/lib/demo-api";
import type {
  CreateTicketRequest,
  Message,
  Preferences,
  Ticket,
} from "@/lib/types";

interface State {
  tickets: Ticket[];
  messages: Message[];
  preferences: Preferences;
  hydrated: boolean;
}
type Action =
  | { type: "hydrate"; value?: Partial<State> }
  | { type: "ticket"; ticket: Ticket }
  | { type: "messages"; messages: Message[] }
  | { type: "preferences"; preferences: Preferences }
  | { type: "reset" }
  | {
      type: "feedback";
      id: string;
      feedback: "resolved" | "help";
      ticketId?: string;
    };
const initial: State = {
  tickets: sampleTickets,
  messages: [],
  preferences: defaultPreferences,
  hydrated: false,
};
export function demoReducer(state: State, action: Action): State {
  switch (action.type) {
    case "hydrate":
      return { ...state, ...action.value, hydrated: true };
    case "ticket":
      return { ...state, tickets: [action.ticket, ...state.tickets] };
    case "messages":
      return { ...state, messages: action.messages };
    case "preferences":
      return { ...state, preferences: action.preferences };
    case "feedback":
      return {
        ...state,
        messages: state.messages.map((message) =>
          message.id === action.id
            ? {
                ...message,
                feedback: action.feedback,
                ticketId: action.ticketId ?? message.ticketId,
              }
            : message,
        ),
      };
    case "reset":
      return { ...initial, hydrated: true };
  }
}
interface DemoContext extends State {
  createTicket: (input: CreateTicketRequest, escalated?: boolean) => Ticket;
  setMessages: (messages: Message[]) => void;
  savePreferences: (preferences: Preferences) => void;
  feedback: (
    id: string,
    feedback: "resolved" | "help",
    ticketId?: string,
  ) => void;
  reset: () => void;
  notify: (message: string) => void;
}
const Context = createContext<DemoContext | null>(null);
const storageKey = "resolve-capstone-demo-v1";

export function DemoProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(demoReducer, initial);
  const [toast, setToast] = useState("");
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      const saved = raw ? JSON.parse(raw) : null;
      // Browser storage is untrusted. Discard invalid or incompatible snapshots.
      if (
        saved &&
        Array.isArray(saved.tickets) &&
        saved.tickets.every(
          (t: Ticket) =>
            typeof t.id === "string" &&
            typeof t.title === "string" &&
            typeof t.createdAt === "string",
        ) &&
        Array.isArray(saved.messages) &&
        saved.messages.every(
          (m: Message) =>
            typeof m.id === "string" && typeof m.content === "string",
        ) &&
        typeof saved.preferences?.displayName === "string"
      ) {
        dispatch({
          type: "hydrate",
          value: {
            tickets: saved.tickets,
            messages: saved.messages,
            preferences: { ...defaultPreferences, ...saved.preferences },
          },
        });
      } else dispatch({ type: "hydrate" });
    } catch {
      dispatch({ type: "hydrate" });
    }
  }, []);
  useEffect(() => {
    if (state.hydrated) {
      try {
        localStorage.setItem(
          storageKey,
          JSON.stringify({
            tickets: state.tickets,
            messages: state.messages,
            preferences: state.preferences,
          }),
        );
      } catch {
        /* Demo remains usable in memory when browser storage is unavailable. */
      }
    }
  }, [state]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  const value: DemoContext = {
    ...state,
    createTicket(input, escalated = false) {
      const ticket = createDemoTicket(input, state.tickets);
      if (escalated) ticket.status = "Escalated";
      dispatch({ type: "ticket", ticket });
      setToast(`${ticket.id} created in this demo. No request was sent to IT.`);
      return ticket;
    },
    setMessages: (messages) => dispatch({ type: "messages", messages }),
    savePreferences: (preferences) => {
      dispatch({ type: "preferences", preferences });
      setToast("Preferences saved in this browser.");
    },
    feedback: (id, feedback, ticketId) =>
      dispatch({ type: "feedback", id, feedback, ticketId }),
    reset: () => {
      dispatch({ type: "reset" });
      setToast("Demo data reset to the original sample.");
    },
    notify: setToast,
  };
  return (
    <Context.Provider value={value}>
      {children}
      <div
        className={`toast ${toast ? "visible" : ""}`}
        role="status"
        aria-live="polite"
      >
        {toast}
      </div>
    </Context.Provider>
  );
}
export function useDemo() {
  const value = useContext(Context);
  if (!value) throw new Error("useDemo requires DemoProvider");
  return value;
}
