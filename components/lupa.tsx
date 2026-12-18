"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { LupaCat, type Reaction } from "./lupa-engine";

// Lupa, ReturnSignal's kitten. She lives on the page's cards (see lupa-engine.ts). One click pets her, holding drags her,
// and a double click or double tap opens "Ask Lupa": she sits up in her glasses and answers questions about the app.

const HIDE_KEY = "rs-lupa-hidden";
const HINT_KEY = "rs-lupa-hint";
const CHAT_KEY = "rs-lupa-chat";

const TIPS: [RegExp, string][] = [
  [/^\/app$/, "The waterfall shows where every 100 you sell goes."],
  [/^\/app\/simulator/, "Try switching a courier in your worst city!"],
  [/^\/app\/cod/, "Parcels scoring 50+ are worth a call before they ship."],
  [/^\/app\/uploads/, "Messy files are fine. I ask about anything odd."],
  [/^\/app\/incidents/, "Your decisions here overrule the AI's."],
  [/^\/app\/approvals/, "Nothing gets sent without you."],
];

const STARTERS_APP = ["What is this page?", "Where do I upload my returns?", "What should I fix first?", "How do refused parcels work?"];
const STARTERS_SITE = ["What is ReturnSignal?", "How much does it cost?", "Who are you?"];

type Msg = { from: "me" | "lupa"; text: string; links?: { label: string; href: string }[] };

const store = {
  get(k: string) { try { return window.localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { window.localStorage.setItem(k, v); } catch { /* storage unavailable */ } },
  del(k: string) { try { window.localStorage.removeItem(k); } catch { /* storage unavailable */ } },
  sget(k: string) { try { return window.sessionStorage.getItem(k); } catch { return null; } },
  sset(k: string, v: string) { try { window.sessionStorage.setItem(k, v); } catch { /* storage unavailable */ } },
};

/** Other code can make Lupa react: lupa("jump") */
export function lupa(kind: Reaction) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("lupa", { detail: kind }));
}

