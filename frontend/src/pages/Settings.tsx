import { useEffect, useState, type FormEvent } from "react";
import { api, useLoad, type Settings as Data } from "../api";
import { ErrorText, Field, Loading, label, useAction } from "../ui";

export default function Settings() {
  const { data, error } = useLoad<Data>("/admin/settings");
  const [form, setForm] = useState<Data>();
  const [saved, setSaved] = useState(false);
  const action = useAction();
  useEffect(() => setForm(data), [data]);
  if (!form) return <Loading data={form} error={error} />;

  const set = (key: keyof Data, value: string) => {
    setForm({ ...form, [key]: value });
    setSaved(false);
  };
  const text = (key: keyof Data, name: string, max: number, required = false) => (
    <Field label={name}>
      <input className="input" maxLength={max} required={required} value={form[key]} onChange={(e) => set(key, e.target.value)} />
    </Field>
  );
  const area = (key: keyof Data, name: string, max: number) => (
    <Field label={name}>
      <textarea className="input" rows={4} maxLength={max} value={form[key]} onChange={(e) => set(key, e.target.value)} />
    </Field>
  );
  const select = (key: keyof Data, name: string, options: string[]) => (
    <Field label={name}>
      <select className="input" value={form[key]} onChange={(e) => set(key, e.target.value)}>
        {options.map((o) => <option key={o} value={o}>{key === "ai_model" ? o : label(o)}</option>)}
      </select>
    </Field>
  );

  async function save(e: FormEvent) {
    e.preventDefault();
    if (await action.run(() => api("/admin/settings", "PUT", form))) setSaved(true);
  }

  return (
    <form onSubmit={save} className="max-w-3xl space-y-4">
      <section className="card grid gap-3 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">Appearance</h2>
        {text("bot_name", "Chatbot name", 60, true)}
        {text("welcome_message", "Welcome message", 500, true)}
        <Field label="Brand color">
          <input type="color" className="input h-10" value={form.primary_color} onChange={(e) => set("primary_color", e.target.value)} />
        </Field>
        {select("widget_position", "Widget position", ["right", "left"])}
      </section>
      <section className="card grid gap-3 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">Business</h2>
        {text("business_name", "Business name", 120)}
        {text("support_email", "Support email", 200)}
        {text("support_phone", "Support phone", 40)}
        {text("business_hours", "Business hours", 300)}
        <div className="sm:col-span-2">{area("business_info", "About the business", 5000)}</div>
      </section>
      <section className="card space-y-3">
        <h2 className="font-semibold">AI behaviour</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {select("tone", "Response tone", ["professional", "friendly", "concise"])}
          {select("ai_model", "AI model", ["openai/gpt-oss-120b", "openai/gpt-oss-20b"])}
        </div>
        {area("system_instructions", "Extra instructions for the chatbot", 4000)}
        {area("escalation_instructions", "When and how to escalate", 2000)}
      </section>
      <ErrorText>{action.error}</ErrorText>
      <div className="flex items-center gap-3">
        <button className="btn btn-primary" disabled={action.busy}>Save settings</button>
        {saved && <span role="status" className="text-sm text-emerald-600">Saved.</span>}
      </div>
    </form>
  );
}
