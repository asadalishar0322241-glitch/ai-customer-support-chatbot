import { useEffect, useState, type ReactElement } from "react";
import Analytics from "./pages/Analytics";
import Chat from "./pages/Chat";
import { FAQs, Knowledge } from "./pages/Content";
import Conversations from "./pages/Conversations";
import Integration from "./pages/Integration";
import Overview from "./pages/Overview";
import Settings from "./pages/Settings";
import Support from "./pages/Support";

const pages: Record<string, [string, () => ReactElement]> = {
  overview: ["Overview", Overview],
  chat: ["Live Chat", Chat],
  conversations: ["Conversations", Conversations],
  knowledge: ["Knowledge Base", Knowledge],
  faqs: ["FAQ Management", FAQs],
  settings: ["Chatbot Settings", Settings],
  analytics: ["Analytics", Analytics],
  support: ["Human Support", Support],
  integration: ["Integration Settings", Integration],
};

// Addresses look like #/conversations/<id>
const route = () => location.hash.replace(/^#\/?/, "").split("/")[0];

export default function App() {
  const [current, setCurrent] = useState(route);
  const [menu, setMenu] = useState(false);
  const [dark, setDark] = useState(
    () => (localStorage.getItem("theme") ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark",
  );
  useEffect(() => {
    const change = () => {
      setCurrent(route());
      setMenu(false);
    };
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
  }, [dark]);

  const key = pages[current] ? current : "overview";
  const [title, Page] = pages[key];

  return (
    <div className="min-h-screen lg:flex">
      <aside className="border-b border-slate-200 bg-white lg:sticky lg:top-0 lg:h-screen lg:w-60 lg:shrink-0 lg:border-r lg:border-b-0 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between p-4">
          <span className="font-semibold">AI Support</span>
          <button className="btn lg:hidden" aria-expanded={menu} onClick={() => setMenu(!menu)}>Menu</button>
        </div>
        <nav className={`${menu ? "block" : "hidden"} space-y-1 px-3 pb-3 lg:block`}>
          {Object.entries(pages).map(([path, [name]]) => (
            <a
              key={path}
              href={`#/${path}`}
              aria-current={path === key ? "page" : undefined}
              className={`block rounded-lg px-3 py-2 text-sm font-medium ${path === key ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}
            >
              {name}
            </a>
          ))}
          <button
            className="btn mt-4 w-full"
            onClick={() => {
              setDark(!dark);
              localStorage.setItem("theme", dark ? "light" : "dark");
            }}
          >
            {dark ? "Light mode" : "Dark mode"}
          </button>
        </nav>
      </aside>
      <main className="min-w-0 flex-1 space-y-4 p-4 lg:p-8">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <Page />
      </main>
    </div>
  );
}
