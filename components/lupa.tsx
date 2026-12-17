"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

// Lupa, ReturnSignal's kitten. She roams the page and lives her own little life (grooming, yawning, scratching,
// napping, playing with yarn, chasing butterflies), and she reacts to what the seller does: uploads, edits,
// deletes, questions to the AI, refused parcels, errors, payments. Click her for a menu, drag her anywhere.
// Purely decorative: she never blocks the page, hides with one click and stays still for reduced-motion users.

type Pose =
  | "idle" | "walk" | "wave" | "pet" | "tilt" | "stretch" | "sleep" | "jump" | "poof" | "back" | "thinking" | "carry"
  | "shake" | "sad" | "coin" | "groom" | "yawn" | "scratch" | "bat" | "eat" | "held" | "land" | "watch" | "pounce" | "wag";

const COATS = ["#4a4d57", "#6b6f7c", "#3a3550", "#55606e"];
const HIDE_KEY = "rs-lupa-hidden";
const SEEN_KEY = "rs-lupa-seen";
const SPEED = 95; // px a second

const TIPS: [RegExp, string][] = [
  [/^\/$/, "Psst. Watch where each order ends up. That's where the money goes."],
  [/^\/app$/, "The waterfall shows where every 100 you sell goes. Red is returns and refusals."],
  [/^\/app\/ask/, "Ask me anything about your orders: which city, which courier, which month."],
  [/^\/app\/simulator/, "Try switching a courier in your worst city. I'll wait!"],
  [/^\/app\/cod/, "Parcels scoring 50+ are worth a phone call before they ship."],
  [/^\/app\/uploads/, "Messy files are fine. I'll ask about anything odd before importing."],
  [/^\/app\/incidents/, "Your decisions in the review queue overrule the AI's."],
  [/^\/app\/findings/, "Findings are sorted by what they cost you each month."],
  [/^\/app\/approvals/, "Nothing gets sent without you. Approving just marks it ready."],
  [/^\/app\/profit/, "Products in red lose money after delivery, fees and returns."],
  [/^\/app\/stock/, "Restock dates already count supplier lead times."],
  [/^\/app\/api/, "Keys are shown once. Copy yours somewhere safe!"],
  [/^\/app\/settings/, "Click me and press Hide if I'm in the way. I won't mind. Much."],
];

const store = {
  get(k: string) { try { return window.localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { window.localStorage.setItem(k, v); } catch { /* storage unavailable */ } },
  del(k: string) { try { window.localStorage.removeItem(k); } catch { /* storage unavailable */ } },
  sget(k: string) { try { return window.sessionStorage.getItem(k); } catch { return null; } },
  sset(k: string, v: string) { try { window.sessionStorage.setItem(k, v); } catch { /* storage unavailable */ } },
};
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const catW = () => (window.innerWidth < 768 ? 70 : 100);

/** Other code can make Lupa react: lupa("jump") */
export function lupa(pose: Pose) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("lupa", { detail: pose }));
}

type Pt = { x: number; y: number };

