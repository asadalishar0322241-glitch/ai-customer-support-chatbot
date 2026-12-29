import { useState } from "react";
import { useLoad, type Conversation } from "../api";
import { Badge, Empty, Loading, date, label } from "../ui";
import Thread from "./Thread";

export default function Conversations() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState("");
  const query = new URLSearchParams({ q, limit: "50", offset: String(page * 50), ...(status && { status }) });
  const { data, error, reload } = useLoad<Conversation[]>(`/admin/conversations?${query}`);

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[22rem_1fr]">
      <div className="card space-y-3">
        <input className="input" type="search" aria-label="Search conversations" placeholder="Search name, email or message…" maxLength={200} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
        <div className="flex gap-2">
          <select className="input" aria-label="Status filter" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }}>
            <option value="">All statuses</option>
            {["open", "escalated", "resolved", "closed"].map((s) => <option key={s} value={s}>{label(s)}</option>)}
          </select>
          <button className="btn" onClick={() => reload()}>Refresh</button>
        </div>
        <Loading data={data} error={error} />
        {data?.length === 0 && <Empty>No conversations found.</Empty>}
        <ul className="space-y-1">
          {data?.map((c) => (
            <li key={c.id}>
              <button className={`w-full rounded-lg p-3 text-left text-sm ${c.id === selected ? "bg-indigo-50 dark:bg-indigo-950" : "hover:bg-slate-100 dark:hover:bg-slate-800"}`} onClick={() => setSelected(c.id)}>
                <span className="flex justify-between gap-2">
                  <span className="truncate font-medium">{c.customer_name || "Anonymous visitor"}</span>
                  <Badge value={c.status} />
                </span>
                <span className="text-xs text-slate-500">{date(c.updated_at)}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="flex justify-between">
          <button className="btn" disabled={page === 0} onClick={() => setPage(page - 1)}>Newer</button>
          <button className="btn" disabled={(data?.length ?? 0) < 50} onClick={() => setPage(page + 1)}>Older</button>
        </div>
      </div>
      {selected ? (
        <Thread key={selected} id={selected} onChange={(deleted) => { if (deleted) setSelected(""); void reload(); }} />
      ) : (
        <div className="card"><Empty>Select a conversation to read it.</Empty></div>
      )}
    </div>
  );
}
