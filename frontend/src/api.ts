import { useCallback, useEffect, useRef, useState } from "react";

export type Category = "business" | "product" | "pricing" | "policy" | "general";
export const CATEGORIES: Category[] = ["general", "business", "product", "pricing", "policy"];
export type ConversationStatus = "open" | "resolved" | "escalated" | "closed";
export type EscalationStatus = "pending" | "in_progress" | "resolved";

export interface Conversation {
  id: string;
  status: ConversationStatus;
  customer_name: string;
  customer_email: string;
  created_at: string;
  updated_at: string;
}
export interface Message {
  id: number;
  role: "customer" | "assistant" | "agent";
  content: string;
  backup?: boolean;
  created_at: string;
}
export interface ConversationDetail extends Conversation {
  messages: Message[];
}
export interface Escalation {
  id: number;
  conversation_id: string;
  name: string;
  email: string;
  phone: string;
  issue: string;
  status: EscalationStatus;
  created_at: string;
}
export interface Settings {
  bot_name: string;
  welcome_message: string;
  primary_color: string;
  widget_position: "right" | "left";
  tone: "professional" | "friendly" | "concise";
  business_name: string;
  business_info: string;
  support_email: string;
  support_phone: string;
  business_hours: string;
  escalation_instructions: string;
  system_instructions: string;
  ai_model: string;
}
export interface Analytics {
  total_conversations: number;
  total_messages: number;
  ai_resolved: number;
  escalated: number;
  pending_escalations: number;
  unanswered_questions: number;
  avg_messages: number;
  satisfaction: number | null;
  reported_answers: number;
  input_tokens: number;
  output_tokens: number;
  frequent_questions: { question: string; count: number }[];
  trend: { date: string; conversations: number }[];
}

/** Public address of the backend. Empty: same address as the dashboard. */
export const API_URL = ((import.meta.env.VITE_API_URL as string | undefined) ?? "").replace(/\/+$/, "");

// Typed by staff, kept for this browser tab only. Never part of the build.
export const setAdminKey = (key: string) => sessionStorage.setItem("admin-key", key);
// A request header can only carry plain characters: copied password dots would break fetch.
export const isAdminKey = (key: string) => /^[\x20-\x7e]+$/.test(key);

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function send(path: string, method: string, body?: unknown): Promise<Response> {
  const form = body instanceof FormData;
  const headers: Record<string, string> = {};
  if (body && !form) headers["Content-Type"] = "application/json";
  const key = sessionStorage.getItem("admin-key");
  if (key && isAdminKey(key) && /^\/(admin|ai)\//.test(path)) headers["X-Admin-Key"] = key;
  const res = await fetch(`${API_URL}/api${path}`, {
    method,
    headers,
    body: form ? body : body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const detail = (await res.json().catch(() => null))?.detail;
    throw new ApiError(
      typeof detail === "string"
        ? detail
        : Array.isArray(detail)
          ? detail.map((d) => `${d.loc?.at(-1)}: ${d.msg}`).join("; ")
          : `Request failed (${res.status}). Is the backend running?`,
      res.status,
    );
  }
  return res;
}

export async function api<T = void>(path: string, method = "GET", body?: unknown): Promise<T> {
  const res = await send(path, method, body);
  return (res.status === 204 ? undefined : await res.json()) as T;
}

/** Sends a chat message and reads the server-sent events of the reply. */
export async function streamChat(
  conversationId: string,
  content: string,
  onEvent: (event: string, data: any) => void,
) {
  const res = await send(`/conversations/${conversationId}/chat`, "POST", { content });
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let finished = false;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop()!;
    for (const block of blocks) {
      const event = /^event: (.*)$/m.exec(block)?.[1];
      const data = /^data: (.*)$/m.exec(block)?.[1];
      if (!event || !data) continue;
      finished ||= event !== "delta";
      onEvent(event, JSON.parse(data));
    }
  }
  if (!finished) throw new Error("The reply was interrupted. Please try again.");
}

/** Loads a GET endpoint; reload() refetches, and late answers for an old path are ignored. */
export function useLoad<T>(path: string) {
  const [state, setState] = useState<{ path: string; data?: T; error?: string }>({ path });
  const latest = useRef(0);
  const reload = useCallback(async () => {
    const id = ++latest.current;
    try {
      const data = await api<T>(path);
      if (id === latest.current) setState({ path, data });
    } catch (e) {
      if (id === latest.current) setState({ path, error: (e as Error).message });
    }
  }, [path]);
  useEffect(() => {
    void reload();
  }, [reload]);
  const current = state.path === path ? state : { data: undefined, error: undefined };
  return { data: current.data, error: current.error, reload };
}
