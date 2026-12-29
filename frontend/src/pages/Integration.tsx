import { useState } from "react";
import { api, API_URL, useLoad, type Settings } from "../api";
import { Field } from "../ui";

export default function Integration() {
  const health = useLoad<{ status: string }>("/health");
  const widget = useLoad<Settings>("/widget/config");
  const [server, setServer] = useState(API_URL || location.origin);
  const [copied, setCopied] = useState("");
  const [aiStatus, setAiStatus] = useState("");
  const [testing, setTesting] = useState(false);
  async function testAi() {
    setTesting(true);
    setAiStatus("");
    try {
      setAiStatus((await api<{ status: string }>("/ai/status")).status);
    } catch (e) {
      setAiStatus(`error: ${(e as Error).message}`);
    }
    setTesting(false);
  }
  const snippet = `<script src="${server.replace(/\/+$/, "")}/widget.js" defer></script>`;
  return (
    <div className="max-w-3xl space-y-4">
      <section className="card space-y-2">
        <h2 className="font-semibold">Backend connection</h2>
        <p className="text-sm">
          {health.data ? "Connected." : health.error ? "Not reachable. Start the backend and check again." : "Checking…"}
        </p>
        <button className="btn" onClick={() => { void health.reload(); void widget.reload(); }}>Check again</button>
        <div className="flex flex-wrap items-center gap-3 pt-2 text-sm">
          <span role="status">
            AI status:{" "}
            <strong className={aiStatus === "working" ? "text-green-600" : aiStatus ? "text-red-600" : ""}>
              {testing ? "testing…" : aiStatus || "not tested"}
            </strong>
          </span>
          <button className="btn" disabled={testing} onClick={() => void testAi()}>Test AI</button>
        </div>
      </section>
      <section className="card space-y-2">
        <h2 className="font-semibold">Website widget</h2>
        <Field label="Public address of your backend">
          <input className="input" type="url" value={server} onChange={(e) => { setServer(e.target.value); setCopied(""); }} />
        </Field>
        <p className="text-sm">Paste this before <code>&lt;/body&gt;</code> on your website:</p>
        <pre className="overflow-x-auto rounded-lg bg-slate-100 p-3 text-xs dark:bg-slate-950"><code>{snippet}</code></pre>
        <div className="flex flex-wrap items-center gap-3">
          <button
            className="btn btn-primary"
            onClick={() => navigator.clipboard.writeText(snippet).then(() => setCopied("Copied."), () => setCopied("Copy failed. Select the text instead."))}
          >
            Copy
          </button>
          <a className="btn" href={`${server.replace(/\/+$/, "")}/demo`} target="_blank" rel="noreferrer">Open demo page</a>
          {copied && <span role="status" className="text-sm">{copied}</span>}
        </div>
        <p className="text-sm text-slate-500">Also add your website's address to <code>CORS_ORIGINS</code> on the backend server, then restart it.</p>
        {widget.data && (
          <p className="text-sm text-slate-500">
            It uses: {widget.data.bot_name}, color {widget.data.primary_color}, bottom {widget.data.widget_position}. Change these in{" "}
            <a className="underline" href="#/settings">Chatbot Settings</a>.
          </p>
        )}
      </section>
      <section className="card space-y-2 text-sm">
        <h2 className="text-base font-semibold">Server settings</h2>
        <p>These are set on the server (<code>backend/.env</code> or your host's environment variables), never in the browser:</p>
        <ul className="list-disc pl-5">
          <li><code>GROQ_API_KEY</code>: access to the AI service</li>
          <li><code>CORS_ORIGINS</code>: websites allowed to call the API</li>
          <li><code>ADMIN_API_KEY</code>: protects the dashboard's API in production</li>
          <li><code>RATE_LIMIT_PER_MINUTE</code>: spam protection</li>
        </ul>
      </section>
    </div>
  );
}
