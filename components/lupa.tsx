"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

// Lupa, ReturnSignal's kitten. She lives on the page itself: she stands on the cards, tables and buttons you can see,
// walks along their top edges, jumps from box to box, rides along when you scroll and hops somewhere new when her box
// scrolls away. She grooms, yawns, scratches, naps, plays with yarn and chases butterflies, and reacts to what the seller
// does. Click her for a menu, drag her anywhere and she drops onto the box below.
// Purely decorative: she never blocks the page, hides with one click and stays put for reduced-motion users.

type Pose =
  | "idle" | "walk" | "wave" | "pet" | "tilt" | "stretch" | "sleep" | "jump" | "poof" | "back" | "thinking" | "carry"
  | "shake" | "sad" | "coin" | "groom" | "yawn" | "scratch" | "bat" | "eat" | "held" | "land" | "watch" | "pounce" | "wag" | "leap";

const COATS = ["#4a4d57", "#6b6f7c", "#3a3550", "#55606e"];
const HIDE_KEY = "rs-lupa-hidden";
const SEEN_KEY = "rs-lupa-seen";
const SPEED = 70; // walking, px a second
const TOP_GAP = 58; // keep clear of the sticky header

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
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const catW = () => (window.innerWidth < 768 ? 70 : 100);
const catH = () => catW() * 1.04;

/** Other code can make Lupa react: lupa("jump") */
export function lupa(pose: Pose) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("lupa", { detail: pose }));
}

type Pt = { x: number; y: number };
/** Where she stands: on top of an element (rel = px from its left edge), or on the bottom of the screen (el null). */
type Anchor = { el: Element | null; rel: number };
type Surf = { el: Element; left: number; right: number; top: number };
type Motion =
  | { k: "rest" }
  | { k: "walk"; to: number; done: () => void }
  | { k: "jump"; from: Pt; to: Anchor; t0: number; dur: number; arc: number; done: () => void; drop: () => void }
  | { k: "free"; p: Pt };
type Ball = { el: Element | null; from: number; to: number; t0: number; dur: number };

const live = (el: Element | null) => !!el && el.isConnected && el.getBoundingClientRect().width > 0;

function screenOf(a: Anchor): Pt {
  const w = catW(), h = catH();
  if (!a.el || !live(a.el)) return { x: clamp(a.rel, 8, window.innerWidth - w - 8), y: window.innerHeight - h - 4 };
  const r = a.el.getBoundingClientRect();
  return { x: r.left + clamp(a.rel, 0, Math.max(0, r.width - w)), y: r.top - h + 3 };
}
function widthOf(a: Anchor) { return a.el && live(a.el) ? a.el.getBoundingClientRect().width : window.innerWidth - 16; }
function clampRel(a: Anchor, rel: number) {
  const w = catW();
  return a.el && live(a.el) ? clamp(rel, 0, Math.max(0, a.el.getBoundingClientRect().width - w)) : clamp(rel, 8, window.innerWidth - w - 8);
}

/** The boxes on screen she can stand on: visible cards, panels, tables, buttons with a visible top edge. */
function surfaces(): Surf[] {
  const w = catW(), h = catH(), vh = window.innerHeight, vw = window.innerWidth;
  const out: Surf[] = [];
  const seen = new Set<string>();
  const nodes = document.querySelectorAll<HTMLElement>(
    '[data-lupa-perch], main [class*="rounded"], main [class*="border"], main section, main table, main form, main button',
  );
  let n = 0;
  for (const el of Array.from(nodes)) {
    if (++n > 600) break;
    if (el.closest(".lupa, .lupa-toy")) continue;
    const r = el.getBoundingClientRect();
    if (r.width < w + 20 || r.height < 28) continue;
    if (r.top < h + TOP_GAP || r.top > vh - 10) continue;
    if (r.left < -2 || r.right > vw + 2) continue;
    const key = `${Math.round(r.top / 8)}:${Math.round(r.left / 8)}:${Math.round(r.right / 8)}`;
    if (seen.has(key)) continue;
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + 2);
    if (!hit || !(hit === el || el.contains(hit) || hit.closest(".lupa"))) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || Number(cs.opacity) < 0.3) continue;
    const boxy = el.hasAttribute("data-lupa-perch") || parseFloat(cs.borderTopWidth) > 0 || cs.boxShadow !== "none"
      || !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor);
    if (!boxy) continue;
    seen.add(key);
    out.push({ el, left: r.left, right: r.right, top: r.top });
  }
  return out;
}

