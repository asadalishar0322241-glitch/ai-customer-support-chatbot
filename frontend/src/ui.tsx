import { useState, type ReactNode } from "react";
import type { Message } from "./api";

export const date = (iso: string) => new Date(iso).toLocaleString();
export const label = (s: string) => s.replace("_", " ").replace(/^./, (c) => c.toUpperCase());

/** Runs an action, keeping its busy state and error message. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

export const ErrorText = ({ children }: { children?: string }) =>
  children ? <p role="alert" className="text-sm text-red-600 dark:text-red-400">{children}</p> : null;

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="py-8 text-center text-sm text-slate-500">{children}</p>
);

export function Loading({ data, error }: { data: unknown; error?: string }) {
  if (error) return <ErrorText>{error}</ErrorText>;
  return data === undefined ? <Empty>Loading…</Empty> : null;
}

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="block space-y-1 text-sm font-medium">
    <span>{label}</span>
    {children}
  </label>
);

const tones: Record<string, string> = {
  open: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  resolved: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  escalated: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  in_progress: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
};

export const Badge = ({ value }: { value: string }) => (
  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tones[value] ?? "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"}`}>
    {label(value)}
  </span>
);

export const Stat = ({ title, value, hint }: { title: string; value: ReactNode; hint?: string }) => (
  <div className="card">
    <p className="text-sm text-slate-500">{title}</p>
    <p className="mt-1 text-3xl font-semibold tracking-tight">{value}</p>
    {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
  </div>
);

export function Trend({ points }: { points: { date: string; conversations: number }[] }) {
  const max = Math.max(1, ...points.map((p) => p.conversations));
  return (
    <div className="card">
      <h2 className="font-semibold">Conversations per day</h2>
      <p className="text-xs text-slate-500">Highest day: {Math.max(0, ...points.map((p) => p.conversations))} (dates in UTC)</p>
      <div className="mt-4 flex h-40 items-end gap-px sm:gap-1">
        {points.map((p) => (
          <div
            key={p.date}
            title={`${p.date}: ${p.conversations}`}
            className="flex-1 rounded-t bg-indigo-500"
            style={{ height: `${(p.conversations / max) * 100}%`, minHeight: 2 }}
          />
        ))}
      </div>
      <div className="mt-2 flex justify-between text-xs text-slate-500">
        <span>{points[0]?.date}</span>
        <span>{points.at(-1)?.date}</span>
      </div>
    </div>
  );
}

// Staff screens put replies on the right; `color` switches to the customer's view (own messages right).
export function Bubble({ message, color, children }: { message: Pick<Message, "role" | "content"> & { created_at?: string }; color?: string; children?: ReactNode }) {
  const mine = color ? message.role === "customer" : message.role !== "customer";
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div className="max-w-[85%]">
        <div style={mine && color ? { backgroundColor: color } : undefined} className={`rounded-2xl px-4 py-2 text-sm break-words whitespace-pre-wrap ${mine ? "bg-indigo-600 text-white" : "bg-slate-200 dark:bg-slate-800"}`}>
          {message.content || "Typing…"}
        </div>
        <p className={`mt-1 text-xs text-slate-500 ${mine ? "text-right" : ""}`}>
          {message.role === "agent" ? "Staff" : message.role === "assistant" ? "AI" : "Customer"}
          {message.created_at && ` · ${date(message.created_at)}`}
        </p>
        {children}
      </div>
    </div>
  );
}
