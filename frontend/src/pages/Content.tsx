import { useState, type FormEvent } from "react";
import { api, CATEGORIES, useLoad } from "../api";
import { Empty, ErrorText, Field, Loading, label, useAction } from "../ui";

type Row = Record<string, string | number> & { id: number };
interface Kind {
  path: "knowledge" | "faqs";
  title: string; // field shown as the heading
  body: string; // long text field
  blank: Record<string, string>;
}

function Manager({ path, title, body, blank }: Kind) {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(0);
  const [form, setForm] = useState<Record<string, string>>(blank);
  const [editing, setEditing] = useState(0);
  const query = new URLSearchParams({ q, category, limit: "100", offset: String(page * 100) });
  const { data, error, reload } = useLoad<Row[]>(`/admin/${path}?${query}`);
  const action = useAction();
  const fixed = path === "knowledge";

  const cancel = () => { setForm(blank); setEditing(0); };

  async function save(e: FormEvent) {
    e.preventDefault();
    await action.run(async () => {
      await api(`/admin/${path}${editing ? `/${editing}` : ""}`, editing ? "PUT" : "POST", form);
      cancel();
      await reload();
    });
  }

  async function upload(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    const data = new FormData();
    data.append("file", file);
    data.append("category", category || "general");
    await action.run(async () => {
      await api(`/admin/${path}/upload`, "POST", data);
      await reload();
    });
    input.value = "";
  }

  const categorySelect = (value: string, change: (v: string) => void, all?: string) => (
    <select className="input" value={value} aria-label="Category" onChange={(e) => change(e.target.value)}>
      {all && <option value="">{all}</option>}
      {CATEGORIES.map((c) => <option key={c} value={c}>{label(c)}</option>)}
    </select>
  );

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[1fr_1.4fr]">
      <div className="space-y-4">
        <form className="card space-y-3" onSubmit={save}>
          <h2 className="font-semibold">{editing ? "Edit entry" : "Add entry"}</h2>
          <Field label={label(title)}>
            <input className="input" required maxLength={fixed ? 200 : 500} value={form[title]} onChange={(e) => setForm({ ...form, [title]: e.target.value })} />
          </Field>
          <Field label="Category">
            {fixed ? categorySelect(form.category, (v) => setForm({ ...form, category: v })) : (
              <input className="input" maxLength={100} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            )}
          </Field>
          <Field label={label(body)}>
            <textarea className="input" rows={8} required maxLength={fixed ? 20000 : 5000} value={form[body]} onChange={(e) => setForm({ ...form, [body]: e.target.value })} />
          </Field>
          <ErrorText>{action.error}</ErrorText>
          <div className="flex gap-2">
            <button className="btn btn-primary" disabled={action.busy}>{editing ? "Save changes" : "Add"}</button>
            {editing !== 0 && <button type="button" className="btn" onClick={cancel}>Cancel</button>}
          </div>
        </form>
        {fixed && (
          <div className="card space-y-2">
            <h2 className="font-semibold">Upload a document</h2>
            <p className="text-sm text-slate-500">PDF or UTF-8 TXT, up to 5 MB. It is saved under the category chosen in the list filter (General if none).</p>
            <input type="file" accept=".pdf,.txt" aria-label="Document" className="text-sm" disabled={action.busy} onChange={(e) => upload(e.target)} />
          </div>
        )}
      </div>
      <div className="card space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input className="input" type="search" aria-label="Search" placeholder="Search…" maxLength={200} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
          {fixed && categorySelect(category, (v) => { setCategory(v); setPage(0); }, "All categories")}
        </div>
        <Loading data={data} error={error} />
        {data?.length === 0 && <Empty>Nothing here yet.</Empty>}
        {data?.map((row) => (
          <div key={row.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
            <p className="font-medium break-words">{row[title]}</p>
            {row.category && <p className="text-xs text-slate-500">{label(String(row.category))}</p>}
            <p className="mt-1 line-clamp-3 text-sm break-words whitespace-pre-wrap">{row[body]}</p>
            <div className="mt-2 flex gap-2">
              <button
                className="btn"
                onClick={() => {
                  setForm(Object.fromEntries(Object.keys(blank).map((k) => [k, String(row[k])])));
                  setEditing(row.id);
                  scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                Edit
              </button>
              <button
                className="btn btn-danger"
                onClick={() => {
                  if (confirm("Delete this entry permanently?"))
                    void action.run(async () => {
                      await api(`/admin/${path}/${row.id}`, "DELETE");
                      if (editing === row.id) cancel();
                      await reload();
                    });
                }}
              >
                Delete
              </button>
            </div>
          </div>
        ))}
        <div className="flex justify-between">
          <button className="btn" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <button className="btn" disabled={(data?.length ?? 0) < 100} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      </div>
    </div>
  );
}

// Separate keys so form state is not carried from one section to the other.
export const Knowledge = () => (
  <Manager key="knowledge" path="knowledge" title="title" body="content" blank={{ category: "general", title: "", content: "" }} />
);
export const FAQs = () => (
  <Manager key="faqs" path="faqs" title="question" body="answer" blank={{ category: "", question: "", answer: "" }} />
);
