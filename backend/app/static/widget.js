/* AI Customer Support chat widget.
 * Add to any website: <script src="https://YOUR-SERVER/widget.js" defer></script>
 * All text from the server is set with textContent, never as HTML. */
(() => {
  if (window.__aiSupportWidget) return;
  window.__aiSupportWidget = true;

  const script = document.currentScript;
  const API = new URL("api", script.src).href;
  const KEY = "ai-support-chat:" + API;

  const store = {
    get() { try { return localStorage.getItem(KEY) || ""; } catch { return ""; } },
    set(v) { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch { /* storage blocked */ } },
  };

  async function send(path, method = "GET", body) {
    const res = await fetch(API + path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const detail = (await res.json().catch(() => null))?.detail;
      const error = new Error(
        typeof detail === "string" ? detail
          : Array.isArray(detail) ? "Please check the details you entered."
          : "Something went wrong. Please try again.",
      );
      error.status = res.status;
      throw error;
    }
    return res;
  }
  const json = async (...args) => (await send(...args)).json();

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children.filter(Boolean));
    return node;
  }

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
    button { cursor: pointer; font: inherit; }
    button:disabled { cursor: default; opacity: .5; }
    .launcher, .panel { position: fixed; z-index: 2147483000; right: 20px; }
    .left .launcher, .left .panel { right: auto; left: 20px; }
    .launcher { bottom: 20px; width: 56px; height: 56px; border: 0; border-radius: 50%; background: var(--c); color: var(--t); box-shadow: 0 6px 20px rgb(0 0 0 / .25); display: grid; place-items: center; }
    .panel { bottom: 88px; width: 370px; max-width: calc(100vw - 24px); height: 560px; max-height: calc(100dvh - 108px); display: flex; flex-direction: column; background: #fff; color: #0f172a; border: 1px solid #e2e8f0; border-radius: 16px; box-shadow: 0 16px 48px rgb(0 0 0 / .22); overflow: hidden; font-size: 14px; line-height: 1.45; }
    .panel[hidden], [hidden] { display: none !important; }
    header { background: var(--c); color: var(--t); padding: 12px 14px; display: flex; align-items: center; gap: 8px; }
    header div { flex: 1; min-width: 0; }
    header b { display: block; font-size: 15px; }
    header small { opacity: .85; }
    header button { background: none; border: 0; color: inherit; padding: 4px 6px; border-radius: 6px; }
    .log { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
    .msg { max-width: 85%; align-self: flex-start; }
    .msg.me { align-self: flex-end; }
    .text { padding: 8px 12px; border-radius: 14px; background: #f1f5f9; white-space: pre-wrap; overflow-wrap: anywhere; }
    .me .text { background: var(--c); color: var(--t); }
    .meta { font-size: 11px; color: #64748b; margin-top: 2px; display: flex; gap: 8px; }
    .meta button { border: 0; background: none; padding: 0; color: inherit; text-decoration: underline; font-size: 11px; }
    .status { margin: 0 14px 6px; font-size: 12px; color: #475569; }
    .status.error { color: #b91c1c; }
    form { display: flex; gap: 8px; padding: 10px; border-top: 1px solid #e2e8f0; }
    .help { flex-direction: column; max-height: 70%; overflow-y: auto; }
    input, textarea { width: 100%; min-width: 0; font: inherit; color: inherit; background: #fff; border: 1px solid #cbd5e1; border-radius: 10px; padding: 8px 10px; resize: none; }
    input:focus, textarea:focus, button:focus-visible { outline: 2px solid var(--c); outline-offset: 1px; }
    .talk { margin: 0 14px 8px; }
    .primary { border: 0; border-radius: 10px; padding: 8px 14px; background: var(--c); color: var(--t); }
    .plain { border: 0; background: none; color: #475569; text-decoration: underline; font-size: 12px; padding: 0 14px 8px; text-align: left; }
  `;

  // Black or white text, whichever is readable on the brand colour.
  function textOn(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return r * 0.299 + g * 0.587 + b * 0.114 > 160 ? "#0f172a" : "#ffffff";
  }

  function build(config) {
    let id = store.get();
    let busy = false;
    let loaded = false;
    let shown = ""; // signature of the history on screen

    const host = el("div");
    const root = host.attachShadow({ mode: "open" });
    const wrap = el("div", { className: config.widget_position === "left" ? "left" : "" });
    wrap.style.setProperty("--c", config.primary_color);
    wrap.style.setProperty("--t", textOn(config.primary_color));

    const launcher = el("button", { className: "launcher", type: "button" });
    launcher.setAttribute("aria-label", "Open support chat");
    launcher.setAttribute("aria-expanded", "false");
    launcher.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5z"/></svg>';

    const restart = el("button", { type: "button", textContent: "New chat" });
    const close = el("button", { type: "button", textContent: "✕" });
    close.setAttribute("aria-label", "Close chat");
    const header = el("header", {},
      el("div", {}, el("b", { textContent: config.bot_name }), el("small", { textContent: config.business_name })),
      restart, close);

    const log = el("div", { className: "log" });
    log.setAttribute("role", "log");
    const status = el("p", { className: "status", hidden: true });
    status.setAttribute("role", "status");
    const human = el("button", { type: "button", className: "plain", textContent: "Contact human support" });

    const input = el("input", { placeholder: "Type a message…", maxLength: 2000, autocomplete: "off" });
    input.setAttribute("aria-label", "Message");
    const submit = el("button", { className: "primary", textContent: "Send" });
    const composer = el("form", {}, input, submit);

    const field = (tag, placeholder, props) => {
      const node = el(tag, { placeholder, ...props });
      node.setAttribute("aria-label", placeholder);
      return node;
    };
    const fields = {
      name: field("input", "Name", { required: true, maxLength: 100 }),
      phone: field("input", "Phone", { required: true, type: "tel", maxLength: 40 }),
      email: field("input", "Email (optional)", { type: "email", maxLength: 200 }),
      issue: field("textarea", "Describe the problem", { required: true, rows: 3, maxLength: 5000 }),
    };
    const contact = [
      config.support_email && "Email: " + config.support_email,
      config.support_phone && "Phone: " + config.support_phone,
      config.business_hours && "Hours: " + config.business_hours,
    ].filter(Boolean).join(" · ");
    const cancel = el("button", { type: "button", className: "plain", textContent: "Back to chat" });
    const request = el("button", { className: "primary", textContent: "Send request" });
    const help = el("form", { className: "help", hidden: true },
      el("b", { textContent: "Contact human support" }),
      contact && el("small", { textContent: contact }),
      ...Object.values(fields), request, cancel);

    const panel = el("section", { className: "panel", hidden: true }, header, log, status, help, human, composer);
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", config.bot_name);
    wrap.append(panel, launcher);
    root.append(el("style", { textContent: CSS }), wrap);
    document.body.append(host);

    function say(text = "", error = false) {
      status.textContent = text;
      status.hidden = !text;
      status.classList.toggle("error", error);
    }
    const scroll = () => { log.scrollTop = log.scrollHeight; };

    function bubble(role, content) {
      const text = el("div", { className: "text", textContent: content });
      const meta = el("div", { className: "meta" });
      if (role === "agent") meta.textContent = "Support team";
      const node = el("div", { className: "msg" + (role === "customer" ? " me" : "") }, text, meta);
      log.append(node);
      scroll();
      return { node, text, meta };
    }

    function rating(meta, messageId) {
      const chat = id;
      for (const [label, value] of [["Helpful", 5], ["Not helpful", 1]]) {
        const button = el("button", { type: "button", textContent: label });
        button.onclick = async () => {
          try {
            await send("/feedback", "POST", { conversation_id: chat, message_id: messageId, rating: value, reported: value === 1 });
            meta.textContent = "Thanks for your feedback.";
          } catch (e) { say(e.message, true); }
        };
        meta.append(button);
      }
    }

    function render(messages) {
      const signature = messages.map((m) => m.id).join(",");
      if (signature === shown) return;
      shown = signature;
      log.textContent = "";
      bubble("assistant", config.welcome_message);
      for (const m of messages) {
        const view = bubble(m.role, m.content);
        if (m.backup) view.meta.append("Backup reply");
        if (m.role === "assistant") rating(view.meta, m.id);
      }
    }

    function forget() {
      id = "";
      store.set("");
      shown = "";
      log.textContent = "";
      bubble("assistant", config.welcome_message);
      showHelp(false);
      say();
    }

    // Also picks up replies typed by staff in the dashboard.
    async function sync() {
      if (!id || busy) return;
      const chat = id;
      try {
        const messages = await json(`/conversations/${chat}/messages`);
        if (chat === id && !busy) render(messages);
      } catch (e) {
        if (e.status === 404 && chat === id) forget();
      }
    }

    function offerHuman(failed) {
      human.textContent = failed ? "Talk to a human" : "Contact human support";
      human.className = failed ? "primary talk" : "plain";
    }

    function showHelp(visible) {
      help.hidden = !visible;
      composer.hidden = visible;
      human.hidden = visible;
      if (visible) fields.name.focus();
    }

    function setBusy(value) {
      busy = value;
      submit.disabled = restart.disabled = human.disabled = request.disabled = value;
    }

    async function ensureConversation() {
      if (!id) {
        id = (await json("/conversations", "POST")).id;
        store.set(id);
      }
    }

    async function stream(content, view) {
      const res = await send(`/conversations/${id}/chat`, "POST", { content });
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const blocks = buffer.split("\n\n");
        buffer = blocks.pop();
        for (const block of blocks) {
          const event = /^event: (.*)$/m.exec(block)?.[1];
          const data = JSON.parse(/^data: (.*)$/m.exec(block)?.[1] || "null");
          if (!event || !data) continue;
          if (event === "delta") {
            if (!view.started) view.text.textContent = "";
            view.started = true;
            view.text.textContent += data.text;
            scroll();
          } else if (event === "error") {
            offerHuman(true);
            fields.issue.value = content;
            throw new Error(data.message);
          } else if (event === "done") {
            view.text.textContent = data.content;
            if (data.backup) view.meta.append("Backup reply");
            rating(view.meta, data.message_id);
            return data;
          }
        }
      }
      throw new Error("The reply was interrupted. Please try again.");
    }

    composer.onsubmit = async (e) => {
      e.preventDefault();
      const content = input.value.trim();
      if (!content || busy) return;
      setBusy(true);
      say();
      offerHuman(false);
      input.value = "";
      const mine = bubble("customer", content);
      const reply = bubble("assistant", "Typing…");
      let offer = false;
      try {
        await ensureConversation();
        const result = await stream(content, reply);
        offer = result.escalate;
        if (!result.answered) {
          offerHuman(true);
          fields.issue.value = content;
        }
      } catch (err) {
        reply.node.remove();
        // 404/409: the saved chat was deleted or closed. 429/422: the message was not accepted.
        if (err.status === 404 || err.status === 409) forget();
        if (err.status) {
          mine.node.remove();
          input.value = content;
        }
        say(err.message, true);
      }
      setBusy(false);
      shown = ""; // redraw from the server on the next sync
      if (offer) say("Need more help? Our support team can take a look.");
    };

    help.onsubmit = async (e) => {
      e.preventDefault();
      if (busy) return;
      setBusy(true);
      say();
      try {
        await ensureConversation();
        const body = { conversation_id: id };
        for (const [key, node] of Object.entries(fields)) body[key] = node.value;
        const { message } = await json("/escalations", "POST", body);
        help.reset();
        showHelp(false);
        say(message);
      } catch (err) {
        if (err.status === 404) forget();
        say(err.message, true);
      }
      setBusy(false);
    };

    let timer;
    function toggle(open) {
      panel.hidden = !open;
      launcher.setAttribute("aria-expanded", String(open));
      clearInterval(timer);
      if (!open) return launcher.focus();
      if (!loaded) {
        loaded = true;
        bubble("assistant", config.welcome_message);
      }
      void sync();
      timer = setInterval(() => { if (!document.hidden) void sync(); }, 5000);
      input.focus();
      scroll();
    }

    launcher.onclick = () => toggle(panel.hidden);
    close.onclick = () => toggle(false);
    restart.onclick = forget;
    human.onclick = () => showHelp(true);
    cancel.onclick = () => showHelp(false);
    panel.onkeydown = (e) => { if (e.key === "Escape") toggle(false); };
  }

  async function start() {
    try {
      build(await json("/widget/config"));
    } catch (e) {
      console.warn("Support chat widget could not load:", e.message);
    }
  }
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", start);
  else void start();
})();