export function Lupa({ mode = "app" }: { mode?: "app" | "landing" }) {
  const pathname = usePathname();
  const layerRef = useRef<SVGSVGElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const catRef = useRef<LupaCat | null>(null);
  const [ready, setReady] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [chat, setChat] = useState(false);
  const hintTimer = useRef(0);

  const say = useCallback((text: string, ms = 6000) => {
    window.clearTimeout(hintTimer.current);
    setHint(text);
    hintTimer.current = window.setTimeout(() => setHint(null), ms);
  }, []);

  useEffect(() => { setHidden(store.get(HIDE_KEY) === "1"); setReady(true); }, []);

  // Her body and mind
  useEffect(() => {
    if (!ready || hidden || !layerRef.current) return;
    const cat = new LupaCat(layerRef.current, {
      onDouble: () => setChat(true),
      onHover: () => say("Double-tap me to ask a question", 3500),
      onPlace: (x, top) => {
        const el = hintRef.current;
        if (!el) return;
        const half = el.offsetWidth / 2;
        const left = Math.max(8, Math.min(window.innerWidth - el.offsetWidth - 8, x - half));
        el.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(Math.max(8, top - el.offsetHeight - 6))}px, 0)`;
        el.style.setProperty("--tail", `${Math.round(Math.max(14, Math.min(el.offsetWidth - 14, x - left)))}px`);
      },
    });
    catRef.current = cat;
    const on = (e: Event) => cat.react((e as CustomEvent<Reaction>).detail);
    window.addEventListener("lupa", on);
    if (!store.sget(HINT_KEY)) {
      store.sset(HINT_KEY, "1");
      window.setTimeout(() => say("Hi, I'm Lupa! Double-tap me to ask a question.", 8000), 3500);
    }
    return () => { window.removeEventListener("lupa", on); cat.destroy(); catRef.current = null; };
  }, [ready, hidden, say]);

  // In the chat she's in the panel, not on the page.
  useEffect(() => { catRef.current?.setHidden(chat); if (chat) setHint(null); }, [chat]);

  // After each page change: react to what the last action did, maybe share a tip
  useEffect(() => {
    if (!ready || hidden) return;
    const id = window.setTimeout(() => {
      const cat = catRef.current;
      if (!cat || mode !== "app") return;
      const err = document.querySelector('[data-flash="error"]');
      const ok = document.querySelector<HTMLElement>('[data-flash="ok"]');
      const text = (ok?.innerText ?? "").toLowerCase();
      if (err) cat.react("shake");
      else if (/payment received|you are now on/.test(text)) cat.react("coin");
      else if (/delet|remov|revok|disconnect/.test(text)) cat.react("poof");
      else if (/refus/.test(text)) cat.react("sad");
      else if (ok) cat.react("jump");
      else if (/Reading your question|planning the query/.test(document.body.innerText)) cat.react("thinking");
      const tip = TIPS.find(([re]) => re.test(pathname))?.[1];
      const key = `rs-lupa-tip:${pathname}`;
      if (tip && !store.sget(key)) { store.sset(key, "1"); window.setTimeout(() => say(tip, 6000), 9000); }
    }, 400);
    return () => window.clearTimeout(id);
  }, [pathname, mode, ready, hidden, say]);

  // What the seller is doing right now
  useEffect(() => {
    if (mode !== "app") return;
    const onSubmit = (e: SubmitEvent) => {
      const cat = catRef.current;
      if (!cat) return;
      const form = e.target as HTMLFormElement;
      if (form.closest(".lupa-chat")) return;
      const btn = (e.submitter as HTMLElement | null)?.innerText?.trim().toLowerCase() ?? "";
      if (form.querySelector('input[type="file"]')) cat.react("carry");
      else if (form.querySelector('input[name="question"]') || btn === "ask") cat.react("thinking");
      else if (btn === "refused") cat.react("sad");
      else if (btn === "delivered") cat.react("jump");
    };
    document.addEventListener("submit", onSubmit, true);
    return () => document.removeEventListener("submit", onSubmit, true);
  }, [mode]);

  if (!ready) return null;
  if (hidden) {
    return mode === "app" ? (
      <button type="button" className="lupa-paw" onClick={() => { store.del(HIDE_KEY); setHidden(false); }} aria-label="Bring Lupa back">Show Lupa</button>
    ) : null;
  }
  return (
    <>
      <svg ref={layerRef} className="lupa-layer" aria-label="Lupa the kitten. Double-click her to ask a question." role="img" />
      <div ref={hintRef} className={`lupa-hint ${hint && !chat ? "on" : ""}`} role="status" aria-live="polite">{hint}</div>
      {!chat && <button type="button" className="lupa-ask-fab" onClick={() => setChat(true)}>Ask Lupa</button>}
      {chat && (
        <LupaChat mode={mode} path={pathname} onClose={() => setChat(false)}
          onHide={() => { setChat(false); store.set(HIDE_KEY, "1"); setHidden(true); }} />
      )}
    </>
  );
}

function LupaChat({ mode, path, onClose, onHide }: { mode: "app" | "landing"; path: string; onClose: () => void; onHide: () => void }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const puppet = useRef<LupaCat | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [msgs, setMsgs] = useState<Msg[]>(() => {
    try { return JSON.parse(window.sessionStorage.getItem(CHAT_KEY) ?? "[]") as Msg[]; } catch { return []; }
  });
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!svgRef.current) return;
    const p = new LupaCat(svgRef.current, { puppet: { x: 58, y: 114, scale: 1.25 }, glasses: true });
    p.act("prof");
    puppet.current = p;
    inputRef.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("keydown", esc); p.destroy(); };
  }, []);

  useEffect(() => {
    try { window.sessionStorage.setItem(CHAT_KEY, JSON.stringify(msgs.slice(-20))); } catch { /* storage unavailable */ }
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs, busy]);

  const send = async (q: string) => {
    const question = q.trim();
    if (!question || busy) return;
    setText("");
    setMsgs((m) => [...m, { from: "me", text: question }]);
    setBusy(true);
    puppet.current?.act("think");
    let reply: Msg = { from: "lupa", text: "Mrrp. Something went wrong on my side. Try again in a moment?" };
    try {
      const main = document.querySelector("main");
      const pageText = (main?.innerText ?? document.body.innerText).replace(/\s+/g, " ").slice(0, 2500);
      const res = await fetch("/api/lupa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, page: path, pageText }),
      });
      const data = (await res.json()) as { answer?: string; error?: string; links?: Msg["links"] } | null;
      if (data?.answer) reply = { from: "lupa", text: data.answer, links: data.links };
      else if (data?.error) reply = { from: "lupa", text: data.error };
    } catch { /* keep the apology */ }
    setMsgs((m) => [...m, reply]);
    setBusy(false);
    puppet.current?.act("prof", Math.min(4000, 600 + reply.text.length * 30));
  };

  const starters = mode === "app" ? STARTERS_APP : STARTERS_SITE;
  return (
    <section className="lupa-chat" role="dialog" aria-label="Ask Lupa">
      <header className="lupa-chat-head">
        <svg ref={svgRef} className="lupa-chat-cat" viewBox="0 0 150 120" aria-hidden="true" />
        <div className="lupa-chat-title">
          <h2>Ask Lupa</h2>
          <p>{mode === "app" ? "Where things are, what a page means, what to do next." : "Questions about ReturnSignal."}</p>
        </div>
        <div className="lupa-chat-tools">
          <button type="button" onClick={onClose} aria-label="Close chat" className="lupa-x">×</button>
          <button type="button" onClick={onHide} className="lupa-hide">Hide Lupa</button>
        </div>
      </header>
      <div ref={listRef} className="lupa-chat-list">
        {msgs.length === 0 && (
          <div className="lupa-msg lupa">
            <p>Mrrp! I nap on your cards, but I also know my way around. Ask me anything about ReturnSignal.</p>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`lupa-msg ${m.from}`}>
            <p>{m.text}</p>
            {m.links && m.links.length > 0 && (
              <div className="lupa-links">
                {m.links.map((l) => <Link key={l.href + l.label} href={l.href} onClick={onClose}>{l.label}</Link>)}
              </div>
            )}
          </div>
        ))}
        {busy && <div className="lupa-msg lupa typing" aria-label="Lupa is thinking"><span /><span /><span /></div>}
      </div>
      {msgs.length < 2 && (
        <div className="lupa-starters">
          {starters.map((s) => <button key={s} type="button" onClick={() => void send(s)} disabled={busy}>{s}</button>)}
        </div>
      )}
      <form className="lupa-chat-form" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} maxLength={400} placeholder="Ask Lupa a question" aria-label="Your question" />
        <button type="submit" disabled={busy || !text.trim()}>Ask</button>
      </form>
    </section>
  );
}
