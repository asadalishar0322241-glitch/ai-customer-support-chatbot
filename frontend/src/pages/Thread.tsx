import { useState } from "react";
import { api, useLoad, type ConversationDetail, type ConversationStatus } from "../api";
import { Badge, Bubble, ErrorText, Loading, label, useAction } from "../ui";

/** One conversation: history, status and a manual staff reply. */
export default function Thread({ id, onChange }: { id: string; onChange: (deleted?: boolean) => void }) {
  const { data, error, reload } = useLoad<ConversationDetail>(`/admin/conversations/${id}`);
  const [reply, setReply] = useState("");
  const action = useAction();
  if (!data) return <div className="card"><Loading data={data} error={error} /></div>;

  const act = (work: () => Promise<unknown>) =>
    action.run(async () => {
      await work();
      await reload();
      onChange();
    });

  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">{data.customer_name || "Anonymous visitor"}</h2>
          <p className="text-xs text-slate-500">{data.customer_email}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge value={data.status} />
          <select
            className="input w-auto"
            aria-label="Conversation status"
            value={data.status}
            onChange={(e) => act(() => api(`/admin/conversations/${id}`, "PATCH", { status: e.target.value as ConversationStatus }))}
          >
            {["open", "escalated", "resolved", "closed"].map((s) => <option key={s} value={s}>{label(s)}</option>)}
          </select>
          <button className="btn" onClick={() => reload()}>Refresh</button>
          <button
            className="btn btn-danger"
            onClick={() => {
              if (confirm("Delete this conversation and its messages permanently?"))
                void action.run(async () => {
                  await api(`/admin/conversations/${id}`, "DELETE");
                  onChange(true);
                });
            }}
          >
            Delete
          </button>
        </div>
      </div>
      <div className="max-h-[50vh] space-y-3 overflow-y-auto">
        {data.messages.map((m) => <Bubble key={m.id} message={m} />)}
      </div>
      <ErrorText>{action.error}</ErrorText>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void act(async () => {
            await api(`/admin/conversations/${id}/reply`, "POST", { content: reply });
            setReply("");
          });
        }}
      >
        <textarea className="input" rows={2} aria-label="Staff reply" placeholder="Write a reply as staff…" maxLength={5000} value={reply} onChange={(e) => setReply(e.target.value)} />
        <button className="btn btn-primary" disabled={action.busy || !reply.trim()}>Reply</button>
      </form>
      <p className="text-xs text-slate-500">Replies are saved in the chat history. They are not emailed to the customer.</p>
    </div>
  );
}
