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
  const inApp = mode === "app";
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
      // The chat lives inside the product only; on the public site a double-click just makes her hop.
      onDouble: () => (inApp ? setChat(true) : cat.react("jump")),
      onHover: () => { if (inApp) say("Double-tap me to ask a question", 3500); },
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
    if (inApp && !store.sget(HINT_KEY)) {
      store.sset(HINT_KEY, "1");
      window.setTimeout(() => say("Hi, I'm Lupa! Double-tap me to ask a question.", 8000), 3500);
    }
    return () => { window.removeEventListener("lupa", on); cat.destroy(); catRef.current = null; };
  }, [ready, hidden, say, inApp]);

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
      <svg ref={layerRef} className="lupa-layer" aria-label={inApp ? "Lupa the kitten. Double-click her to ask a question." : "Lupa the kitten"} role="img" />
      <div ref={hintRef} className={`lupa-hint ${hint && !chat ? "on" : ""}`} role="status" aria-live="polite">{hint}</div>
      {inApp && !chat && <AskLupaButton onClick={() => setChat(true)} />}
      {inApp && chat && (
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

/** The corner button: Lupa's face peeking over the top of a glowing pill, paws on its edge. */
function AskLupaButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="lupa-fab" onClick={onClick} aria-label="Ask Lupa a question">
      <svg className="lupa-fab-cat" viewBox="0 0 64 50" aria-hidden>
        <defs>
          <linearGradient id="lf-fur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7a7e8d" /><stop offset="1" stopColor="#4a4d58" /></linearGradient>
        </defs>
        <g className="lupa-fab-ear l"><path d="M13 27 Q9 7 16 4 Q25 10 28 19 Z" fill="#5d606d" /><path d="M15.5 23 Q13 11 17 8.5 Q22.5 12.5 24.5 19 Z" fill="#f4b2c8" /></g>
        <g className="lupa-fab-ear r"><path d="M51 27 Q55 7 48 4 Q39 10 36 19 Z" fill="#5d606d" /><path d="M48.5 23 Q51 11 47 8.5 Q41.5 12.5 39.5 19 Z" fill="#f4b2c8" /></g>
        <path d="M32 14 C47 14 55 24 55 35 C55 41 51 46 47 48 L17 48 C13 46 9 41 9 35 C9 24 17 14 32 14 Z" fill="url(#lf-fur)" />
        <path d="M9.5 36 l-4 1.5 l4 1.5 M54.5 36 l4 1.5 l-4 1.5" fill="#5d606d" />
        <path d="M28 17.5 q1 3 0 5.5 M32 17 l0 6 M36 17.5 q-1 3 0 5.5" stroke="#3b3e47" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        <ellipse cx="32" cy="41" rx="10" ry="6.5" fill="#ece9f2" />
        <ellipse cx="18" cy="38.5" rx="3.6" ry="2" fill="#f7a8c8" opacity=".45" />
        <ellipse cx="46" cy="38.5" rx="3.6" ry="2" fill="#f7a8c8" opacity=".45" />
        <g className="lupa-fab-eyes">
          {[23, 41].map((cx) => (
            <g key={cx}>
              <ellipse cx={cx} cy="31" rx="5" ry="5.6" fill="#f2c14e" stroke="#1d1e24" strokeWidth=".9" />
              <ellipse cx={cx} cy="32.4" rx="4" ry="3" fill="#f7d77c" opacity=".55" />
              <ellipse className="lupa-fab-pupil" cx={cx} cy="31" rx="2.4" ry="4.5" fill="#121318" />
              <circle cx={cx - 1.7} cy="28.6" r="1.6" fill="#fff" />
              <circle cx={cx + 1.6} cy="33" r=".7" fill="#fff" opacity=".9" />
            </g>
          ))}
        </g>
        <path d="M30.3 37.2 L33.7 37.2 L32 39.3 Z" fill="#e98aa4" />
        <path d="M32 39.4 q-.5 2 -2.8 1.9 M32 39.4 q.5 2 2.8 1.9" stroke="#1d1e24" strokeWidth=".8" fill="none" strokeLinecap="round" />
        <path d="M22 40 L8 38 M22 42 L9 44 M42 40 L56 38 M42 42 L55 44" stroke="#d8d4e0" strokeWidth=".6" opacity=".8" />
      </svg>
      <svg className="lupa-fab-paws" viewBox="0 0 64 12" aria-hidden>
        {[20, 44].map((cx) => (
          <g key={cx}>
            <ellipse cx={cx} cy="6" rx="6.5" ry="5" fill="#ece9f2" />
            <path d={`M${cx - 2.2} 8.5 l0 -2.4 M${cx + 2.2} 8.5 l0 -2.4`} stroke="#b9b6c2" strokeWidth=".9" strokeLinecap="round" />
          </g>
        ))}
      </svg>
      <span className="lupa-fab-pill">
        <span className="lupa-fab-in">
          <span className="lupa-fab-text">Ask Lupa</span>
          <span className="lupa-fab-sub">your shop&apos;s AI kitten</span>
        </span>
      </span>
    </button>
  );
}
