"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

// Lupa, ReturnSignal's kitten. She reacts to what the seller does: an upload, an edit, a delete, a question to the
// AI, a finished analysis, a refused parcel, an error. Purely decorative: she never blocks a click, hides with one
// button, and stays still for people who ask their device for reduced motion.

type Pose = "idle" | "wave" | "pet" | "tilt" | "stretch" | "sleep" | "jump" | "poof" | "back" | "thinking" | "carry" | "walk" | "shake" | "sad" | "coin";

const COATS = ["#4a4d57", "#6b6f7c", "#3a3550", "#55606e"];
const HIDE_KEY = "rs-lupa-hidden";
const SEEN_KEY = "rs-lupa-seen";

const TIPS: [RegExp, string][] = [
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
  [/^\/app\/settings/, "You can hide me with the little × on my head. I won't mind. Much."],
];

const store = {
  get(k: string) { try { return window.localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { window.localStorage.setItem(k, v); } catch { /* storage unavailable */ } },
  del(k: string) { try { window.localStorage.removeItem(k); } catch { /* storage unavailable */ } },
  sget(k: string) { try { return window.sessionStorage.getItem(k); } catch { return null; } },
  sset(k: string, v: string) { try { window.sessionStorage.setItem(k, v); } catch { /* storage unavailable */ } },
};

/** Other code can make Lupa react: window.dispatchEvent(new CustomEvent("lupa", { detail: "jump" })) */
export function lupa(pose: Pose) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("lupa", { detail: pose }));
}