export function Lupa({ mode = "app" }: { mode?: "app" | "landing" }) {
  const pathname = usePathname();
  const [hidden, setHidden] = useState(false);
  const [ready, setReady] = useState(false);
  const [pose, setPose] = useState<Pose>("idle");
  const [bubble, setBubble] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [face, setFace] = useState<"left" | "right">("left");
  const [coat, setCoat] = useState(0);
  const [pos, setPos] = useState<Pt>({ x: 0, y: 0 });
  const [moveMs, setMoveMs] = useState(0);
  const [ball, setBall] = useState<{ p: Pt; ms: number; rolling: boolean } | null>(null);
  const [fly, setFly] = useState<{ p: Pt; ms: number } | null>(null);
  const [fish, setFish] = useState<{ p: Pt; eaten: boolean } | null>(null);

  const svgRef = useRef<SVGSVGElement>(null);
  const posRef = useRef<Pt>({ x: 0, y: 0 });
  const faceRef = useRef<"left" | "right">("left");
  const busy = useRef(false);
  const run = useRef(0);
  const lastInput = useRef(Date.now());
  const hiddenAt = useRef(0);
  const look = useRef<Pt | null>(null);
  const drag = useRef<{ dx: number; dy: number; moved: boolean; sx: number; sy: number } | null>(null);
  const reduce = useRef(false);
  const menuOpen = useRef(false);

  const turn = (f: "left" | "right") => { faceRef.current = f; setFace(f); };
  const bounds = () => { const w = catW(); return { minX: 8, maxX: window.innerWidth - w - 8, minY: 70, maxY: window.innerHeight - w - 6, w }; };
  const clamp = (p: Pt): Pt => { const b = bounds(); return { x: Math.max(b.minX, Math.min(b.maxX, p.x)), y: Math.max(b.minY, Math.min(b.maxY, p.y)) }; };
  const place = useCallback((p: Pt, ms = 0) => { posRef.current = p; setMoveMs(ms); setPos(p); }, []);

  /** Stop whatever she is doing and stand still where she is. */
  const halt = () => {
    ++run.current;
    busy.current = false;
    look.current = null;
    setBall(null); setFly(null); setFish(null);
    const el = svgRef.current?.parentElement;
    if (el) { const r = el.getBoundingClientRect(); place({ x: r.left, y: r.top }); }
    setPose("idle");
  };

  const walkTo = useCallback(async (to: Pt, token: number) => {
    const t = clamp(to);
    const from = posRef.current;
    const dist = Math.hypot(t.x - from.x, t.y - from.y);
    if (dist < 4 || run.current !== token) return;
    turn(t.x < from.x ? "left" : "right");
    setPose("walk");
    const ms = reduce.current ? 0 : (dist / SPEED) * 1000;
    place(t, ms);
    await sleep(ms);
    if (run.current === token) setPose("idle");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place]);

  const hold = useCallback(async (p: Pose, ms: number, token: number) => {
    if (run.current !== token) return;
    setPose(p);
    await sleep(ms);
    if (run.current === token) setPose("idle");
  }, []);

  const start = useCallback(async (fn: (token: number) => Promise<void>) => {
    const token = ++run.current;
    busy.current = true;
    setBall(null); setFly(null); setFish(null); look.current = null;
    // Freeze her where she is if she was mid-walk.
    const el = svgRef.current?.parentElement;
    if (el) {
      const r = el.getBoundingClientRect();
      if (Math.abs(r.left - posRef.current.x) > 3 || Math.abs(r.top - posRef.current.y) > 3) place({ x: r.left, y: r.top });
    }
    try { await fn(token); } finally {
      if (run.current === token) { busy.current = false; setPose("idle"); look.current = null; setBall(null); setFly(null); setFish(null); }
    }
  }, [place]);

  const react = useCallback((p: Pose) => {
    const ms: Partial<Record<Pose, number>> = { pet: 2200, wave: 1800, tilt: 1300, stretch: 1700, shake: 1100, sad: 2400, coin: 1800, jump: 1500, thinking: 4500, carry: 3000 };
    if (p === "poof") { void start(async (t) => { await hold("poof", 850, t); await hold("back", 750, t); }); return; }
    void start((t) => hold(p, ms[p] ?? 1600, t));
  }, [start, hold]);

  const activities = useCallback((): Record<string, (t: number) => Promise<void>> => ({
    wander: async (t) => { const b = bounds(); await walkTo({ x: rand(b.minX, b.maxX), y: rand(Math.max(b.minY, b.maxY - 260), b.maxY) }, t); },
    explore: async (t) => { const b = bounds(); await walkTo({ x: rand(b.minX, b.maxX), y: rand(b.minY, b.maxY) }, t); await hold("tilt", 1200, t); },
    groom: (t) => hold("groom", 3600, t),
    yawn: async (t) => { await hold("yawn", 1600, t); await hold("stretch", 1600, t); },
    scratch: (t) => hold("scratch", 2200, t),
    wag: (t) => hold("wag", 2600, t),
    play: async (t) => {
      const b = bounds();
      const me = posRef.current;
      let p: Pt = { x: me.x + (faceRef.current === "left" ? -30 : b.w + 4), y: me.y + b.w - 30 };
      p = { x: Math.max(4, Math.min(window.innerWidth - 30, p.x)), y: p.y };
      setBall({ p, ms: 0, rolling: false }); look.current = p;
      await hold("watch", 900, t);
      for (let i = 0; i < 3 && run.current === t; i++) {
        turn(p.x < posRef.current.x + b.w / 2 ? "left" : "right");
        await hold("bat", 380, t);
        const dir = p.x < posRef.current.x + b.w / 2 ? -1 : 1;
        const np = { x: p.x + dir * rand(120, 260), y: p.y + rand(-60, 60) };
        if (np.x < 10 || np.x > window.innerWidth - 40) np.x = p.x - dir * rand(120, 220);
        p = { x: Math.max(10, Math.min(window.innerWidth - 40, np.x)), y: Math.max(b.minY + 60, Math.min(window.innerHeight - 36, np.y)) };
        const ms = reduce.current ? 0 : 900;
        setBall({ p, ms, rolling: true }); look.current = p;
        await sleep(ms);
        if (run.current !== t) return;
        setBall({ p, ms: 0, rolling: false });
        const right = p.x > posRef.current.x;
        await walkTo({ x: right ? p.x - b.w + 6 : p.x + 26, y: p.y - b.w + 30 }, t);
      }
      await hold("jump", 1000, t);
    },
    butterfly: async (t) => {
      const b = bounds();
      let p: Pt = { x: rand(b.minX, b.maxX), y: rand(b.minY, b.minY + 160) };
      setFly({ p, ms: 0 }); look.current = p;
      turn(p.x < posRef.current.x ? "left" : "right");
      await hold("watch", 1400, t);
      for (let i = 0; i < 4 && run.current === t; i++) {
        p = { x: rand(b.minX, b.maxX), y: rand(b.minY, b.maxY + 40) };
        setFly({ p, ms: reduce.current ? 0 : 1400 }); look.current = p;
        await walkTo({ x: p.x - b.w / 2, y: p.y - 20 }, t);
      }
      await hold("pounce", 650, t);
      if (run.current !== t) return;
      setFly({ p: { x: p.x + 300, y: -80 }, ms: 1500 }); look.current = { x: p.x + 300, y: -80 };
      await hold("tilt", 1500, t);
    },
    nap: async (t) => { await hold("yawn", 1500, t); await hold("sleep", 14000, t); await hold("stretch", 1600, t); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [walkTo, hold]);

  const doThing = useCallback((name: string) => { const a = activities()[name]; if (a) void start(a); }, [activities, start]);

  const treat = useCallback(() => {
    void start(async (t) => {
      const me = posRef.current;
      const w = catW();
      const p = { x: me.x + (faceRef.current === "left" ? w * 0.18 : w * 0.5), y: me.y + w * 0.55 };
      setFish({ p, eaten: false });
      await hold("tilt", 600, t);
      if (run.current !== t) return;
      setPose("eat");
      await sleep(1200);
      if (run.current !== t) return;
      setFish({ p, eaten: true });
      await hold("eat", 900, t);
      await hold("pet", 1500, t);
    });
  }, [start, hold]);

  // Mount
  useEffect(() => {
    reduce.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setHidden(store.get(HIDE_KEY) === "1");
    const b = bounds();
    place({ x: mode === "landing" ? b.maxX - 40 : b.maxX - 10, y: b.maxY });
    setReady(true);
    const onResize = () => place(clamp(posRef.current));
    window.addEventListener("resize", onResize);
    if (!store.sget(SEEN_KEY)) {
      store.sset(SEEN_KEY, "1");
      setTimeout(() => { react("wave"); setBubble("Hi, I'm Lupa! Click me to play, or drag me anywhere."); setTimeout(() => setBubble(null), 7000); }, 900);
    }
    return () => window.removeEventListener("resize", onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Her own life
  useEffect(() => {
    if (hidden || !ready || reduce.current) return;
    const pick = () => {
      if (busy.current || document.hidden || drag.current || menuOpen.current) return;
      if (Date.now() - lastInput.current > 60000) { doThing("nap"); return; }
      const r = Math.random();
      doThing(r < 0.28 ? "wander" : r < 0.4 ? "explore" : r < 0.52 ? "groom" : r < 0.63 ? "play" : r < 0.72 ? "butterfly" : r < 0.8 ? "yawn" : r < 0.88 ? "scratch" : "wag");
    };
    const id = setInterval(pick, 7000);
    const first = setTimeout(pick, 3500);
    return () => { clearInterval(id); clearTimeout(first); };
  }, [hidden, ready, doThing]);

  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => {
      const el = svgRef.current?.parentElement;
      if (el && !el.contains(e.target as Node)) { menuOpen.current = false; setMenu(false); }
    };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { menuOpen.current = false; setMenu(false); } };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); };
  }, [menu]);

  useEffect(() => {
    const on = (e: Event) => react((e as CustomEvent<Pose>).detail);
    window.addEventListener("lupa", on);
    return () => window.removeEventListener("lupa", on);
  }, [react]);

  // After each page change: read what the last action did, maybe share a tip
  useEffect(() => {
    setBubble(null); setMenu(false); menuOpen.current = false;
    const id = setTimeout(() => {
      if (mode === "app") {
        const err = document.querySelector('[data-flash="error"]');
        const ok = document.querySelector<HTMLElement>('[data-flash="ok"]');
        const text = (ok?.innerText ?? "").toLowerCase();
        if (err) react("shake");
        else if (/payment received|you are now on/.test(text)) react("coin");
        else if (/delet|remov|revok|disconnect/.test(text)) react("poof");
        else if (/refus/.test(text)) react("sad");
        else if (/saved|updated|changed|renamed|recorded|added|connected|approved/.test(text)) { setCoat((c) => (c + 1) % COATS.length); react("jump"); setTimeout(() => setCoat(0), 2500); }
        else if (ok) react("jump");
        else if (/Reading your question|planning the query/.test(document.body.innerText)) react("thinking");
      }
      const tip = TIPS.find(([re]) => re.test(pathname))?.[1];
      const key = `rs-lupa-tip:${pathname}`;
      if (tip && !store.sget(key)) {
        store.sset(key, "1");
        setTimeout(() => setBubble(tip), 6000);
        setTimeout(() => setBubble((b) => (b === tip ? null : b)), 15000);
      }
    }, 350);
    return () => clearTimeout(id);
  }, [pathname, mode, react]);

  // What the seller is doing right now
  useEffect(() => {
    if (mode !== "app") return;
    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement;
      const btn = (e.submitter as HTMLElement | null)?.innerText?.trim().toLowerCase() ?? "";
      if (form.querySelector('input[type="file"]')) react("carry");
      else if (form.querySelector('input[name="question"]') || btn === "ask") react("thinking");
      else if (btn === "refused") react("sad");
      else if (btn === "delivered") react("jump");
    };
    document.addEventListener("submit", onSubmit, true);
    return () => document.removeEventListener("submit", onSubmit, true);
  }, [mode, react]);

  // Eyes follow the cursor (or the toy); wake on input; stretch after time away
  useEffect(() => {
    let cursor: Pt = { x: 0, y: 0 };
    const aim = () => {
      const svg = svgRef.current;
      if (!svg) return;
      const target = look.current ?? cursor;
      const r = svg.getBoundingClientRect();
      const dx = Math.max(-1, Math.min(1, (target.x - (r.left + r.width / 2)) / 260));
      const dy = Math.max(-1, Math.min(1, (target.y - (r.top + r.height * 0.45)) / 260));
      const flip = faceRef.current === "left" ? -1 : 1;
      svg.querySelectorAll(".l-pup").forEach((p) => p.setAttribute("transform", `translate(${dx * 6 * flip} ${dy * 5})`));
    };
    const move = (e: MouseEvent) => {
      cursor = { x: e.clientX, y: e.clientY };
      lastInput.current = Date.now();
    };
    const key = () => { lastInput.current = Date.now(); };
    const vis = () => {
      if (document.hidden) hiddenAt.current = Date.now();
      else if (hiddenAt.current && Date.now() - hiddenAt.current > 60000) react("stretch");
    };
    const tick = setInterval(aim, 120);
    window.addEventListener("mousemove", move, { passive: true });
    window.addEventListener("keydown", key);
    document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(tick); window.removeEventListener("mousemove", move); window.removeEventListener("keydown", key); document.removeEventListener("visibilitychange", vis); };
  }, [react]);

  // Pick her up and drop her anywhere; a click without moving opens her menu
  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const r = e.currentTarget.parentElement!.getBoundingClientRect();
    drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false, sx: e.clientX, sy: e.clientY };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6) {
      d.moved = true; ++run.current; busy.current = true; look.current = null;
      setBall(null); setFly(null); setFish(null); setMenu(false); setBubble(null); setPose("held");
    }
    if (d.moved) place({ x: e.clientX - d.dx, y: e.clientY - d.dy });
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    lastInput.current = Date.now();
    if (d.moved) {
      place(clamp(posRef.current), 250);
      void start((t) => hold("land", 500, t));
    } else {
      setBubble(null);
      if (menuOpen.current) { menuOpen.current = false; setMenu(false); }
      else { halt(); menuOpen.current = true; setMenu(true); setPose("tilt"); }
    }
  };

  if (!ready) return null;
  if (hidden) {
    return mode === "app" ? (
      <button type="button" className="lupa-paw" onClick={() => { store.del(HIDE_KEY); setHidden(false); react("wave"); }} aria-label="Bring Lupa back">Show Lupa</button>
    ) : null;
  }

  const fill = COATS[coat];
  const tr = (p: Pt, ms: number) => ({ transform: `translate3d(${p.x}px, ${p.y}px, 0)`, transition: ms ? `transform ${ms}ms linear` : "none" });
  const menuDo = (f: () => void) => () => { menuOpen.current = false; setMenu(false); lastInput.current = Date.now(); f(); };
  // Keep the menu and speech bubble on screen when she sits near an edge.
  const side = typeof window === "undefined" ? "mid" : pos.x < 160 ? "left" : pos.x > window.innerWidth - 260 ? "right" : "mid";

  return (
    <>
      {ball && (
        <div className="lupa-toy lupa-ball" style={{ ...tr(ball.p, ball.ms), transitionTimingFunction: "cubic-bezier(.2,.8,.3,1)", ["--roll" as string]: ball.rolling ? "running" : "paused" }} aria-hidden="true">
          <svg viewBox="0 0 30 30"><circle cx="13" cy="13" r="12" fill="#f0607e" stroke="#a83256" strokeWidth="1.5" /><path d="M4 9 Q13 15 22 8 M3 15 Q13 21 23 14 M9 2 Q6 13 10 24 M17 2 Q20 13 15 24" fill="none" stroke="#ffc2d4" strokeWidth="1.3" /><path d="M23 19 q5 3 3 9" fill="none" stroke="#f0607e" strokeWidth="1.5" /></svg>
        </div>
      )}
      {fly && (
        <div className="lupa-toy lupa-fly" style={{ ...tr(fly.p, fly.ms), transitionTimingFunction: "ease-in-out" }} aria-hidden="true">
          <svg viewBox="0 0 30 24"><g className="w"><path d="M15 12 Q4 0 2 8 Q1 15 15 12Z" fill="#8b8df9" /><path d="M15 12 Q26 0 28 8 Q29 15 15 12Z" fill="#8b8df9" /></g><g className="w w2"><path d="M15 12 Q6 22 9 23 Q14 22 15 12Z" fill="#f2c14e" /><path d="M15 12 Q24 22 21 23 Q16 22 15 12Z" fill="#f2c14e" /></g><rect x="14" y="7" width="2" height="11" rx="1" fill="#1d1e24" /></svg>
        </div>
      )}
      {fish && (
        <div className="lupa-toy lupa-fish" style={{ ...tr(fish.p, 0), opacity: fish.eaten ? 0 : 1 }} aria-hidden="true">
          <svg viewBox="0 0 34 20"><path d="M2 10 Q12 0 24 10 Q12 20 2 10Z" fill="#7fc8f2" stroke="#2f7fb0" strokeWidth="1.5" /><path d="M24 10 L33 3 L31 10 L33 17Z" fill="#7fc8f2" stroke="#2f7fb0" strokeWidth="1.5" /><circle cx="8" cy="9" r="1.6" fill="#1d1e24" /></svg>
        </div>
      )}
      <div className={`lupa ${face === "left" ? "lupa-face-left" : ""} ${pose === "held" ? "lupa-held" : ""}`} style={tr(pos, moveMs)}>
        {menu && (
          <div className={`lupa-menu lupa-at-${side}`} role="menu">
            <button type="button" role="menuitem" onClick={menuDo(() => react("pet"))}>Pet</button>
            <button type="button" role="menuitem" onClick={menuDo(treat)}>Treat</button>
            <button type="button" role="menuitem" onClick={menuDo(() => doThing("play"))}>Yarn</button>
            <button type="button" role="menuitem" onClick={menuDo(() => doThing("butterfly"))}>Butterfly</button>
            <button type="button" role="menuitem" onClick={menuDo(() => doThing("nap"))}>Nap</button>
            <button type="button" role="menuitem" onClick={menuDo(() => { ++run.current; busy.current = false; store.set(HIDE_KEY, "1"); setHidden(true); })}>Hide</button>
          </div>
        )}
        {!menu && bubble && <div className={`lupa-bubble lupa-at-${side}`} role="status" onClick={() => setBubble(null)}>{bubble}</div>}
        <svg ref={svgRef} viewBox="0 0 250 260" className={pose} role="button" aria-label="Lupa the kitten. Click for things to do with her, or drag her." tabIndex={0}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (menuOpen.current) { menuOpen.current = false; setMenu(false); } else { halt(); menuOpen.current = true; setMenu(true); } }
            if (e.key === "Escape") { menuOpen.current = false; setMenu(false); }
          }}>
          <g className="l-think"><ellipse cx="200" cy="34" rx="38" ry="24" fill="var(--color-raised)" stroke="var(--color-line-strong)" strokeWidth="2" /><circle cx="172" cy="66" r="7" fill="var(--color-raised)" stroke="var(--color-line-strong)" strokeWidth="2" /><circle className="l-td" cx="186" cy="34" r="4.5" fill="#8b8df9" /><circle className="l-td" cx="200" cy="34" r="4.5" fill="#8b8df9" /><circle className="l-td" cx="214" cy="34" r="4.5" fill="#8b8df9" /></g>
          <g className="l-zz"><text className="l-z" x="190" y="70" fontSize="18" fontWeight="600" fill="#8b8df9">z</text><text className="l-z" x="196" y="64" fontSize="22" fontWeight="600" fill="#8b8df9">z</text><text className="l-z" x="202" y="58" fontSize="26" fontWeight="600" fill="#8b8df9">Z</text></g>
          <g className="l-hearts"><path className="l-h" d="M60 70 c-6-8 -18-2 -12 6 l12 12 l12-12 c6-8 -6-14 -12-6z" fill="#f0607e" /><path className="l-h" d="M190 64 c-5-7 -15-2 -10 5 l10 10 l10-10 c5-7 -5-12 -10-5z" fill="#f7a8c8" /><path className="l-h" d="M125 34 c-5-7 -15-2 -10 5 l10 10 l10-10 c5-7 -5-12 -10-5z" fill="#f0607e" /></g>
          <g className="l-coin"><circle cx="125" cy="64" r="15" fill="#f2c14e" stroke="#a8791a" strokeWidth="3" /><text x="125" y="70" textAnchor="middle" fontSize="15" fontWeight="600" fill="#a8791a">Rs</text></g>
          <g className="l-flip">
            <g className="l-all">
              <path className="l-tail" d="M170 232 Q222 228 218 182 Q216 160 200 168 Q206 202 166 212Z" fill={fill} stroke="#1d1e24" strokeWidth="3" strokeLinejoin="round" />
              <path d="M78 246 Q70 190 125 184 Q180 190 172 246Z" fill={fill} stroke="#1d1e24" strokeWidth="3" />
              <path d="M100 246 Q100 206 125 204 Q150 206 150 246Z" fill="#e9e6f0" />
              <ellipse cx="96" cy="246" rx="16" ry="9" fill="#e9e6f0" stroke="#1d1e24" strokeWidth="3" /><ellipse cx="154" cy="246" rx="16" ry="9" fill="#e9e6f0" stroke="#1d1e24" strokeWidth="3" />
              <g className="l-box"><rect x="84" y="196" width="82" height="52" rx="7" fill="#d9a86c" stroke="#7a5a35" strokeWidth="3" /><rect x="119" y="196" width="12" height="52" fill="#e8c48f" /><path d="M98 222 h10" stroke="#7a5a35" strokeWidth="3" strokeLinecap="round" /></g>
              <path d="M82 180 Q125 200 168 180 L166 192 Q125 212 84 192Z" fill="#8b8df9" stroke="#4b4dbf" strokeWidth="3" />
              <circle cx="125" cy="200" r="9" fill="#f2c14e" stroke="#a8791a" strokeWidth="2.5" /><path d="M121 200 Q125 195 129 200" fill="none" stroke="#a8791a" strokeWidth="2" />
              <path className="l-earL" d="M54 100 L58 30 L108 70Z" fill={fill} stroke="#1d1e24" strokeWidth="3" strokeLinejoin="round" />
              <path className="l-earL" d="M64 90 L66 46 L96 70Z" fill="#f7a8c8" />
              <path className="l-earR" d="M196 100 L192 30 L142 70Z" fill={fill} stroke="#1d1e24" strokeWidth="3" strokeLinejoin="round" />
              <path className="l-earR" d="M186 90 L184 46 L154 70Z" fill="#f7a8c8" />
              <ellipse cx="125" cy="124" rx="80" ry="66" fill={fill} stroke="#1d1e24" strokeWidth="3" style={{ transition: "fill .4s" }} />
              <path d="M108 62 Q112 74 110 84 M125 60 L125 82 M142 62 Q138 74 140 84" stroke="#33353d" strokeWidth="5" strokeLinecap="round" fill="none" />
              <ellipse cx="125" cy="152" rx="40" ry="26" fill="#e9e6f0" />
              <g className="l-open">
                <ellipse cx="92" cy="126" rx="17" ry="21" fill="#f2c14e" stroke="#1d1e24" strokeWidth="2.5" /><ellipse cx="92" cy="128" rx="11" ry="16" fill="#1d1e24" />
                <g className="l-pup"><circle cx="86" cy="117" r="7" fill="#fff" /><circle cx="97" cy="135" r="3.2" fill="#fff" /><path d="M98 113 l1.6 3.4 l3.4 1.6 l-3.4 1.6 l-1.6 3.4 l-1.6 -3.4 l-3.4 -1.6 l3.4 -1.6z" fill="#fff" /></g>
                <ellipse cx="158" cy="126" rx="17" ry="21" fill="#f2c14e" stroke="#1d1e24" strokeWidth="2.5" /><ellipse cx="158" cy="128" rx="11" ry="16" fill="#1d1e24" />
                <g className="l-pup"><circle cx="152" cy="117" r="7" fill="#fff" /><circle cx="163" cy="135" r="3.2" fill="#fff" /><path d="M164 113 l1.6 3.4 l3.4 1.6 l-3.4 1.6 l-1.6 3.4 l-1.6 -3.4 l-3.4 -1.6 l3.4 -1.6z" fill="#fff" /></g>
              </g>
              <g className="l-happy" fill="none" stroke="#f2c14e" strokeWidth="5" strokeLinecap="round"><path d="M78 130 Q92 112 106 130" /><path d="M144 130 Q158 112 172 130" /></g>
              <g className="l-shut" fill="none" stroke="#e9e6f0" strokeWidth="4" strokeLinecap="round"><path d="M78 128 Q92 138 106 128" /><path d="M144 128 Q158 138 172 128" /></g>
              <path className="l-tear" d="M80 146 q-5 9 0 12 q5 -3 0 -12z" fill="#4fb8e8" />
              <g className="l-blush"><ellipse cx="72" cy="150" rx="12" ry="6.5" fill="#f7a8c8" /><ellipse cx="178" cy="150" rx="12" ry="6.5" fill="#f7a8c8" /></g>
              <path d="M120 146 L130 146 L125 152Z" fill="#e46a8a" />
              <path className="l-mouth" d="M114 156 Q119.5 163 125 155 Q130.5 163 136 156" fill="none" stroke="#1d1e24" strokeWidth="2.6" strokeLinecap="round" />
              <g className="l-yawn"><ellipse cx="125" cy="163" rx="11" ry="10" fill="#3a1d24" /><ellipse cx="125" cy="168" rx="7" ry="4" fill="#f08aa6" /></g>
              <ellipse className="l-tongue" cx="125" cy="162" rx="5" ry="6" fill="#f08aa6" stroke="#c45576" strokeWidth="1.5" />
              <path d="M52 146 L24 141 M52 155 L26 160 M198 146 L226 141 M198 155 L224 160" stroke="#c9c6d3" strokeWidth="2" strokeLinecap="round" />
              <g className="l-pawL"><ellipse cx="102" cy="214" rx="13" ry="11" fill="#e9e6f0" stroke="#1d1e24" strokeWidth="3" /><circle cx="98" cy="216" r="2.2" fill="#f7a8c8" /><circle cx="104" cy="217" r="2.2" fill="#f7a8c8" /><circle cx="101" cy="210" r="2.6" fill="#f7a8c8" /></g>
              <g className="l-pawR"><ellipse cx="148" cy="214" rx="13" ry="11" fill="#e9e6f0" stroke="#1d1e24" strokeWidth="3" /><circle cx="144" cy="216" r="2.2" fill="#f7a8c8" /><circle cx="150" cy="217" r="2.2" fill="#f7a8c8" /><circle cx="147" cy="210" r="2.6" fill="#f7a8c8" /></g>
            </g>
          </g>
          {[["-80px", "-70px", "#f2c14e"], ["80px", "-80px", "#8b8df9"], ["-70px", "30px", "#f7a8c8"], ["76px", "26px", "#4fb8e8"], ["0px", "-110px", "#9a9eab"]].map(([x, y, c]) => (
            <g key={`s${x}${y}`} className="l-spark" style={{ ["--x" as string]: x, ["--y" as string]: y }}><circle cx="125" cy="170" r="6" fill={c} /></g>
          ))}
          {[["-100px", "-130px", "#8b8df9"], ["100px", "-120px", "#f2c14e"], ["-46px", "-150px", "#f0607e"], ["56px", "-150px", "#4fb8e8"], ["0px", "-160px", "#57c785"]].map(([x, y, c]) => (
            <g key={`c${x}${y}`} className="l-conf" style={{ ["--x" as string]: x, ["--y" as string]: y }}><rect x="122" y="120" width="8" height="5" fill={c} /></g>
          ))}
        </svg>
      </div>
    </>
  );
}