/** Pick a surface near a point, preferring ones comfortably inside the screen. */
function nearest(list: Surf[], p: Pt, spread = 3): Surf | null {
  if (!list.length) return null;
  const h = catH(), vh = window.innerHeight;
  const score = (s: Surf) => {
    const x = clamp(p.x, s.left, s.right - catW());
    const d = Math.hypot(x - p.x, s.top - h - p.y);
    const band = s.top < vh * 0.28 || s.top > vh * 0.92 ? 250 : 0;
    return d + band;
  };
  const sorted = [...list].sort((a, b) => score(a) - score(b));
  return sorted[Math.floor(Math.random() * Math.min(spread, sorted.length))];
}

export function Lupa({ mode = "app" }: { mode?: "app" | "landing" }) {
  const pathname = usePathname();
  const [hidden, setHidden] = useState(false);
  const [ready, setReady] = useState(false);
  const [pose, setPose] = useState<Pose>("idle");
  const [bubble, setBubble] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [face, setFace] = useState<"left" | "right">("left");
  const [coat, setCoat] = useState(0);
  const [place, setPlace] = useState("lupa-at-mid");
  const [ballOn, setBallOn] = useState(false);
  const [fly, setFly] = useState<{ p: Pt; ms: number } | null>(null);
  const [fish, setFish] = useState<0 | 1 | 2>(0); // 0 none, 1 shown, 2 eaten

  const boxRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const ballRef = useRef<HTMLDivElement>(null);
  const anchor = useRef<Anchor>({ el: null, rel: 0 });
  const motion = useRef<Motion>({ k: "rest" });
  const cur = useRef<Pt>({ x: 0, y: 0 });
  const ball = useRef<Ball | null>(null);
  const faceRef = useRef<"left" | "right">("left");
  const busy = useRef(false);
  const run = useRef(0);
  const lastInput = useRef(Date.now());
  const hiddenAt = useRef(0);
  const look = useRef<Pt | null>(null);
  const drag = useRef<{ dx: number; dy: number; moved: boolean; sx: number; sy: number } | null>(null);
  const reduce = useRef(false);
  const menuOpen = useRef(false);
  const relocating = useRef(false);
  const relocateRef = useRef<() => void>(() => {});

  const turn = (f: "left" | "right") => { if (faceRef.current !== f) { faceRef.current = f; setFace(f); } };

  // ---- Motion primitives ----
  const stopWalk = () => { const m = motion.current; if (m.k === "walk") { motion.current = { k: "rest" }; m.done(); } };
  const clearToys = () => { ball.current = null; setBallOn(false); setFly(null); setFish(0); look.current = null; };
  const landed = async () => { while (motion.current.k === "jump") await sleep(50); };

  const walk = useCallback((to: number, token: number) => new Promise<void>((res) => {
    if (run.current !== token || motion.current.k === "free") return res();
    const a = anchor.current;
    const t = clampRel(a, to);
    if (Math.abs(t - a.rel) < 3) return res();
    turn(t < a.rel ? "left" : "right");
    setPose("walk");
    if (reduce.current) { a.rel = t; setPose("idle"); return res(); }
    motion.current = { k: "walk", to: t, done: () => { if (run.current === token) setPose("idle"); res(); } };
  }), []);

  const jumpTo = useCallback((to: Anchor, token: number, arc = true) => new Promise<void>((res) => {
    if (run.current !== token) return res();
    stopWalk();
    const from = { ...cur.current };
    const end = screenOf(to);
    const dist = Math.hypot(end.x - from.x, end.y - from.y);
    if (dist < 6) { anchor.current = to; motion.current = { k: "rest" }; return res(); }
    turn(end.x < from.x ? "left" : "right");
    setPose("leap");
    const dur = reduce.current ? 1 : arc ? Math.min(950, 380 + dist * 0.55) : Math.min(650, 160 + Math.sqrt(dist) * 20);
    motion.current = {
      k: "jump", from, to, t0: performance.now(), dur,
      arc: arc ? 34 + Math.max(0, from.y - end.y) * 0.45 : 0,
      done: () => { setPose("land"); setTimeout(() => { if (run.current === token) setPose("idle"); res(); }, 360); },
      drop: () => res(),
    };
  }), []);

  const hold = useCallback(async (p: Pose, ms: number, token: number) => {
    if (run.current !== token) return;
    setPose(p);
    await sleep(ms);
    if (run.current === token) setPose("idle");
  }, []);

  /** Start an activity, cancelling whatever was running (a jump in the air always finishes first). */
  const start = useCallback(async (fn: (token: number) => Promise<void>) => {
    const token = ++run.current;
    busy.current = true;
    stopWalk();
    clearToys();
    await landed();
    if (run.current !== token) return;
    try { await fn(token); } finally {
      if (run.current === token) { busy.current = false; setPose("idle"); clearToys(); }
    }
  }, []);

  const halt = () => { ++run.current; busy.current = false; stopWalk(); clearToys(); setPose("idle"); };

  const react = useCallback((p: Pose) => {
    const ms: Partial<Record<Pose, number>> = { pet: 2200, wave: 1800, tilt: 1300, stretch: 1700, shake: 1100, sad: 2400, coin: 1800, jump: 1500, thinking: 4500, carry: 3000 };
    if (p === "poof") { void start(async (t) => { await hold("poof", 850, t); await hold("back", 750, t); }); return; }
    void start((t) => hold(p, ms[p] ?? 1600, t));
  }, [start, hold]);

  // ---- Things she does on her own ----
  const activities = useCallback((): Record<string, (t: number) => Promise<void>> => ({
    stroll: async (t) => { const a = anchor.current; await walk(a.rel + rand(-1, 1) * rand(60, widthOf(a) * 0.6), t); },
    hop: async (t) => {
      const me = cur.current;
      const list = surfaces().filter((s) => s.el !== anchor.current.el);
      const s = Math.random() < 0.12 ? null : nearest(list, me, 4);
      const w = catW();
      const target: Anchor = s
        ? { el: s.el, rel: clamp(me.x - s.left + rand(-80, 80), 0, s.right - s.left - w) }
        : { el: null, rel: me.x + rand(-120, 120) };
      if (!s && !anchor.current.el) { await walk(target.rel, t); return; }
      const tx = screenOf(target).x;
      await walk(anchor.current.rel + Math.sign(tx - me.x) * Math.min(90, Math.abs(tx - me.x) / 2), t);
      await hold("watch", 380, t);
      await jumpTo(target, t);
    },
    groom: (t) => hold("groom", 3600, t),
    yawn: async (t) => { await hold("yawn", 1600, t); await hold("stretch", 1600, t); },
    scratch: (t) => hold("scratch", 2200, t),
    wag: (t) => hold("wag", 2600, t),
    play: async (t) => {
      const a = anchor.current;
      const w = catW();
      if (widthOf(a) < w + 120) { await activities().hop(t); return; }
      const maxB = (a.el ? widthOf(a) : window.innerWidth - 8) - 26;
      const minB = a.el ? 0 : 8;
      const at = (b: Ball) => { const k = Math.min(1, (performance.now() - b.t0) / Math.max(1, b.dur)); return b.from + (b.to - b.from) * (1 - (1 - k) * (1 - k)); };
      let b0 = clamp(a.rel + (faceRef.current === "left" ? -30 : w + 4), minB, maxB);
      ball.current = { el: a.el, from: b0, to: b0, t0: 0, dur: 0 };
      setBallOn(true);
      await hold("watch", 900, t);
      for (let i = 0; i < 3 && run.current === t; i++) {
        const catC = anchor.current.rel + w / 2;
        const dir = b0 + 13 < catC ? -1 : 1;
        turn(dir < 0 ? "left" : "right");
        await hold("bat", 380, t);
        let to = b0 + dir * rand(110, 220);
        if (to < minB || to > maxB) to = b0 - dir * rand(110, 200);
        to = clamp(to, minB, maxB);
        ball.current = { el: a.el, from: b0, to, t0: performance.now(), dur: reduce.current ? 1 : 900 };
        await sleep(900);
        if (run.current !== t || !ball.current) return;
        b0 = at(ball.current);
        await walk(to > anchor.current.rel ? to - w + 10 : to + 22, t);
        turn(to + 13 < anchor.current.rel + w / 2 ? "left" : "right");
      }
      await hold("jump", 1000, t);
    },
    butterfly: async (t) => {
      const me = cur.current;
      const w = catW();
      let p = { x: clamp(me.x + rand(-140, 140), 10, window.innerWidth - 40), y: Math.max(TOP_GAP + 10, me.y - rand(50, 130)) };
      setFly({ p, ms: 0 }); look.current = p;
      turn(p.x < me.x + w / 2 ? "left" : "right");
      await hold("watch", 1400, t);
      for (let i = 0; i < 3 && run.current === t; i++) {
        const s = nearest(surfaces().filter((x) => x.el !== anchor.current.el), cur.current, 5);
        const target: Anchor = s ? { el: s.el, rel: rand(0, Math.max(0, s.right - s.left - w)) } : { el: null, rel: rand(8, window.innerWidth - w - 8) };
        const tp = screenOf(target);
        p = { x: clamp(tp.x + w / 2 + rand(-20, 20), 10, window.innerWidth - 40), y: Math.max(TOP_GAP, tp.y - rand(10, 40)) };
        setFly({ p, ms: reduce.current ? 0 : 1100 }); look.current = p;
        await sleep(550);
        await jumpTo(target, t);
        await hold("watch", 450, t);
      }
      await hold("pounce", 650, t);
      if (run.current !== t) return;
      const away = { x: p.x + 260, y: -80 };
      setFly({ p: away, ms: 1500 }); look.current = away;
      await hold("tilt", 1500, t);
    },
    nap: async (t) => { await hold("yawn", 1500, t); await hold("sleep", 14000, t); await hold("stretch", 1600, t); },
  }), [walk, jumpTo, hold]);

  const doThing = useCallback((name: string) => { const a = activities()[name]; if (a) void start(a); }, [activities, start]);

  const treat = useCallback(() => {
    void start(async (t) => {
      setFish(1);
      await hold("tilt", 600, t);
      if (run.current !== t) return;
      setPose("eat");
      await sleep(1200);
      if (run.current !== t) return;
      setFish(2);
      await hold("eat", 900, t);
      await hold("pet", 1500, t);
    });
  }, [start, hold]);

  // When her box scrolls away or disappears, she hops onto one that is on screen.
  relocateRef.current = () => {
    if (relocating.current || drag.current) return;
    relocating.current = true;
    void start(async (t) => {
      const h = catH();
      cur.current = { x: clamp(cur.current.x, 8, window.innerWidth - catW() - 8), y: clamp(cur.current.y, TOP_GAP - 10, window.innerHeight - h) };
      const s = nearest(surfaces(), cur.current, 2);
      await jumpTo(s ? { el: s.el, rel: clamp(cur.current.x - s.left, 0, s.right - s.left - catW()) } : { el: null, rel: cur.current.x }, t);
    }).finally(() => { relocating.current = false; });
  };

  // ---- Mount ----
  useEffect(() => {
    reduce.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setHidden(store.get(HIDE_KEY) === "1");
    anchor.current = { el: null, rel: window.innerWidth - catW() - 30 };
    cur.current = screenOf(anchor.current);
    setReady(true);
    if (!store.sget(SEEN_KEY)) {
      store.sset(SEEN_KEY, "1");
      setTimeout(() => { react("wave"); setBubble("Hi, I'm Lupa! Click me to play, or drag me onto any box."); setTimeout(() => setBubble(null), 7000); }, 900);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- The frame loop: puts her (and her ball) where they belong, every frame, scroll included ----
  useEffect(() => {
    if (!ready || hidden) return;
    let raf = 0, last = performance.now(), lastPlace = "";
    const tick = (now: number) => {
      const dt = Math.min(250, now - last); last = now;
      const m = motion.current;
      let p: Pt;
      if (m.k === "free") p = m.p;
      else if (m.k === "jump") {
        const k = Math.min(1, (now - m.t0) / m.dur);
        const end = screenOf(m.to);
        p = m.arc
          ? { x: m.from.x + (end.x - m.from.x) * k, y: m.from.y + (end.y - m.from.y) * k - m.arc * 4 * k * (1 - k) }
          : { x: m.from.x + (end.x - m.from.x) * k, y: m.from.y + (end.y - m.from.y) * k * k };
        if (k >= 1) { anchor.current = { el: m.to.el && live(m.to.el) ? m.to.el : null, rel: m.to.el && live(m.to.el) ? clampRel(m.to, m.to.rel) : end.x }; motion.current = { k: "rest" }; m.done(); }
      } else {
        const a = anchor.current;
        if (m.k === "walk") {
          const step = (SPEED * dt) / 1000, d = m.to - a.rel;
          if (Math.abs(d) <= step) { a.rel = m.to; motion.current = { k: "rest" }; m.done(); } else a.rel += Math.sign(d) * step;
        }
        p = screenOf(a);
        const lost = a.el && (!live(a.el) || p.y < TOP_GAP - 14 || p.y > window.innerHeight - catH() + 6);
        if (lost && !relocating.current) relocateRef.current();
      }
      cur.current = p;
      const box = boxRef.current;
      if (box) box.style.transform = `translate3d(${Math.round(p.x)}px, ${Math.round(p.y)}px, 0)`;
      const pl = `lupa-at-${p.x < 160 ? "left" : p.x > window.innerWidth - 260 ? "right" : "mid"}${p.y < 130 ? " lupa-below" : ""}`;
      if (pl !== lastPlace) { lastPlace = pl; setPlace(pl); }
      const b = ball.current, be = ballRef.current;
      if (b && be) {
        const k = Math.min(1, (now - b.t0) / Math.max(1, b.dur));
        const rel = b.from + (b.to - b.from) * (1 - (1 - k) * (1 - k));
        let x: number, y: number;
        if (b.el && live(b.el)) { const r = b.el.getBoundingClientRect(); x = r.left + rel; y = r.top - 26; } else { x = rel; y = window.innerHeight - 30; }
        be.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
        be.style.setProperty("--roll", k < 1 ? "running" : "paused");
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ready, hidden]);

  // ---- Her own life ----
  useEffect(() => {
    if (hidden || !ready || reduce.current) return;
    let first = true;
    const pick = () => {
      if (busy.current || document.hidden || drag.current || menuOpen.current) return;
      if (Date.now() - lastInput.current > 60000) { doThing("nap"); return; }
      if (first) { first = false; doThing("hop"); return; }
      const r = Math.random();
      doThing(r < 0.22 ? "stroll" : r < 0.47 ? "hop" : r < 0.57 ? "groom" : r < 0.67 ? "play" : r < 0.75 ? "butterfly" : r < 0.82 ? "yawn" : r < 0.9 ? "scratch" : "wag");
    };
    const id = setInterval(pick, 6500);
    const t0 = setTimeout(pick, 2500);
    return () => { clearInterval(id); clearTimeout(t0); };
  }, [hidden, ready, doThing]);

  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => {
      const el = boxRef.current;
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

  // Eyes follow the cursor (or the toy); stretch after time away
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
    const move = (e: MouseEvent) => { cursor = { x: e.clientX, y: e.clientY }; lastInput.current = Date.now(); };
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

  // ---- Pick her up and drop her onto any box; a click without moving opens her menu ----
  const openMenu = () => { halt(); menuOpen.current = true; setMenu(true); setPose("tilt"); };
  const closeMenu = () => { menuOpen.current = false; setMenu(false); };
  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { dx: e.clientX - cur.current.x, dy: e.clientY - cur.current.y, moved: false, sx: e.clientX, sy: e.clientY };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6) {
      d.moved = true; ++run.current; busy.current = true;
      const m = motion.current;
      if (m.k === "jump") m.drop(); else if (m.k === "walk") m.done();
      clearToys(); closeMenu(); setBubble(null); setPose("held");
    }
    if (d.moved) motion.current = { k: "free", p: { x: e.clientX - d.dx, y: e.clientY - d.dy } };
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    lastInput.current = Date.now();
    if (d.moved) {
      const p = cur.current, w = catW(), h = catH();
      const cx = p.x + w / 2, feet = p.y + h;
      const below = surfaces().filter((s) => cx >= s.left + 8 && cx <= s.right - 8 && s.top >= feet - 16).sort((a, b) => a.top - b.top)[0];
      const target: Anchor = below ? { el: below.el, rel: clamp(p.x - below.left, 0, below.right - below.left - w) } : { el: null, rel: p.x };
      void start((t) => jumpTo(target, t, false));
    } else {
      setBubble(null);
      if (menuOpen.current) closeMenu(); else openMenu();
    }
  };

  if (!ready) return null;
  if (hidden) {
    return mode === "app" ? (
      <button type="button" className="lupa-paw" onClick={() => { store.del(HIDE_KEY); setHidden(false); react("wave"); }} aria-label="Bring Lupa back">Show Lupa</button>
    ) : null;
  }

  const fill = COATS[coat];
  const menuDo = (f: () => void) => () => { closeMenu(); lastInput.current = Date.now(); f(); };

  return (
    <>
      {ballOn && (
        <div ref={ballRef} className="lupa-toy lupa-ball" aria-hidden="true">
          <svg viewBox="0 0 30 30"><circle cx="13" cy="13" r="12" fill="#f0607e" stroke="#a83256" strokeWidth="1.5" /><path d="M4 9 Q13 15 22 8 M3 15 Q13 21 23 14 M9 2 Q6 13 10 24 M17 2 Q20 13 15 24" fill="none" stroke="#ffc2d4" strokeWidth="1.3" /><path d="M23 19 q5 3 3 9" fill="none" stroke="#f0607e" strokeWidth="1.5" /></svg>
        </div>
      )}
      {fly && (
        <div className="lupa-toy lupa-fly" style={{ transform: `translate3d(${fly.p.x}px, ${fly.p.y}px, 0)`, transition: fly.ms ? `transform ${fly.ms}ms ease-in-out` : "none" }} aria-hidden="true">
          <svg viewBox="0 0 30 24"><g className="w"><path d="M15 12 Q4 0 2 8 Q1 15 15 12Z" fill="#8b8df9" /><path d="M15 12 Q26 0 28 8 Q29 15 15 12Z" fill="#8b8df9" /></g><g className="w w2"><path d="M15 12 Q6 22 9 23 Q14 22 15 12Z" fill="#f2c14e" /><path d="M15 12 Q24 22 21 23 Q16 22 15 12Z" fill="#f2c14e" /></g><rect x="14" y="7" width="2" height="11" rx="1" fill="#1d1e24" /></svg>
        </div>
      )}
      <div ref={boxRef} className={`lupa ${face === "left" ? "lupa-face-left" : ""} ${pose === "held" ? "lupa-held" : ""}`}>
        {menu && (
          <div className={`lupa-menu ${place}`} role="menu">
            <button type="button" role="menuitem" onClick={menuDo(() => react("pet"))}>Pet</button>
            <button type="button" role="menuitem" onClick={menuDo(treat)}>Treat</button>
            <button type="button" role="menuitem" onClick={menuDo(() => doThing("play"))}>Yarn</button>
            <button type="button" role="menuitem" onClick={menuDo(() => doThing("butterfly"))}>Butterfly</button>
            <button type="button" role="menuitem" onClick={menuDo(() => doThing("hop"))}>Jump</button>
            <button type="button" role="menuitem" onClick={menuDo(() => doThing("nap"))}>Nap</button>
            <button type="button" role="menuitem" onClick={menuDo(() => { ++run.current; busy.current = false; store.set(HIDE_KEY, "1"); setHidden(true); })}>Hide</button>
          </div>
        )}
        {!menu && bubble && <div className={`lupa-bubble ${place}`} role="status" onClick={() => setBubble(null)}>{bubble}</div>}
        <svg ref={svgRef} viewBox="0 0 250 260" className={pose} role="button" aria-label="Lupa the kitten. Click for things to do with her, or drag her onto a box." tabIndex={0}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (menuOpen.current) closeMenu(); else openMenu(); }
            if (e.key === "Escape") closeMenu();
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
        {fish > 0 && (
          <div className="lupa-fish" style={{ opacity: fish === 2 ? 0 : 1, transform: fish === 2 ? "scale(.3)" : "none" }} aria-hidden="true">
            <svg viewBox="0 0 34 20"><path d="M2 10 Q12 0 24 10 Q12 20 2 10Z" fill="#7fc8f2" stroke="#2f7fb0" strokeWidth="1.5" /><path d="M24 10 L33 3 L31 10 L33 17Z" fill="#7fc8f2" stroke="#2f7fb0" strokeWidth="1.5" /><circle cx="8" cy="9" r="1.6" fill="#1d1e24" /></svg>
          </div>
        )}
      </div>
    </>
  );
}