export function Lupa({ mode = "app" }: { mode?: "app" | "landing" }) {
  const pathname = usePathname();
  const [hidden, setHidden] = useState(false);
  const [ready, setReady] = useState(false);
  const [pose, setPose] = useState<Pose>("idle");
  const [bubble, setBubble] = useState<string | null>(null);
  const [left, setLeft] = useState(false);
  const [facingLeft, setFacingLeft] = useState(false);
  const [coat, setCoat] = useState(0);
  const [walkX, setWalkX] = useState(0);
  const svgRef = useRef<SVGSVGElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastInput = useRef(Date.now());
  const hiddenAt = useRef(0);
  const busy = useRef(false);

  const play = useCallback((p: Pose, ms = 1600, then?: () => void) => {
    clearTimeout(timer.current);
    busy.current = p !== "idle";
    setPose(p);
    if (ms > 0) timer.current = setTimeout(() => { busy.current = false; setPose("idle"); then?.(); }, ms);
  }, []);

  const react = useCallback((p: Pose) => {
    if (p === "poof") { play("poof", 900, () => play("back", 750)); return; }
    const ms: Partial<Record<Pose, number>> = { pet: 2200, wave: 1800, tilt: 1500, stretch: 1700, thinking: 0, carry: 0, shake: 1100, sad: 2400, coin: 1800, sleep: 0 };
    play(p, ms[p] ?? 1600);
  }, [play]);

  // Mount: preference, first hello of the session.
  useEffect(() => {
    setHidden(mode === "app" && store.get(HIDE_KEY) === "1");
    setReady(true);
    if (!store.sget(SEEN_KEY)) {
      store.sset(SEEN_KEY, "1");
      setTimeout(() => {
        react("wave");
        setBubble(mode === "landing" ? "Hi, I'm Lupa! I follow every order all the way to the money." : "Hi, I'm Lupa! Click me any time. I react to what you do here.");
      }, 900);
    }
  }, [mode, react]);

  // Reactions asked for from elsewhere in the app.
  useEffect(() => {
    const on = (e: Event) => react((e as CustomEvent<Pose>).detail);
    window.addEventListener("lupa", on);
    return () => window.removeEventListener("lupa", on);
  }, [react]);

  // After each page change: read the message the last action left (deleted, saved, error, paid...).
  useEffect(() => {
    if (mode !== "app") return;
    setBubble(null);
    const id = setTimeout(() => {
      const err = document.querySelector('[data-flash="error"]');
      const ok = document.querySelector<HTMLElement>('[data-flash="ok"]');
      const text = (ok?.innerText ?? "").toLowerCase();
      if (err) react("shake");
      else if (/payment received|plan changed|you are now on/.test(text)) react("coin");
      else if (/delet|remov|revok|disconnect/.test(text)) react("poof");
      else if (/refus/.test(text)) react("sad");
      else if (/saved|updated|changed|renamed|recorded|added|connected|approved/.test(text)) { setCoat((c) => (c + 1) % COATS.length); react("jump"); setTimeout(() => setCoat(0), 2500); }
      else if (ok) react("jump");
      else if (/Reading your question|planning the query/.test(document.body.innerText)) react("thinking");
      else if (busy.current) play("idle", 0);
      const tip = TIPS.find(([re]) => re.test(pathname))?.[1];
      const key = `rs-lupa-tip:${pathname}`;
      if (tip && !store.sget(key)) {
        store.sset(key, "1");
        setTimeout(() => setBubble(tip), 6000);
        setTimeout(() => setBubble((b) => (b === tip ? null : b)), 16000);
      }
    }, 350);
    return () => clearTimeout(id);
  }, [pathname, mode, react, play]);

  // What the seller is doing right now: uploading, asking, deleting, marking a parcel refused.
  useEffect(() => {
    if (mode !== "app") return;
    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement;
      const btn = (e.submitter as HTMLElement | null)?.innerText?.toLowerCase() ?? "";
      if (form.querySelector('input[type="file"]')) react("carry");
      else if (form.querySelector('input[name="question"]') || /^ask$/.test(btn)) react("thinking");
      else if (/^refused$/.test(btn)) react("sad");
      else if (/^delivered$/.test(btn)) react("jump");
    };
    document.addEventListener("submit", onSubmit, true);
    return () => document.removeEventListener("submit", onSubmit, true);
  }, [mode, react]);

  // Eyes follow the cursor; she naps when nothing happens and stretches when you come back.
  useEffect(() => {
    const move = (e: MouseEvent) => {
      lastInput.current = Date.now();
      const svg = svgRef.current;
      if (svg) {
        const r = svg.getBoundingClientRect();
        const dx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / 300));
        const dy = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height * 0.45)) / 300));
        svg.querySelectorAll(".l-pup").forEach((p) => p.setAttribute("transform", `translate(${(facingLeft ? -dx : dx) * 6} ${dy * 5})`));
      }
      setPose((p) => (p === "sleep" ? "idle" : p));
    };
    const key = () => { lastInput.current = Date.now(); setPose((p) => (p === "sleep" ? "idle" : p)); };
    const vis = () => {
      if (document.hidden) hiddenAt.current = Date.now();
      else if (hiddenAt.current && Date.now() - hiddenAt.current > 60000) react("stretch");
    };
    const nap = setInterval(() => { if (!busy.current && Date.now() - lastInput.current > 45000) setPose("sleep"); }, 5000);
    window.addEventListener("mousemove", move, { passive: true });
    window.addEventListener("keydown", key);
    document.addEventListener("visibilitychange", vis);
    return () => { window.removeEventListener("mousemove", move); window.removeEventListener("keydown", key); document.removeEventListener("visibilitychange", vis); clearInterval(nap); };
  }, [facingLeft, react]);

  // Now and then she trots somewhere else: the other corner in the app, along the order paths on the landing page.
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    const wander = setInterval(() => {
      if (busy.current || document.hidden) return;
      if (mode === "app") {
        setFacingLeft(!left);
        play("walk", 2600, () => setFacingLeft(false));
        setLeft((l) => !l);
      } else {
        const next = Math.random() * 80;
        setFacingLeft(next < walkX);
        setWalkX(next);
        play(Math.random() < 0.5 ? "carry" : "walk", 4500);
      }
    }, mode === "app" ? 50000 : 9000);
    return () => clearInterval(wander);
  }, [mode, left, walkX, play]);

  if (!ready) return null;
  if (hidden) {
    return mode === "app" ? (
      <button type="button" className="lupa-paw" onClick={() => { store.del(HIDE_KEY); setHidden(false); react("wave"); }} aria-label="Bring Lupa back">Show Lupa</button>
    ) : null;
  }

  const fill = COATS[coat];
  const cls = ["lupa", mode === "landing" ? "lupa-landing" : "", left && mode === "app" ? "lupa-left" : "", facingLeft ? "lupa-face-left" : ""].join(" ");
  return (
    <div className={cls} style={mode === "landing" ? { left: `${walkX}%` } : undefined}>
      {bubble && <div className="lupa-bubble" role="status" onClick={() => setBubble(null)}>{bubble}</div>}
      {mode === "app" && <button type="button" className="lupa-hide" aria-label="Hide Lupa" onClick={() => { store.set(HIDE_KEY, "1"); setHidden(true); }}>×</button>}
      <svg ref={svgRef} viewBox="0 0 250 260" className={pose} role="img" aria-label="Lupa the kitten" onClick={() => { setBubble(null); react("pet"); }} onMouseEnter={() => { if (!busy.current) react("tilt"); }}>
        <g className="l-think"><ellipse cx="200" cy="34" rx="38" ry="24" fill="var(--color-raised)" stroke="var(--color-line-strong)" strokeWidth="2" /><circle cx="172" cy="66" r="7" fill="var(--color-raised)" stroke="var(--color-line-strong)" strokeWidth="2" /><circle className="l-td" cx="186" cy="34" r="4.5" fill="#8b8df9" /><circle className="l-td" cx="200" cy="34" r="4.5" fill="#8b8df9" /><circle className="l-td" cx="214" cy="34" r="4.5" fill="#8b8df9" /></g>
        <g className="l-zz"><text className="l-z" x="190" y="70" fontSize="18" fontWeight="600" fill="#8b8df9">z</text><text className="l-z" x="196" y="64" fontSize="22" fontWeight="600" fill="#8b8df9">z</text><text className="l-z" x="202" y="58" fontSize="26" fontWeight="600" fill="#8b8df9">Z</text></g>
        <g className="l-hearts"><path className="l-h" d="M60 70 c-6-8 -18-2 -12 6 l12 12 l12-12 c6-8 -6-14 -12-6z" fill="#f0607e" /><path className="l-h" d="M190 64 c-5-7 -15-2 -10 5 l10 10 l10-10 c5-7 -5-12 -10-5z" fill="#f7a8c8" /><path className="l-h" d="M125 34 c-5-7 -15-2 -10 5 l10 10 l10-10 c5-7 -5-12 -10-5z" fill="#f0607e" /></g>
        <g className="l-coin"><circle cx="125" cy="64" r="15" fill="#f2c14e" stroke="#a8791a" strokeWidth="3" /><text x="125" y="70" textAnchor="middle" fontSize="15" fontWeight="600" fill="#a8791a">Rs</text></g>
        <g className="l-flip">
          <g className="l-all">
            <path className="l-tail" d="M170 232 Q222 228 218 182 Q216 160 200 168 Q206 202 166 212Z" fill={fill} stroke="#1d1e24" strokeWidth="3" strokeLinejoin="round" />
            <path d="M206 170 Q214 172 216 184" fill="none" stroke="#6b6f7c" strokeWidth="7" strokeLinecap="round" />
            <path d="M78 246 Q70 190 125 184 Q180 190 172 246Z" fill={fill} stroke="#1d1e24" strokeWidth="3" />
            <path d="M100 246 Q100 206 125 204 Q150 206 150 246Z" fill="#e9e6f0" />
            <ellipse cx="96" cy="246" rx="16" ry="9" fill="#e9e6f0" stroke="#1d1e24" strokeWidth="3" /><ellipse cx="154" cy="246" rx="16" ry="9" fill="#e9e6f0" stroke="#1d1e24" strokeWidth="3" />
            <g className="l-box"><rect x="84" y="196" width="82" height="52" rx="7" fill="#d9a86c" stroke="#7a5a35" strokeWidth="3" /><rect x="119" y="196" width="12" height="52" fill="#e8c48f" /><path d="M98 222 h10" stroke="#7a5a35" strokeWidth="3" strokeLinecap="round" /></g>
            <g><ellipse cx="102" cy="214" rx="13" ry="11" fill="#e9e6f0" stroke="#1d1e24" strokeWidth="3" /><circle cx="98" cy="216" r="2.2" fill="#f7a8c8" /><circle cx="104" cy="217" r="2.2" fill="#f7a8c8" /><circle cx="101" cy="210" r="2.6" fill="#f7a8c8" /></g>
            <g className="l-pawR"><ellipse cx="148" cy="214" rx="13" ry="11" fill="#e9e6f0" stroke="#1d1e24" strokeWidth="3" /><circle cx="144" cy="216" r="2.2" fill="#f7a8c8" /><circle cx="150" cy="217" r="2.2" fill="#f7a8c8" /><circle cx="147" cy="210" r="2.6" fill="#f7a8c8" /></g>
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
            <path d="M114 156 Q119.5 163 125 155 Q130.5 163 136 156" fill="none" stroke="#1d1e24" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M52 146 L24 141 M52 155 L26 160 M198 146 L226 141 M198 155 L224 160" stroke="#c9c6d3" strokeWidth="2" strokeLinecap="round" />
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
  );
}
