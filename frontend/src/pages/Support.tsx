import { useState } from "react";
import { api, useLoad, type Escalation, type EscalationStatus } from "../api";
import { Badge, Empty, ErrorText, Loading, date, label, useAction } from "../ui";
import Thread from "./Thread";

const STATUSES: EscalationStatus[] = ["pending", "in_progress", "resolved"];

export default function Support() {
  const [status, setStatus] = useState<string>("");
  const [open, setOpen] = useState(0);
  const { data, error, reload } = useLoad<Escalation[]>(`/admin/escalations${status && `?status=${status}`}`);
  const action = useAction();

  return (
    <>
      <div className="flex gap-2">
        <select className="input max-w-48" aria-label="Status filter" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All requests</option>
          {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </select>
        <button className="btn" onClick={() => reload()}>Refresh</button>
      </div>
      <Loading data={data} error={error} />
      <ErrorText>{action.error}</ErrorText>
      {data?.length === 0 && <div className="card"><Empty>No support requests.</Empty></div>}
      {data?.map((r) => (
        <div key={r.id} className="space-y-2">
          <div className="card space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">{r.name}</h2>
              <Badge value={r.status} />
            </div>
            <p className="text-sm break-words">
              <a className="text-indigo-600 underline dark:text-indigo-400" href={`mailto:${r.email}`}>{r.email}</a>
              {r.phone && ` · ${r.phone}`} · {date(r.created_at)}
            </p>
            <p className="text-sm break-words whitespace-pre-wrap">{r.issue}</p>
            <div className="flex flex-wrap gap-2">
              <select
                className="input w-auto"
                aria-label={`Status of request from ${r.name}`}
                value={r.status}
                onChange={(e) => action.run(async () => { await api(`/admin/escalations/${r.id}`, "PATCH", { status: e.target.value }); await reload(); })}
              >
                {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
              </select>
              <button className="btn" onClick={() => setOpen(open === r.id ? 0 : r.id)}>{open === r.id ? "Hide chat" : "View chat and reply"}</button>
            </div>
          </div>
          {open === r.id && <Thread id={r.conversation_id} onChange={() => reload()} />}
        </div>
      ))}
    </>
  );
}
