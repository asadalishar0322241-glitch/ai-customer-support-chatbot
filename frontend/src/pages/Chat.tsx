import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, streamChat, useLoad, type Conversation, type ConversationDetail, type Message, type Settings } from "../api";
import { Bubble, ErrorText, useAction } from "../ui";

type Shown = Pick<Message, "role" | "content" | "backup"> & { id?: number; created_at?: string };
const KEY = "test-chat";

export default function Chat() {
  const { data: config } = useLoad<Settings>("/widget/config");
  const [id, setId] = useState(() => sessionStorage.getItem(KEY) ?? "");
  const [messages, setMessages] = useState<Shown[]>([]);
  const [text, setText] = useState("");
  const [offer, setOffer] = useState(false);
  const [failed, setFailed] = useState(""); // question the AI could not answer
  const [notice, setNotice] = useState("");
  const { busy, error, run } = useAction();
  const end = useRef<HTMLDivElement>(null);

  // Restore the earlier chat once when the page opens.
  useEffect(() => {
    if (!id) return;
    api<Message[]>(`/conversations/${id}/messages`).then(setMessages, reset);
  }, []);
  // Braces matter: scrollIntoView can return a promise, which React would treat as a cleanup function.
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [messages]);

  function reset() {
    sessionStorage.removeItem(KEY);
    setId("");
    setMessages([]);
    setOffer(false);
    setFailed("");
    setNotice("");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const content = text.trim();
    if (!content || busy) return;
    setText("");
    setNotice("");
    setFailed("");
    await run(async () => {
      let chat = id;
      if (!chat) {
        chat = (await api<Conversation>("/conversations", "POST")).id;
        sessionStorage.setItem(KEY, chat);
        setId(chat);
      }
      setMessages((m) => [...m, { role: "customer", content }, { role: "assistant", content: "" }]);
      const update = (change: (last: Shown) => Shown) => setMessages((m) => [...m.slice(0, -1), change(m[m.length - 1])]);
      try {
        await streamChat(chat, content, (event, data) => {
          if (event === "delta") update((last) => ({ ...last, content: last.content + data.text }));
          if (event === "error") {
            setMessages((m) => m.slice(0, -1)); // no reply: offer a human instead of an error
            setFailed(content);
          }
          if (event === "done") {
            update((last) => ({ ...last, id: data.message_id, content: data.content, backup: data.backup }));
            if (!data.answered) setFailed(content); // show "Talk to a human"
            else setOffer(data.escalate);
          }
        });
      } catch (err) {
        // Drop the unfinished reply; the question itself is already saved.
        setMessages((m) => (m.at(-1)?.id ? m : m.slice(0, -1)));
        throw err;
      }
    });
  }

  const rate = (message_id: number, rating: number, reported = false) =>
    run(async () => {
      await api("/feedback", "POST", { conversation_id: id, message_id, rating, reported });
      setNotice("Feedback saved.");
    });

  async function refresh() {
    await run(async () => setMessages((await api<ConversationDetail>(`/admin/conversations/${id}`)).messages));
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <p className="text-sm text-slate-500">Try your chatbot as a customer would. These test chats are saved and counted in analytics.</p>
      <div className="card flex h-[60vh] flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">{config?.bot_name ?? "Chatbot"}</h2>
          <div className="flex gap-2">
            <button className="btn" onClick={refresh} disabled={!id || busy}>Refresh</button>
            <button className="btn" onClick={reset} disabled={busy}>New chat</button>
          </div>
        </div>
        <div className="flex-1 space-y-3 overflow-y-auto">
          {config && <Bubble color={config.primary_color} message={{ role: "assistant", content: config.welcome_message }} />}
          {messages.map((m, i) => (
            <Bubble key={m.id ?? `new${i}`} color={config?.primary_color ?? "#4f46e5"} message={m}>
              {m.backup && <p className="text-xs text-slate-400">Backup reply</p>}
              {m.role === "assistant" && m.id && (
                <div className="mt-1 flex gap-2 text-xs">
                  <button className="hover:underline" onClick={() => rate(m.id!, 5)}>Helpful</button>
                  <button className="hover:underline" onClick={() => rate(m.id!, 1, true)}>Not helpful</button>
                </div>
              )}
            </Bubble>
          ))}
          <div ref={end} />
        </div>
        {failed && !offer && <button className="btn btn-primary" onClick={() => setOffer(true)}>Talk to a human</button>}
        {offer && <EscalationForm conversationId={id} issue={failed} onSaved={(message) => { setOffer(false); setFailed(""); setNotice(message); }} />}
        {notice && <p role="status" className="text-sm text-emerald-600">{notice}</p>}
        <ErrorText>{error}</ErrorText>
        <form onSubmit={submit} className="flex gap-2">
          <input className="input" aria-label="Message" placeholder="Type a message…" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn btn-primary" disabled={busy || !text.trim()}>Send</button>
        </form>
      </div>
    </div>
  );
}

function EscalationForm({ conversationId, issue, onSaved }: { conversationId: string; issue: string; onSaved: (message: string) => void }) {
  const [form, setForm] = useState({ name: "", email: "", phone: "", issue });
  const { busy, error, run } = useAction();
  const input = (name: keyof typeof form, placeholder: string, required = true, type = "text") => (
    <input className="input" type={type} aria-label={placeholder} placeholder={placeholder} required={required} value={form[name]} onChange={(e) => setForm({ ...form, [name]: e.target.value })} />
  );
  return (
    <form
      className="grid gap-2 rounded-lg border border-amber-300 p-3 sm:grid-cols-2 dark:border-amber-800"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => onSaved((await api<{ message: string }>("/escalations", "POST", { conversation_id: conversationId, ...form })).message));
      }}
    >
      <p className="text-sm font-medium sm:col-span-2">Contact human support</p>
      {input("name", "Name")}
      {input("phone", "Phone", true, "tel")}
      {input("email", "Email (optional)", false, "email")}
      {input("issue", "Describe the problem")}
      <ErrorText>{error}</ErrorText>
      <button className="btn btn-primary sm:col-span-2" disabled={busy}>Send request</button>
    </form>
  );
}
