// Lupa's body and mind. A side-on cat drawn as a small rig (spine, head, tail, four jointed legs solved with IK),
// animated every frame, living on the boxes of the page: she walks their top edges, jumps between them, eats treats
// that turn up, plays with yarn that rolls and falls between boxes, grooms, stretches, naps and reacts to the app.
// No framework code here: the React wrapper hands over an <svg> layer and calls the public methods.

const TAU = Math.PI * 2;
const NS = "http://www.w3.org/2000/svg";
const G = 2200; // gravity, px/s²
const TOP_GAP = 60; // stay clear of the sticky header

type V = { x: number; y: number };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const chance = (p: number) => Math.random() < p;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const smooth = (s: number) => s * s * (3 - 2 * s);

class Cancel extends Error {}

export type Reaction = "pet" | "wave" | "tilt" | "stretch" | "shake" | "sad" | "coin" | "jump" | "poof" | "thinking" | "carry";

// ---------------------------------------------------------------- rig

type Rig = {
  hx: number; hy: number; sx: number; sy: number; // hip and shoulder
  hdx: number; hdy: number; hda: number; // head centre and tilt
  hnx: number; hny: number; hfx: number; hfy: number; // hind paws, near and far
  fnx: number; fny: number; ffx: number; ffy: number; // front paws
  hkn: number; hkf: number; // hind hock: 0 upright (standing), 1 flat on the ground (sitting)
  ta: number; tc: number; tw: number; // tail base angle, curl per segment, wave
  ear: number; eye: number; mouth: number; tongue: number; puff: number; arch: number;
};
type Ctx = { t: number; ph: number; k: number; d: number };
type PoseOut = Partial<Rig> & { rate?: number; front?: boolean };
export type PoseName =
  | "stand" | "walk" | "trot" | "stalk" | "sit" | "loaf" | "sleep" | "crouch" | "leap" | "reach" | "land"
  | "stretchF" | "stretchB" | "lick" | "wash" | "scratch" | "sharpen" | "eat" | "sniff" | "yawn" | "bat"
  | "arch" | "trill" | "held" | "sad" | "purr" | "think" | "look" | "push"
  | "swat" | "dangle" | "flop" | "zoom" | "prof" | "spring";

const PI = Math.PI;
const BASE: Rig = {
  hx: -26, hy: -44, sx: 24, sy: -43, hdx: 42, hdy: -58, hda: 0,
  hnx: -24, hny: 0, hfx: -19, hfy: 0, fnx: 24, fny: 0, ffx: 29, ffy: 0, hkn: 0, hkf: 0,
  ta: PI - 1.1, tc: 0.16, tw: 0.05, ear: 0, eye: 1, mouth: 0, tongue: 0, puff: 0, arch: 0,
};

function gait(ph: number, off: number, stride: number, lift: number, duty: number): V {
  let u = (ph + off) % 1;
  if (u < 0) u += 1;
  if (u < duty) { const s = u / duty; return { x: stride * (0.5 - s), y: 0 }; }
  const s = (u - duty) / (1 - duty);
  return { x: stride * (-0.5 + smooth(s)), y: -lift * Math.sin(PI * s) };
}

const SIT: PoseOut = {
  hx: -18, hy: -15, sx: 13, sy: -47, hdx: 25, hdy: -67, hda: -0.04,
  hnx: -1, hny: 0, hfx: 3, hfy: 0, hkn: 1, hkf: 1, fnx: 16, fny: 0, ffx: 21, ffy: 0,
  ta: PI - 0.35, tc: -0.3, tw: 0.03, front: true,
};

const POSES: Record<PoseName, (c: Ctx) => PoseOut> = {
  stand: (c) => {
    // Every few seconds one paw is set down a little elsewhere; the stepping lift in animate() makes it a real step.
    const slot = Math.floor(c.t / 3.1), h = ((slot * 9301 + 49297) % 233280) / 233280, paw = Math.floor(h * 5), d = (((h * 7.13) % 1) - 0.5) * 7;
    const sway = Math.sin(c.t * 0.55) * 1.1;
    return {
      hx: -26 + sway, sx: 24 + sway * 0.6, hdy: -58 + Math.sin(c.t * 1.3) * 0.4, hda: Math.sin(c.t * 0.37) * 0.05,
      hnx: -24 + (paw === 0 ? d : 0), hfx: -19 + (paw === 1 ? d : 0), fnx: 24 + (paw === 2 ? d : 0), ffx: 29 + (paw === 3 ? d : 0),
      ta: PI + 0.9 + Math.sin(c.t * 0.8) * 0.08, tc: 0.12, tw: 0.08,
    };
  },
  walk: (c) => {
    const a = gait(c.ph, 0, 22, 6, 0.62), b = gait(c.ph, 0.5, 22, 6, 0.62), f = gait(c.ph, 0.25, 22, 6, 0.62), g = gait(c.ph, 0.75, 22, 6, 0.62);
    const bob = Math.abs(Math.sin(c.ph * TAU)) * 1.4;
    return {
      hy: -44 + bob, sy: -43 + Math.abs(Math.sin(c.ph * TAU + 1.2)) * 1.2, hdx: 44, hdy: -55 + bob * 0.4,
      hnx: -24 + a.x, hny: a.y, hfx: -19 + b.x, hfy: b.y, fnx: 24 + f.x, fny: f.y, ffx: 29 + g.x, ffy: g.y,
      ta: PI + 1.15, tc: 0.13, tw: 0.06, rate: 30,
    };
  },
  trot: (c) => {
    const a = gait(c.ph, 0, 36, 10, 0.5), b = gait(c.ph, 0.5, 36, 10, 0.5);
    const bob = Math.abs(Math.sin(c.ph * TAU)) * 2.5;
    return {
      hy: -43 + bob, sy: -42 + bob, hdx: 47, hdy: -52 + bob * 0.5,
      hnx: -24 + a.x, hny: a.y, ffx: 29 + a.x, ffy: a.y, hfx: -19 + b.x, hfy: b.y, fnx: 24 + b.x, fny: b.y,
      ta: PI + 0.35, tc: 0.06, tw: 0.04, ear: 0.1, rate: 32,
    };
  },
  stalk: (c) => {
    const a = gait(c.ph, 0, 16, 4, 0.72), b = gait(c.ph, 0.5, 16, 4, 0.72), f = gait(c.ph, 0.25, 16, 4, 0.72), g = gait(c.ph, 0.75, 16, 4, 0.72);
    return {
      hy: -32, sy: -27, hdx: 42, hdy: -34, hda: 0.05,
      hnx: -24 + a.x, hny: a.y, hfx: -19 + b.x, hfy: b.y, fnx: 26 + f.x, fny: f.y, ffx: 31 + g.x, ffy: g.y,
      ta: PI - 0.1, tc: 0.02, tw: 0.12, ear: 0.2, eye: 1.1, rate: 26,
    };
  },
  sit: (c) => ({ ...SIT, tw: 0.03 + (Math.sin(c.t * 0.7) > 0.85 ? 0.12 : 0) }),
  look: () => ({ ...SIT, ear: 0.12 }),
  loaf: () => ({
    hx: -24, hy: -15, sx: 20, sy: -16, hdx: 36, hdy: -31, hda: 0,
    hnx: -9, hny: 0, hfx: -5, hfy: 0, hkn: 1, hkf: 1, fnx: 18, fny: 0, ffx: 22, ffy: 0,
    ta: PI - 0.15, tc: -0.22, tw: 0.02, eye: 0.75, front: true, rate: 5,
  }),
  sleep: (c) => {
    const br = Math.sin(c.t * 1.7) * 0.9;
    return {
      hx: -24, hy: -15 + br * 0.4, sx: 20, sy: -16 + br, hdx: 34, hdy: -15, hda: 0.32,
      hnx: -9, hny: 0, hfx: -5, hfy: 0, hkn: 1, hkf: 1, fnx: 37, fny: -9, ffx: 41, ffy: 0,
      ta: PI - 0.1, tc: -0.24, tw: 0.01, eye: 0, ear: -0.2, front: true, rate: 3,
    };
  },
  crouch: (c) => {
    const k = clamp(c.k, 0, 1), ramp = smooth(clamp(k / 0.6, 0, 1)), freeze = k > 0.8;
    const wig = freeze ? 0 : Math.sin(c.t * (20 + ramp * 10)) * (1 + ramp * 2.6), low = ramp * 4.5;
    return {
      hx: -24 + wig, hy: -28 + low * 0.7 - Math.abs(wig) * 0.35, sx: 22, sy: -24 + low, hdx: 38 + ramp * 2, hdy: -34 + low, hda: 0.06,
      fnx: 28, ffx: 32, hnx: -22, hfx: -18,
      ta: PI - 0.12, tc: 0.03, tw: freeze ? 0.005 : 0.25, ear: 0.25, eye: 1.15, rate: 16,
    };
  },
  spring: () => ({
    hx: -28, hy: -38, sx: 30, sy: -54, hdx: 48, hdy: -68, hda: -0.18,
    hnx: -46, hny: 0, hfx: -42, hfy: 0, hkn: 0, hkf: 0, fnx: 38, fny: -30, ffx: 34, ffy: -26,
    ta: PI + 0.05, tc: 0.02, tw: 0.02, ear: -0.1, eye: 1.1, rate: 34,
  }),
  leap: () => ({
    hx: -30, hy: -42, sx: 30, sy: -46, hdx: 49, hdy: -58,
    hnx: -60, hny: -24, hfx: -56, hfy: -20, fnx: 64, fny: -40, ffx: 62, ffy: -35,
    ta: PI + 0.12, tc: 0.03, tw: 0.04, ear: -0.15, rate: 22,
  }),
  reach: () => ({
    hx: -28, hy: -46, sx: 26, sy: -40, hdx: 44, hdy: -52,
    hnx: -16, hny: -22, hfx: -12, hfy: -19, fnx: 36, fny: -2, ffx: 42, ffy: -1,
    ta: PI + 0.5, tc: 0.05, tw: 0.03, rate: 18,
  }),
  land: () => ({
    hx: -26, hy: -34, sx: 24, sy: -29, hdx: 40, hdy: -42, hda: 0.05,
    ta: PI + 0.6, tc: 0.08, rate: 16,
  }),
  stretchF: () => ({
    hx: -22, hy: -50, sx: 26, sy: -20, hdx: 42, hdy: -30, hda: -0.3,
    fnx: 57, fny: 0, ffx: 61, ffy: 0, hnx: -22, hfx: -18,
    ta: PI + 1.3, tc: 0.1, tw: 0.02, eye: 0.15, mouth: 0.55, ear: -0.15, rate: 3.5,
  }),
  stretchB: () => ({
    hx: -30, hy: -37, sx: 26, sy: -42, hdx: 44, hdy: -58, hda: -0.1,
    hnx: -62, hny: -3, hkn: 0, hfx: -22, fnx: 27, ffx: 32,
    ta: PI + 0.45, tc: 0.05, tw: 0.02, eye: 0.4, rate: 4,
  }),
  lick: (c) => {
    const s = Math.sin(c.t * 9);
    return {
      ...SIT, fnx: 32, fny: -48 + s * 1.5, hdx: 28, hdy: -61 + s * 1.2, hda: 0.38,
      tongue: s > 0 ? 1 : 0.2, eye: 0.35, rate: 14,
    };
  },
  wash: (c) => {
    const a = c.t * 5.5;
    return { ...SIT, fnx: 33 + Math.sin(a) * 4, fny: -64 + Math.cos(a) * 6, hdx: 27, hdy: -64, hda: 0.12, eye: 0.15, ear: -0.15, rate: 16 };
  },
  scratch: (c) => ({
    ...SIT, hx: -16, sx: 12, sy: -45, hdx: 23, hdy: -63, hda: -0.38,
    hnx: 9, hny: -45 + Math.sin(c.t * 30) * 4, hkn: 0, eye: 0.15, ear: -0.25, rate: 30, front: true,
  }),
  sharpen: (c) => {
    const s = (c.t * 2.6) % 1, s2 = (c.t * 2.6 + 0.5) % 1;
    const pull = (u: number) => (u < 0.5 ? 1 - u * 2 : (u - 0.5) * 2);
    return {
      hx: -26, hy: -46, sx: 26, sy: -33, hdx: 44, hdy: -44, hda: -0.05,
      fnx: 38 + pull(s) * 16, fny: 0, ffx: 42 + pull(s2) * 16, ffy: 0,
      ta: PI + 1.2, tc: 0.1, ear: -0.05, eye: 0.6, rate: 18,
    };
  },
  eat: (c) => ({
    sy: -36, hdx: 45, hdy: -16, hda: 0.32, mouth: Math.abs(Math.sin(c.t * 9)) * 0.35, eye: 0.55,
    fnx: 22, ffx: 27, ta: PI - 0.9, tc: 0.18, rate: 10,
  }),
  sniff: (c) => ({ sy: -39, hdx: 48 + Math.sin(c.t * 16) * 0.7, hdy: -26, hda: 0.45, ear: 0.15, fnx: 25, ffx: 30, ta: PI + 0.6, rate: 10 }),
  yawn: () => ({ ...SIT, hdx: 24, hdy: -69, hda: -0.5, mouth: 1, eye: 0, ear: -0.35, rate: 5 }),
  bat: (c) => ({
    ...SIT, hy: -20, sy: -38, hdx: 32, hdy: -50, hda: 0.15, ear: 0.2,
    fnx: lerp(30, 54, Math.sin(Math.min(1, c.k) * PI)), fny: -10 - Math.sin(Math.min(1, c.k) * PI) * 8, rate: 26,
  }),
  push: (c) => ({
    sy: -41, hdx: 40, hdy: -55, hda: 0.1,
    fnx: lerp(26, 44, Math.sin(Math.min(1, c.k) * PI)), fny: -6 * Math.sin(Math.min(1, c.k) * PI), ta: PI + 1.0, tc: 0.12, rate: 8,
  }),
  arch: (c) => ({
    hx: -20, hy: -50, sx: 20, sy: -50, hdx: 36, hdy: -45, hda: 0.15, arch: 1, puff: 1,
    hnx: -23, fnx: 23, hfx: -18, ffx: 28, ta: PI + 1.45 + Math.sin(c.t * 18) * 0.04, tc: 0.0, tw: 0.01, ear: -0.7, eye: 1.15, rate: 18,
  }),
  trill: (c) => ({ ta: PI + 1.48, tc: 0.07, tw: 0.04 + Math.sin(c.t * 8) * 0.02, ear: 0.12, hdy: -60, hda: -0.12, eye: 0.9 }),
  held: (c) => ({
    hx: -5, hy: -8, sx: 2, sy: -56, hdx: 7, hdy: -76, hda: 0.15,
    hnx: -8, hny: 22, hfx: -3, hfy: 20, fnx: 7, fny: -22, ffx: 11, ffy: -20, hkn: 0, hkf: 0,
    ta: PI / 2 + 0.15 + Math.sin(c.t * 3) * 0.15, tc: 0.04, tw: 0.2, ear: -0.1, rate: 12,
  }),
  sad: () => ({ ...SIT, hdx: 27, hdy: -61, hda: 0.32, ear: -0.65, eye: 0.7, tw: 0.01 }),
  purr: (c) => ({ ...SIT, hdx: 24, hdy: -68 + Math.sin(c.t * 3) * 0.8, hda: -0.22, eye: 0, ear: -0.05, ta: PI + 1.3, tc: 0.12, front: false }),
  think: () => ({ ...SIT, hda: -0.28, hdx: 25, hdy: -68, ear: 0.05 }),
  prof: (c) => ({ ...SIT, sy: -50, hdx: 24, hdy: -71 + Math.sin(c.t * 1.4) * 0.5, hda: -0.04, ear: 0.12, front: true, rate: 8 }),
  // lying at the box edge, reaching down over it to bat at something
  swat: (c) => {
    const s = Math.sin(clamp(c.k, 0, 1) * PI);
    return {
      hx: -24, hy: -28, sx: 22, sy: -13, hdx: 40, hdy: -22, hda: 0.45, ear: 0.22, eye: 1.1,
      hnx: -20, hfx: -16, ffx: 28, ffy: 0,
      fnx: 32 + s * 5, fny: lerp(-6, c.d, s), ta: PI - 0.15, tc: 0.04, tw: 0.2, rate: 26,
    };
  },
  dangle: (c) => ({
    hx: -24, hy: -15, sx: 20, sy: -16, hdx: 37, hdy: -25, hda: 0.3, hnx: -9, hfx: -5, hkn: 1, hkf: 1,
    fnx: 31, fny: 15 + Math.sin(c.t * 1.6) * 3, ffx: 22, ffy: 0, ta: PI - 0.15, tc: -0.2, tw: 0.07, eye: 0.85, front: true, rate: 6,
  }),
  flop: (c) => ({
    hx: -22, hy: -13, sx: 22, sy: -14, hdx: 39, hdy: -15, hda: 0.55,
    hnx: -50, hny: -6, hfx: -46, hfy: -2, hkn: 0, hkf: 0, fnx: 52, fny: -10 + Math.sin(c.t * 0.8) * 1.5, ffx: 50, ffy: -4,
    ta: PI + 0.05, tc: 0.06, tw: 0.14, eye: 0.55, ear: -0.1, rate: 4,
  }),
  zoom: (c) => {
    // Rotary gallop: hind pair lands, then fore pair; the spine bunches (gathered) and stretches (extended).
    const p = c.ph, st = 50, du = 0.32;
    const a = gait(p, 0, st, 15, du), b = gait(p, 0.09, st, 15, du), f = gait(p, 0.47, st, 13, du), g = gait(p, 0.56, st, 13, du);
    const s = Math.sin((p + 0.1) * TAU), ext = Math.max(0, s), gath = Math.max(0, -s);
    return {
      hx: -24 - ext * 6 + gath * 7, sx: 24 + ext * 6 - gath * 7, hy: -41 - ext * 5 + gath * 2, sy: -40 - ext * 6 + gath,
      arch: gath * 0.55, hdx: 48 + ext * 4 - gath * 2, hdy: -47 - ext * 3 + gath * 2, hda: 0.12 - ext * 0.08,
      hnx: -24 + a.x, hny: a.y, hfx: -19 + b.x, hfy: b.y, fnx: 26 + f.x, fny: f.y, ffx: 31 + g.x, ffy: g.y,
      ta: PI + 0.25 + ext * 0.2, tc: 0.02, tw: 0.03, ear: -0.5, eye: 1.15, rate: 40,
    };
  },
};

/** The arc height that makes the jump peak at the given screen height. */
function arcFor(y0: number, y1: number, apex: number) {
  let lo = 0, hi = 2000;
  for (let i = 0; i < 30; i++) {
    const h = (lo + hi) / 2;
    let m = Infinity;
    for (let k = 0; k <= 1; k += 0.02) m = Math.min(m, y0 + (y1 - y0) * k - 4 * h * k * (1 - k));
    if (m > apex) lo = h; else hi = h;
  }
  return (lo + hi) / 2;
}

function ik(J: V, T: V, a: number, b: number, bend: number): [V, V] {
  const dx = T.x - J.x, dy = T.y - J.y;
  const th = Math.atan2(dy, dx);
  const d = clamp(Math.hypot(dx, dy), Math.abs(a - b) + 0.5, a + b - 0.01);
  const al = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  return [
    { x: J.x + a * Math.cos(th + bend * al), y: J.y + a * Math.sin(th + bend * al) },
    { x: J.x + d * Math.cos(th), y: J.y + d * Math.sin(th) },
  ];
}

// ---------------------------------------------------------------- world

type Anchor = { el: Element | null; rel: number }; // el null = the bottom edge of the screen
type Surf = { el: Element; left: number; right: number; top: number };
type Motion =
  | { k: "rest" }
  | { k: "walk"; to: number; speed: number; v: number }
  | { k: "air"; from: V; to: Anchor; t0: number; T: number; h: number }
  | { k: "fall"; x: number; y: number; vx: number; vy: number }
  | { k: "free"; p: V };
type Thing = {
  id: number; kind: "ball" | "treat" | "item" | "coin";
  on: Anchor | null; air: { x: number; y: number; vx: number; vy: number } | null;
  vx: number; rot: number; born: number; touched: number; gone: number; g: SVGGElement; r: number;
};

/** Element rects are read at most once per animation frame: repeated reads are free, and the cat never
 *  forces the browser to lay the page out more than once a frame. */
let frameRects = new WeakMap<Element, DOMRect>();
const rectOf = (el: Element): DOMRect => {
  let r = frameRects.get(el);
  if (!r) { r = el.getBoundingClientRect(); frameRects.set(el, r); }
  return r;
};
const newFrame = () => { frameRects = new WeakMap(); };
const live = (el: Element | null): el is Element => !!el && el.isConnected && rectOf(el).width > 0;

function findSurfaces(minW: number, catH: number): Surf[] {
  const vh = window.innerHeight, vw = window.innerWidth;
  const out: Surf[] = [];
  const seen = new Set<string>();
  const nodes = document.querySelectorAll<HTMLElement>(
    "[data-lupa-perch], main div, main section, main article, main aside, main table, main form, main button, main a",
  );
  let n = 0;
  for (const el of Array.from(nodes)) {
    if (++n > 2500) break;
    const r = rectOf(el);
    if (r.width < minW || r.height < 26) continue;
    if (r.top < catH + TOP_GAP || r.top > vh - 6) continue;
    if (r.left < -2 || r.right > vw + 2) continue;
    const key = `${Math.round(r.top / 8)}:${Math.round(r.left / 8)}:${Math.round(r.right / 8)}`;
    if (seen.has(key)) continue;
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + 2);
    if (!hit || !(hit === el || el.contains(hit) || hit.closest(".lupa-layer"))) continue;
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

// ---------------------------------------------------------------- drawing helpers

function mk<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent?: Element): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (parent) parent.appendChild(e);
  return e;
}
const f1 = (n: number) => (Math.round(n * 10) / 10).toString();

export type LupaOptions = {
  /** Double click or double tap: open the chat. */
  onDouble?: () => void;
  /** The pointer rested on her for a moment. */
  onHover?: () => void;
  onPlace?: (x: number, top: number, width: number) => void;
  /** Draw her in place (the chat panel) instead of letting her roam: layer coordinates of her paws and a size. */
  puppet?: { x: number; y: number; scale: number };
  glasses?: boolean;
};

// Kitten proportions: the poses are written for a grown cat; a kitten is shorter in the body and legs, with a big head.
const KX = 0.7, KY = 0.68, KL = 0.64, HEAD = 1.82, EYE = 1.2; // kitten: big head and eyes, short body, stubby legs
const XS = ["hx", "sx", "hdx", "hnx", "hfx", "fnx", "ffx"] as const;
const KEYS = Object.keys(BASE) as (keyof Rig)[];
const SNAPPY = new Set<string>(["eye", "mouth", "tongue", "ear"]);
const PAWS = new Set<string>(["hnx", "hny", "hfx", "hfy", "fnx", "fny", "ffx", "ffy"]);
const PAW_PAIRS = [["hnx", "hny"], ["hfx", "hfy"], ["fnx", "fny"], ["ffx", "ffy"]] as const;
const GAITS = new Set<string>(["walk", "trot", "stalk", "zoom"]);
const RESTING = new Set<string>(["stand", "sit", "look", "loaf", "think", "prof", "purr", "sad", "trill"]);
const WIDE = new Set<string>(["crouch", "arch", "stalk", "swat", "bat", "zoom", "spring", "leap"]);
const YS = ["hy", "sy", "hdy", "hny", "hfy", "fny", "ffy"] as const;

export class LupaCat {
  private layer: SVGSVGElement;
  private opts: LupaOptions;
  private reduce: boolean;
  private sc = 0.8;
  private alive = true;
  private raf = 0;
  private last = 0;
  private t = 0;

  // body state
  private rig: Rig = { ...BASE, ...SIT } as Rig;
  private pose: PoseName = "sit";
  private poseT0 = 0;
  private poseDur = 1;
  private face = 1; // -1..1, animated
  private faceTo = 1;
  private ph = 0;
  private rot = 0;
  private blinkAt = 0;
  private blinking = 0;
  private blinkLen = 0.16;
  private rv: Record<string, number> = {};
  private vr: Rig = { ...BASE };
  private sq = 0;
  private sqV = 0;
  private tailLag = 0;
  private tailV = 0;
  private rotS = 0;
  private rotV = 0;
  private bv: V = { x: 0, y: 0 };
  private ba = 0;
  private lastPos: V | null = null;
  private pupil = 0.5;
  private earTw = 0;
  private lookAt: V | null = null;
  private cursor: V | null = null;
  private cursorAt = 0;
  private carry = false;
  private tailFront = false;
  private tailDrawnFront = false;
  private fx: { kind: "hearts" | "zzz" | "think" | ""; t0: number } = { kind: "", t0: 0 };

  // world state
  private anchor: Anchor = { el: null, rel: 0 };
  private motion: Motion = { k: "rest" };
  private pos: V = { x: 0, y: 0 };
  private surfCache: { at: number; list: Surf[] } = { at: 0, list: [] };
  private things: Thing[] = [];
  private nextId = 1;
  private nextTreat = 0;
  private nextYarn = 0;

  // mind state
  private run = 0;
  private queued: ((tok: number) => Promise<void>) | null = null;
  private lastInput = Date.now();
  private lastPlay = 0;
  private lastNap = Date.now();
  private paused = false;
  private dragging: { dx: number; dy: number; sx: number; sy: number; moved: boolean } | null = null;
  private hoverTimer = 0;

  // svg nodes
  private root!: SVGGElement;
  private cat!: SVGGElement;
  private n: Record<string, SVGElement> = {};
  private puppet: LupaOptions["puppet"] | null;
  private hidden = false;
  private talkUntil = 0;
  private lastClick = 0;
  private clickTimer = 0;
  private swatDepth = 30;
  private pounceAt = 0;
  private lastCursor: V | null = null;
  private cursorSpeed = 0;

  constructor(layer: SVGSVGElement, opts: LupaOptions = {}) {
    this.layer = layer;
    this.opts = opts;
    this.puppet = opts.puppet ?? null;
    this.reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.sc = this.puppet ? this.puppet.scale : window.innerWidth < 768 ? 0.6 : 0.84;
    this.build();
    if (this.puppet) {
      this.pos = { x: this.puppet.x, y: this.puppet.y };
      this.raf = requestAnimationFrame(this.frame);
      return;
    }
    this.anchor = { el: null, rel: window.innerWidth - 120 };
    this.pos = this.screenOf(this.anchor);
    const now = performance.now();
    this.nextTreat = now + rand(25000, 45000);
    this.nextYarn = now + rand(40000, 70000);
    window.addEventListener("mousemove", this.onMouse, { passive: true });
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("resize", this.onResize);
    window.addEventListener("scroll", this.markDirty, { passive: true, capture: true });
    window.addEventListener("resize", this.markDirty);
    this.raf = requestAnimationFrame(this.frame);
    if (!this.reduce) void this.life();
  }

  /** Puppet only: strike a pose (sit, think, purr...), optionally talk for a while. */
  act(pose: PoseName, talkMs = 0) {
    this.setPose(pose);
    if (talkMs) this.talkUntil = this.t + talkMs / 1000;
  }

  /** Hide her while she's "in" the chat panel; she reappears on a box near the corner. */
  setHidden(on: boolean) {
    this.hidden = on;
    this.root.style.opacity = on ? "0" : "1";
    this.root.style.pointerEvents = on ? "none" : "";
    this.paused = on;
    if (on) this.interrupt(async (tok) => { this.setPose("sit"); while (this.hidden) await this.wait(200, tok); });
    else this.interrupt(async (tok) => { this.setPose("trill"); await this.wait(900, tok); });
  }

  destroy() {
    this.alive = false;
    window.clearTimeout(this.clickTimer);
    cancelAnimationFrame(this.raf);
    window.removeEventListener("mousemove", this.onMouse);
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("scroll", this.markDirty, { capture: true });
    window.removeEventListener("resize", this.markDirty);
    this.root.remove();
    this.things.forEach((t) => t.g.remove());
  }

  // ------------------------------------------------------------ public API

  react(kind: Reaction) {
    const acts: Record<Reaction, (tok: number) => Promise<void>> = {
      pet: (tok) => this.purr(tok, 2600),
      wave: async (tok) => { await this.sitDown(tok); this.setPose("trill"); await this.wait(500, tok); this.blinkSlow(); await this.wait(1400, tok); },
      tilt: async (tok) => { await this.sitDown(tok); this.setPose("think"); await this.wait(1300, tok); },
      stretch: (tok) => this.doStretch(tok),
      shake: async (tok) => { this.setPose("arch"); await this.hopInPlace(tok, 14); this.setPose("arch"); await this.wait(1300, tok); this.setPose("stand"); await this.wait(400, tok); },
      sad: async (tok) => { await this.sitDown(tok); this.setPose("sad"); await this.wait(2600, tok); await this.groom(tok, 1); },
      coin: (tok) => this.coinDrop(tok),
      jump: async (tok) => { this.setPose("trill"); await this.wait(250, tok); await this.hopInPlace(tok, 22); this.setPose("trill"); await this.wait(900, tok); },
      poof: (tok) => this.knockOff(tok),
      thinking: async (tok) => { await this.sitDown(tok); this.setPose("think"); this.fx = { kind: "think", t0: this.t }; await this.wait(4500, tok); this.fx.kind = ""; },
      carry: async (tok) => { this.carry = true; try { await this.stroll(tok, true); await this.stroll(tok, true); } finally { this.carry = false; } },
    };
    if (this.reduce) { this.setPose(kind === "shake" ? "arch" : kind === "sad" ? "sad" : kind === "pet" ? "purr" : "trill"); setTimeout(() => this.setPose("sit"), 1800); return; }
    this.interrupt(acts[kind]);
  }

  giveTreat() {
    const me = this.pos;
    this.spawn("treat", { x: clamp(me.x + this.faceTo * rand(60, 140) * this.sc, 20, window.innerWidth - 20), y: -20 }, rand(-40, 40));
    this.interrupt((tok) => this.seekTreat(tok));
  }

  giveYarn() {
    const me = this.pos;
    this.spawn("ball", { x: clamp(me.x + this.faceTo * rand(90, 180) * this.sc, 30, window.innerWidth - 30), y: -20 }, rand(-80, 80));
    this.interrupt((tok) => this.playYarn(tok));
  }

  nap() { this.interrupt((tok) => this.doNap(tok, 20000)); }
  jump() { this.interrupt((tok) => this.explore(tok)); }

  /** While her menu is open she sits and looks at you. */
  hold(on: boolean) {
    this.paused = on;
    if (on) this.interrupt(async (tok) => { await this.sitDown(tok); this.setPose("look"); while (this.paused) await this.wait(200, tok); });
  }

  // ------------------------------------------------------------ building the svg

  private build() {
    const d = mk("defs", {}, this.layer);
    const stops = (g: Element, list: [string, string, number?][]) => list.forEach(([o, c, a]) => mk("stop", { offset: o, "stop-color": c, "stop-opacity": a ?? 1 }, g));
    // Soft top light on the coat, a darker belly, and a lighter chest-side fade.
    stops(mk("linearGradient", { id: "lupa-coat", x1: 0, y1: 0, x2: 0, y2: 1 }, d), [["0%", "#7d8190"], ["45%", "#5f6370"], ["100%", "#3d4049"]]);
    stops(mk("radialGradient", { id: "lupa-head", cx: "38%", cy: "28%", r: "78%" }, d), [["0%", "#838797"], ["55%", "#61656f"], ["100%", "#454852"]]);
    stops(mk("radialGradient", { id: "lupa-iris", cx: "45%", cy: "40%", r: "62%" }, d), [["0%", "#ffe58f"], ["55%", "#f4bb3f"], ["100%", "#c4831a"]]);
    stops(mk("linearGradient", { id: "lupa-ear", x1: 0, y1: 0, x2: 0, y2: 1 }, d), [["0%", "#f7bfd2"], ["100%", "#d9869f"]]);
    stops(mk("radialGradient", { id: "lupa-shadow", cx: "50%", cy: "50%", r: "50%" }, d), [["0%", "#000", 0.5], ["70%", "#000", 0.18], ["100%", "#000", 0]]);
    stops(mk("radialGradient", { id: "lupa-bib", cx: "40%", cy: "35%", r: "70%" }, d), [["0%", "#ffffff"], ["100%", "#d9d5e2"]]);

    this.root = mk("g", { class: "lupa-root" }, this.layer);
    this.cat = mk("g", { class: "lupa-cat" }, this.root);
    const c = this.cat;
    const n = this.n;
    n.shadow = mk("ellipse", { cx: 0, cy: 1, rx: 30, ry: 4.2, fill: "url(#lupa-shadow)" }, c);
    const leg = (pre: string, far: boolean) => {
      const col = far ? "#3a3d46" : "#555965";
      n[pre + "1"] = mk("line", { stroke: col, "stroke-width": pre[0] === "h" ? 12 : 9, "stroke-linecap": "round" }, c);
      n[pre + "2"] = mk("line", { stroke: col, "stroke-width": pre[0] === "h" ? 7.5 : 6.8, "stroke-linecap": "round" }, c);
      if (pre[0] === "h") n[pre + "3"] = mk("line", { stroke: col, "stroke-width": 6, "stroke-linecap": "round" }, c);
      n[pre + "p"] = mk("ellipse", { rx: 5, ry: 3.2, fill: pre[0] === "f" ? (far ? "#b9b6c2" : "#e9e6f0") : col }, c);
    };
    n.tail = mk("path", { fill: "none", stroke: "#5a5e6a", "stroke-width": 8.5, "stroke-linecap": "round", "stroke-linejoin": "round" }, c);
    n.tailTip = mk("path", { fill: "none", stroke: "#3f424b", "stroke-linecap": "round", "stroke-linejoin": "round" }, c);
    leg("hf", true);
    leg("ff", true);
    n.body = mk("path", { fill: "url(#lupa-coat)", stroke: "rgba(20,21,26,.35)", "stroke-width": 0.8 }, c);
    n.stripes = mk("path", { fill: "none", stroke: "#4a4d57", "stroke-width": 2, "stroke-linecap": "round", opacity: 0.55 }, c);
    n.rim = mk("path", { fill: "none", stroke: "rgba(220,222,255,.22)", "stroke-width": 1.6, "stroke-linecap": "round" }, c);
    n.chest = mk("path", { d: "M-7 -10 Q0 -13 7 -10 Q9 -2 7 6 L5 9 L3 7 L1 10.5 L-1 7.5 L-3 10 L-5 7 L-7.5 8 Q-9.5 -1 -7 -10 Z", fill: "url(#lupa-bib)", opacity: 0.97 }, c);
    n.neck = mk("line", { stroke: "#5d606d", "stroke-width": 15, "stroke-linecap": "round" }, c);
    n.collar = mk("line", { stroke: "#8b8df9", "stroke-width": 4.5, "stroke-linecap": "round" }, c);
    n.tag = mk("circle", { r: 2.7, fill: "#f2c14e", stroke: "#a8791a", "stroke-width": 0.8 }, c);
    leg("hn", false);
    leg("fn", false);

    const h = (n.head = mk("g", {}, c)) as SVGGElement;
    n.earF = mk("g", {}, h);
    mk("path", { d: "M1 -8 Q7 -27 12 -25 Q16 -16 14 -5 Z", fill: "#4a4d58" }, n.earF);
    mk("path", { d: "M4.5 -9 Q8 -21 11 -20 Q13 -14 12 -7 Z", fill: "url(#lupa-ear)", opacity: 0.85 }, n.earF);
    n.earN = mk("g", {}, h);
    mk("path", { d: "M-13 -4 Q-14 -24 -9 -26 Q-2 -22 3 -10 Z", fill: "#5d606d" }, n.earN);
    mk("path", { d: "M-10.5 -7 Q-11 -20 -8 -21 Q-3.5 -18 0 -10 Z", fill: "url(#lupa-ear)" }, n.earN);
    mk("path", { d: "M-9 -9 q0.5 -4 1.5 -7 M-6.5 -9.5 q0.6 -3 1.6 -5.5", stroke: "#fbe3ec", "stroke-width": 0.6, fill: "none", opacity: 0.8 }, n.earN);
    // head with a little cheek fluff
    mk("path", { d: "M-15 2 Q-17 -15 0 -15 Q16 -15 16 0 Q16 10 7 12 Q0 13 -6 12 L-9 13 L-10 10.5 L-13 11 L-13.5 8 L-16.5 7.5 Z", fill: "url(#lupa-head)" }, h);
    mk("path", { d: "M-3.5 -14.5 q1 3.5 0 6 M1 -15 l0 6 M5.5 -14.5 q-1 3.5 0 6", stroke: "#3b3e47", "stroke-width": 1.5, "stroke-linecap": "round", fill: "none" }, h);
    mk("path", { d: "M-2 -15 q1 -3 3 -2 q0 -3 2.5 -1.5", stroke: "#6d7180", "stroke-width": 1.2, fill: "none", "stroke-linecap": "round" }, h);
    mk("ellipse", { cx: 10, cy: 6, rx: 6.8, ry: 5, fill: "#ece9f2" }, h);
    mk("ellipse", { cx: -4, cy: 5, rx: 3.2, ry: 1.8, fill: "#f7a8c8", opacity: 0.35 }, h);
    const eye = (key: string, cx: number, rx0: number, ry0: number) => {
      const rx = rx0 * EYE, ry = ry0 * EYE;
      const g = mk("g", {}, h);
      mk("ellipse", { cx, cy: -2.5, rx, ry, fill: "url(#lupa-iris)", stroke: "#1d1e24", "stroke-width": 0.9 }, g);
      mk("ellipse", { cx, cy: -0.6, rx: rx * 0.78, ry: ry * 0.5, fill: "#ffe9a6", opacity: 0.35 }, g);
      n[key + "p"] = mk("ellipse", { cx, cy: -2.5, rx: rx * 0.5, ry: ry * 0.82, fill: "#121318" }, g);
      mk("circle", { cx: cx - rx * 0.32, cy: -2.5 - ry * 0.42, r: rx * 0.3, fill: "#fff" }, g);
      mk("circle", { cx: cx + rx * 0.3, cy: -2.5 + ry * 0.35, r: rx * 0.13, fill: "#fff", opacity: 0.9 }, g);
      // a soft shade under the upper lid gives the eye depth
      mk("path", { d: `M${cx - rx * 0.92} ${-2.5 - ry * 0.3} Q${cx} ${-2.5 - ry * 1.05} ${cx + rx * 0.92} ${-2.5 - ry * 0.3} Q${cx} ${-2.5 - ry * 0.62} ${cx - rx * 0.92} ${-2.5 - ry * 0.3} Z`, fill: "#7a4a0c", opacity: 0.28 }, g);
      n[key] = g;
      n[key + "c"] = mk("path", { d: `M${cx - rx} -2 q${rx} 3.5 ${rx * 2} 0`, stroke: "#1d1e24", "stroke-width": 1.4, fill: "none", "stroke-linecap": "round", opacity: 0 }, h);
    };
    eye("eyeN", 2, 5.3, 6);
    eye("eyeF", 12.4, 3.5, 5.6);
    n.mouthO = mk("ellipse", { cx: 12, cy: 8.5, rx: 3, ry: 0.1, fill: "#5a1f2c" }, h);
    n.tongue = mk("ellipse", { cx: 14.5, cy: 8.5, rx: 2.3, ry: 1.7, fill: "#f08aa6", opacity: 0 }, h);
    mk("path", { d: "M13.6 2.6 L16.8 2.6 L15.2 4.6 Z", fill: "#e98aa4" }, h);
    mk("circle", { cx: 14.6, cy: 3.1, r: 0.5, fill: "#fff", opacity: 0.7 }, h);
    mk("path", { d: "M15.2 4.8 q-0.4 1.8 -2.6 1.8 M15.2 4.8 q0.6 1.6 2.2 1.4", stroke: "#1d1e24", "stroke-width": 0.8, fill: "none", "stroke-linecap": "round" }, h);
    mk("path", { d: "M12 6 L27 3 M12 7 L27 8 M11.5 8 L25 12", stroke: "#d8d4e0", "stroke-width": 0.6, opacity: 0.8 }, h);
    n.glasses = mk("g", { opacity: 0 }, h);
    mk("circle", { cx: 2, cy: -2.5, r: 7.4, fill: "rgba(255,255,255,0.12)", stroke: "#24252b", "stroke-width": 1.5 }, n.glasses);
    mk("ellipse", { cx: 12.6, cy: -2.8, rx: 4.6, ry: 6.8, fill: "rgba(255,255,255,0.12)", stroke: "#24252b", "stroke-width": 1.5 }, n.glasses);
    mk("path", { d: "M9.4 -3.5 q-0.5 -1.6 -1.2 0 M-5.4 -3 L-14 -5", stroke: "#24252b", "stroke-width": 1.4, fill: "none", "stroke-linecap": "round" }, n.glasses);
    mk("path", { d: "M-1.5 -7 q2 -1.5 4 -0.5", stroke: "#fff", "stroke-width": 0.9, fill: "none", opacity: 0.6 }, n.glasses);
    n.parcel = mk("g", { opacity: 0 }, h);
    mk("rect", { x: 13, y: 5, width: 11, height: 8.5, rx: 1.5, fill: "#d9a86c", stroke: "#7a5a35", "stroke-width": 1 }, n.parcel);
    mk("rect", { x: 17.6, y: 5, width: 2, height: 8.5, fill: "#e8c48f" }, n.parcel);

    // effects above her head, in screen space
    n.fx = mk("g", { opacity: 0 }, this.root);
    for (let i = 0; i < 3; i++) n["fx" + i] = mk("text", { "font-size": 14, "font-weight": 700, fill: "#8b8df9", "text-anchor": "middle" }, n.fx);

    if (this.puppet) { n.glasses.setAttribute("opacity", this.opts.glasses ? "1" : "0"); return; }
    // generous invisible hit area
    n.hit = mk("rect", { x: -40, y: -76, width: 92, height: 78, fill: "transparent", style: "pointer-events:all;cursor:grab;touch-action:none" }, c);
    n.hit.addEventListener("pointerdown", this.onDown as EventListener);
    n.hit.addEventListener("pointermove", this.onMove as EventListener);
    n.hit.addEventListener("pointerup", this.onUp as EventListener);
    n.hit.addEventListener("pointercancel", this.onUp as EventListener);
    n.hit.addEventListener("pointerenter", () => {
      window.clearTimeout(this.hoverTimer);
      this.hoverTimer = window.setTimeout(() => { if (!this.dragging) this.opts.onHover?.(); }, 700);
    });
    n.hit.addEventListener("pointerleave", () => window.clearTimeout(this.hoverTimer));
  }

  // ------------------------------------------------------------ frame

  private frame = (now: number) => {
    if (!this.alive) return;
    const dt = Math.min(0.25, this.last ? (now - this.last) / 1000 : 0.016);
    this.last = now;
    this.t += dt;
    newFrame();
    if (!this.puppet) this.step(dt, now);
    if (!this.puppet && this.motion.k === "rest" && (this.surfDirty || now - this.surfCache.at > 2500)) this.warmSurfaces();
    this.animate(dt);
    this.draw();
    this.raf = requestAnimationFrame(this.frame);
  };

  private screenOf(a: Anchor): V {
    if (!live(a.el)) return { x: clamp(a.rel, 60 * this.sc, window.innerWidth - 60 * this.sc), y: window.innerHeight - 2 };
    const r = rectOf(a.el);
    return { x: r.left + this.clampRel(a, a.rel), y: r.top };
  }
  private clampRel(a: Anchor, rel: number) {
    const m = 34 * this.sc;
    if (!live(a.el)) return clamp(rel, 60 * this.sc, window.innerWidth - 60 * this.sc);
    const w = rectOf(a.el).width;
    return w < m * 2 ? w / 2 : clamp(rel, m, w - m);
  }
  // Scanning the page for boxes costs a layout pass and some hit tests, so the list is kept until the
  // page scrolls or resizes, refreshed while the browser is idle, and "force" only refreshes a stale list.
  private surfaces(force = false) {
    const now = performance.now();
    const age = now - this.surfCache.at;
    if (age > (force ? 200 : 1200) || (this.surfDirty && age > 150)) {
      this.surfCache = { at: now, list: findSurfaces(80 * this.sc, 80 * this.sc) };
      this.surfDirty = false;
    }
    return this.surfCache.list;
  }
  private surfDirty = true;
  private idleScan = 0;
  private markDirty = () => { this.surfDirty = true; };
  private warmSurfaces() {
    if (this.idleScan || performance.now() - this.surfCache.at < 900) return;
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const run = () => { this.idleScan = 0; if (this.alive) { newFrame(); this.surfCache = { at: performance.now(), list: findSurfaces(80 * this.sc, 80 * this.sc) }; this.surfDirty = false; } };
    this.idleScan = ric ? ric(run, { timeout: 1500 }) : window.setTimeout(run, 300);
  }

  private step(dt: number, now: number) {
    const m = this.motion;
    let p: V;
    if (m.k === "free") p = m.p;
    else if (m.k === "air") {
      const k = Math.min(1, (now - m.t0) / m.T);
      const end = this.screenOf(m.to);
      p = { x: lerp(m.from.x, end.x, k), y: lerp(m.from.y, end.y, k) - m.h * 4 * k * (1 - k) };
      const vy = (end.y - m.from.y) - m.h * 4 * (1 - 2 * k), vx = (end.x - m.from.x);
      this.rot = clamp(Math.atan2(vy, Math.abs(vx) + 1), -0.7, 0.7) * 0.8;
      if (this.pose === "spring" && k > 0.16) this.setPose("leap");
      if (this.pose === "leap" && k > 0.55) this.setPose("reach");
      if (k >= 1) {
        this.anchor = { el: live(m.to.el) ? m.to.el : null, rel: live(m.to.el) ? this.clampRel(m.to, m.to.rel) : end.x };
        this.motion = { k: "rest" }; this.rot = 0;
        // Landing speed (px/s, downward) drives how far the body sinks and rebounds.
        const vLand = ((end.y - m.from.y) + m.h * 4) / (m.T / 1000);
        this.impact(vLand);
      }
    } else if (m.k === "fall") {
      const y0 = m.y;
      m.vy += G * dt; m.x += m.vx * dt; m.y += m.vy * dt;
      m.x = clamp(m.x, 40, window.innerWidth - 40);
      this.rot = 0;
      const land = this.surfaceBetween(m.x, y0, m.y);
      if (land) { this.anchor = { el: land.el, rel: m.x - land.left }; this.motion = { k: "rest" }; this.impact(m.vy); }
      else if (m.y >= window.innerHeight - 2) { this.anchor = { el: null, rel: m.x }; this.motion = { k: "rest" }; this.impact(m.vy); }
      p = { x: m.x, y: m.y };
    } else {
      const a = this.anchor;
      if (m.k === "walk") {
        const left = Math.abs(m.to - a.rel);
        const want = Math.min(m.speed, Math.sqrt(2 * 520 * left) + 6);
        m.v += (want - m.v) * Math.min(1, dt * 6);
        const step = Math.max(4, m.v) * dt, d = m.to - a.rel;
        if (Math.abs(d) <= step) { a.rel = m.to; this.motion = { k: "rest" }; } else a.rel += Math.sign(d) * step;
        this.ph += Math.min(step, Math.abs(d)) / (this.sc * KX) * (this.pose === "trot" ? 1 / 72 : this.pose === "zoom" ? 0.32 / 50 : this.pose === "stalk" ? 0.72 / 16 : 0.62 / 22);
      }
      p = this.screenOf(a);
      if (a.el && (!live(a.el) || p.y < TOP_GAP + 70 * this.sc || p.y > window.innerHeight + 4)) this.lost();
    }
    this.pos = p;
    this.updateThings(dt, now);
    if (!this.reduce && !this.paused) {
      if (now > this.nextTreat) { this.nextTreat = now + rand(45000, 95000); if (this.things.filter((t) => t.kind === "treat").length < 2) this.popTreat(); }
      if (now > this.nextYarn) { this.nextYarn = now + rand(80000, 150000); if (!this.things.some((t) => t.kind === "ball")) this.spawn("ball", { x: rand(80, window.innerWidth - 80), y: -30 }, rand(-120, 120)); }
    }
  }

  private surfaceBetween(x: number, y0: number, y1: number): Surf | null {
    let best: Surf | null = null;
    for (const s of this.surfaces()) {
      if (x < s.left + 6 || x > s.right - 6) continue;
      if (s.top < y0 - 2 || s.top > y1) continue;
      if (!best || s.top < best.top) best = s;
    }
    return best;
  }

  private lostAt = 0;
  private lost() {
    const now = performance.now();
    if (now - this.lostAt < 900) return;
    this.lostAt = now;
    this.interrupt(async (tok) => {
      const from = { x: clamp(this.pos.x, 40, window.innerWidth - 40), y: clamp(this.pos.y, TOP_GAP + 40, window.innerHeight - 4) };
      this.anchor = { el: null, rel: from.x };
      const s = this.nearest(this.surfaces(true), from, 2);
      const to: Anchor = s ? { el: s.el, rel: from.x - s.left } : { el: null, rel: from.x };
      this.setPose("leap");
      await this.fly(from, to, 0.5, 24, tok);
      await this.landing(tok);
    });
  }

  // ------------------------------------------------------------ animation

  private setPose(p: PoseName, dur = 1) {
    if (this.pose !== p) { this.pose = p; this.poseT0 = this.t; }
    this.poseDur = dur;
  }

  private animate(dt: number) {
    const fn = POSES[this.pose];
    const ctx: Ctx = { t: this.reduce ? 0 : this.t, ph: this.ph, k: (this.t - this.poseT0) / this.poseDur, d: this.swatDepth };
    const out = fn(ctx);
    const target = { ...BASE, ...out } as Rig;
    // Breathing: the chest rises a little on every resting pose that doesn't breathe by itself.
    if (RESTING.has(this.pose) && !this.reduce) {
      const br = Math.sin(this.t * 2.3);
      target.sy -= br * 0.55; target.hy -= br * 0.2; target.hdy -= br * 0.25;
    }
    for (const key of XS) target[key] *= KX;
    for (const key of YS) target[key] *= KY;
    if (this.t < this.talkUntil) target.mouth = 0.18 + Math.abs(Math.sin(this.t * 13)) * 0.32;
    if (this.reduce) target.tw = 0;
    const rate = out.rate ?? 9;
    const first = this.t < 0.05;
    const r = this.rig as Record<string, number>, tv = target as Record<string, number>, vel = this.rv;
    const gaitPose = GAITS.has(this.pose);
    // Joints move on critically damped springs: they ease out of rest and into the target, with no sudden
    // change of speed when a new pose starts mid-motion. Paws in a gait track their footfalls tightly so they
    // never slide; eyelids, mouth and ears stay snappy.
    const w = clamp(rate * 1.4, 3, 48);
    for (const key of KEYS) {
      const x = r[key], g = tv[key];
      if (first) { r[key] = g; vel[key] = 0; continue; }
      if (SNAPPY.has(key)) { r[key] = lerp(x, g, 1 - Math.exp(-dt * rate * 1.3)); vel[key] = 0; continue; }
      if (gaitPose && PAWS.has(key)) {
        const nx = lerp(x, g, 1 - Math.exp(-dt * Math.max(rate, 42)));
        vel[key] = (nx - x) / Math.max(dt, 1e-3); r[key] = nx; continue;
      }
      const e = x - g, v = vel[key] ?? 0, ex = Math.exp(-w * dt), c = v + w * e;
      r[key] = g + (e + c * dt) * ex;
      vel[key] = (v - w * c * dt) * ex;
    }

    // Landing squash and take-off stretch: an underdamped spring, so the body sinks, rebounds and settles.
    for (let left = dt; left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120), W = 17, Z = 0.36;
      this.sqV += (-W * W * this.sq - 2 * Z * W * this.sqV) * h;
      this.sq = clamp(this.sq + this.sqV * h, -1.1, 1.5);
    }
    // Body velocity in her own frame drives the tail's lag and whip, and how far the body leans into a jump.
    const px = this.pos.x, py = this.pos.y;
    if (this.lastPos && dt > 0) {
      const f = Math.sign(this.face || 1);
      const vx = clamp(((px - this.lastPos.x) / dt) * f / this.sc, -1500, 1500), vy = clamp((py - this.lastPos.y) / dt / this.sc, -2500, 2500);
      const k = 1 - Math.exp(-dt * 14);
      const ax = (vx - this.bv.x) / Math.max(dt, 1e-3);
      this.bv = { x: lerp(this.bv.x, vx, k), y: lerp(this.bv.y, vy, k) };
      this.ba = lerp(this.ba, clamp(ax, -6000, 6000), k);
    }
    this.lastPos = { x: px, y: py };
    const grounded = this.motion.k === "rest" || this.motion.k === "walk";
    const lagT = clamp(this.bv.y * 0.0011, -0.75, 0.75) - clamp(this.ba * 0.00018, -0.35, 0.35) - (grounded ? 0 : clamp(this.bv.x * 0.0003, -0.2, 0.2));
    for (let left = dt; left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120), W = 7.5, Z = 0.32;
      this.tailV += (W * W * (lagT - this.tailLag) - 2 * Z * W * this.tailV) * h;
      this.tailLag += this.tailV * h;
    }
    // Rotation in the air eases in and out instead of snapping on take-off and touch-down.
    { const e = this.rotS - this.rot, W = 16, ex = Math.exp(-W * dt), c = this.rotV + W * e; this.rotS = this.rot + (e + c * dt) * ex; this.rotV = (this.rotV - W * c * dt) * ex; }

    // The drawn rig: smoothed joints plus squash, and paws that lift whenever they travel along the ground.
    const vr = this.vr as Record<string, number>;
    for (const key of KEYS) vr[key] = r[key];
    vr.hy += this.sq * 5; vr.sy += this.sq * 7.5; vr.hdy += this.sq * 8.5; vr.hdx -= this.sq * 1.2;
    if (!gaitPose && grounded) {
      for (const [kx, ky] of PAW_PAIRS) {
        if (tv[ky] < -1.5) continue;
        const speed = Math.abs(vel[kx] ?? 0);
        vr[ky] -= clamp((speed - 6) * 0.05, 0, 8);
      }
    }
    // Pupils widen and narrow smoothly.
    const wide = WIDE.has(this.pose) ? 0.74 : 0.5;
    this.pupil = lerp(this.pupil, wide, 1 - Math.exp(-dt * 5));

    // facing turns over ~0.25s
    this.face += clamp(this.faceTo - this.face, -dt * 8, dt * 8);
    // blinking (eyelids close fast and open a touch slower) and ear flicks
    if (this.t > this.blinkAt) { this.blink(0.16); this.blinkAt = this.t + rand(2.5, 6); if (chance(0.18)) this.blinkAt = this.t + 0.3; }
    if (this.blinking > 0) this.blinking -= dt;
    if (this.earTw > 0) this.earTw -= dt; else if (chance(dt * 0.12)) this.earTw = 0.18;
    this.tailFront = !!out.front;
  }

  private blink(len: number) { this.blinking = len; this.blinkLen = len; }
  /** How open the eyes are drawn this frame. */
  private eyeOpen(eye: number) {
    if (this.blinking <= 0) return eye;
    const b = 1 - this.blinking / this.blinkLen;
    const c = b < 0.35 ? smooth(b / 0.35) : 1 - smooth((b - 0.35) / 0.65);
    return lerp(eye, 0.05, c);
  }

  private toLocal(p: V): V {
    const f = this.face >= 0 ? 1 : -1;
    return { x: (p.x - this.pos.x) / (this.sc * f), y: (p.y - this.pos.y) / this.sc };
  }

  private draw() {
    const R = this.vr, n = this.n, sc = this.sc;
    // Width never drops below about a third: the turn snaps through the thin middle in a frame or two
    // (hidden by the dip below) instead of showing a paper-thin cat.
    const fScale = Math.sign(this.face || 1) * Math.max(0.3, Math.pow(Math.abs(this.face), 0.45));
    // Turning round: she dips a little at the middle of the turn instead of flipping like a card.
    const turn = 1 - Math.min(1, Math.abs(this.face));
    const sy = sc * (1 - turn * 0.07);
    this.cat.setAttribute("transform", `translate(${f1(this.pos.x)} ${f1(this.pos.y)}) scale(${(sc * fScale).toFixed(3)} ${sy.toFixed(3)}) rotate(${f1(this.rotS * 57.3 * Math.sign(this.face || 1))} 0 -30)`);
    const H = { x: R.hx, y: R.hy }, S = { x: R.sx, y: R.sy };
    const L = Math.hypot(S.x - H.x, S.y - H.y) || 1;
    const u = { x: (S.x - H.x) / L, y: (S.y - H.y) / L }, nn = { x: u.y, y: -u.x };
    const rH = 16.5 + R.puff * 2, rS = 14.5 + R.puff * 2, rm = (rH + rS) / 2;
    const P = (p: V, a: number, b: number) => ({ x: p.x + u.x * a + nn.x * b, y: p.y + u.y * a + nn.y * b });
    const mid = { x: (H.x + S.x) / 2, y: (H.y + S.y) / 2 };
    const ht = P(H, 0, rH), st = P(S, 0, rS), sb = P(S, 0, -rS), hb = P(H, 0, -rH);
    const top = P(mid, 0, rm - 0.5 + R.arch * 18), bot = P(mid, 0, -(rm + 3 - R.arch * 3));
    n.body.setAttribute("d",
      `M${f1(ht.x)} ${f1(ht.y)} Q${f1(top.x)} ${f1(top.y)} ${f1(st.x)} ${f1(st.y)} A${rS} ${rS} 0 0 1 ${f1(sb.x)} ${f1(sb.y)} Q${f1(bot.x)} ${f1(bot.y)} ${f1(hb.x)} ${f1(hb.y)} A${rH} ${rH} 0 0 1 ${f1(ht.x)} ${f1(ht.y)} Z`);
    const rimA = P(H, -4, rH - 1.5), rimB = P(S, 2, rS - 1.5), rimC = P(mid, 0, rm - 1.6 + R.arch * 18);
    n.rim.setAttribute("d", `M${f1(rimA.x)} ${f1(rimA.y)} Q${f1(rimC.x)} ${f1(rimC.y)} ${f1(rimB.x)} ${f1(rimB.y)}`);
    let sd = "";
    for (const [a, len] of [[-10, 7], [-4, 8], [2, 6.5]] as const) {
      const p0 = P(H, rm * 0 + a + 14, rH + R.arch * 6 - 0.6), p1 = P(H, a + 15.5, rH + R.arch * 6 - len);
      sd += `M${f1(p0.x)} ${f1(p0.y)} Q${f1(p1.x + 1.5)} ${f1((p0.y + p1.y) / 2)} ${f1(p1.x)} ${f1(p1.y)} `;
    }
    n.stripes.setAttribute("d", sd);
    const ch = P(S, 4, -5);
    n.chest.setAttribute("transform", `translate(${f1(ch.x)} ${f1(ch.y)}) rotate(${f1(Math.atan2(u.y, u.x) * 57.3)}) scale(0.82)`);

    // head, neck, collar
    const hd = { x: R.hdx, y: R.hdy };
    let hda = R.hda;
    let pup = { x: 0, y: 0 };
    const target = this.lookAt ?? (this.cursor && performance.now() - this.cursorAt < 4000 ? this.cursor : null);
    if (target && R.eye > 0.2 && this.pose !== "eat" && this.pose !== "lick" && this.pose !== "wash") {
      const l = this.toLocal(target);
      const dx = l.x - hd.x, dy = l.y - hd.y;
      if (dx > -40) hda += clamp(Math.atan2(dy, Math.max(20, dx)) * 0.35, -0.3, 0.3);
      const d = Math.hypot(dx, dy) || 1;
      pup = { x: clamp(dx / d, -1, 1) * 1.6, y: clamp(dy / d, -1, 1) * 1.3 };
    }
    const ns = P(S, 5, 5);
    n.neck.setAttribute("x1", f1(ns.x)); n.neck.setAttribute("y1", f1(ns.y));
    n.neck.setAttribute("x2", f1(hd.x - 4)); n.neck.setAttribute("y2", f1(hd.y + 4));
    const cc = { x: lerp(ns.x, hd.x, 0.5), y: lerp(ns.y, hd.y, 0.5) };
    const dl = Math.hypot(hd.x - ns.x, hd.y - ns.y) || 1;
    let pp = { x: -(hd.y - ns.y) / dl, y: (hd.x - ns.x) / dl };
    if (pp.y < 0) pp = { x: -pp.x, y: -pp.y };
    n.collar.setAttribute("x1", f1(cc.x - pp.x * 7.5)); n.collar.setAttribute("y1", f1(cc.y - pp.y * 7.5));
    n.collar.setAttribute("x2", f1(cc.x + pp.x * 7.5)); n.collar.setAttribute("y2", f1(cc.y + pp.y * 7.5));
    n.tag.setAttribute("cx", f1(cc.x + pp.x * 9.3)); n.tag.setAttribute("cy", f1(cc.y + pp.y * 9.3));
    n.head.setAttribute("transform", `translate(${f1(hd.x)} ${f1(hd.y)}) rotate(${f1(hda * 57.3)}) scale(${HEAD})`);
    const ear = R.ear - (this.earTw > 0 ? 0.35 : 0);
    n.earN.setAttribute("transform", `rotate(${f1(ear * 40)} -4 -9)`);
    n.earF.setAttribute("transform", `rotate(${f1(ear * 40)} 9 -8)`);
    const open = clamp(this.eyeOpen(R.eye), 0, 1.2);
    for (const [key, cx, rx0] of [["eyeN", 2, 5.3], ["eyeF", 12.4, 3.5]] as const) {
      const rx = rx0 * EYE;
      n[key].setAttribute("transform", `translate(0 -2.5) scale(1 ${f1(Math.max(0.05, open))}) translate(0 2.5)`);
      n[key].setAttribute("opacity", open < 0.15 ? "0" : "1");
      n[key + "c"].setAttribute("opacity", open < 0.15 ? "1" : "0");
      n[key + "p"].setAttribute("cx", f1(cx + pup.x));
      n[key + "p"].setAttribute("cy", f1(-2.5 + pup.y));
      n[key + "p"].setAttribute("rx", (rx * this.pupil).toFixed(2));
    }
    n.mouthO.setAttribute("ry", f1(Math.max(0.1, R.mouth * 4)));
    n.tongue.setAttribute("opacity", R.tongue > 0.3 || R.mouth > 0.6 ? "1" : "0");
    n.tongue.setAttribute("cx", f1(14.5 + R.tongue * 1.5 - (R.mouth > 0.6 ? 2.5 : 0)));
    n.parcel.setAttribute("opacity", this.carry ? "1" : "0");

    // legs
    const legH = (pre: string, paw: V, hk: number, depth: number) => {
      const J = P(H, -2 + depth * 0.8, -4);
      const hockOff = { x: lerp(-4, -11, hk) * KL, y: lerp(-15, -1.5, hk) * KL };
      const hock = { x: paw.x + hockOff.x, y: paw.y + hockOff.y };
      const [K, E] = ik(J, hock, 22 * KL, 21 * KL, -1);
      const P2 = { x: E.x - hockOff.x, y: E.y - hockOff.y };
      this.line(pre + "1", J, K); this.line(pre + "2", K, E); this.line(pre + "3", E, P2);
      n[pre + "p"].setAttribute("cx", f1(P2.x + 2)); n[pre + "p"].setAttribute("cy", f1(P2.y - 1));
    };
    const legF = (pre: string, paw: V, depth: number) => {
      const J = P(S, -2 + depth * 0.8, -5);
      const [K, E] = ik(J, paw, 20 * KL, 23 * KL, 1);
      this.line(pre + "1", J, K); this.line(pre + "2", K, E);
      n[pre + "p"].setAttribute("cx", f1(E.x + 2.5)); n[pre + "p"].setAttribute("cy", f1(E.y - 1));
    };
    legH("hf", { x: R.hfx, y: R.hfy }, R.hkf, 4);
    legF("ff", { x: R.ffx, y: R.ffy }, 4);
    legH("hn", { x: R.hnx, y: R.hny }, R.hkn, 0);
    legF("fn", { x: R.fnx, y: R.fny }, 0);

    // tail
    const grounded = this.motion.k !== "air" && this.motion.k !== "fall" && this.motion.k !== "free";
    let tp = P(H, -11, 5);
    let dpath = `M${f1(tp.x)} ${f1(tp.y)}`;
    const pts: V[] = [tp];
    const N = 8;
    for (let i = 1; i <= N; i++) {
      const a = R.ta + R.tc * i + R.tw * Math.sin(this.t * 2.3 - i * 0.55) * (i / N) * 3 + this.tailLag * Math.pow(i / N, 1.25) * 0.7;
      tp = { x: tp.x + Math.cos(a) * 4, y: tp.y + Math.sin(a) * 4 };
      if (grounded && tp.y > -3) tp.y = -3;
      pts.push(tp);
    }
    for (let i = 1; i < N; i++) {
      const m2 = { x: (pts[i].x + pts[i + 1].x) / 2, y: (pts[i].y + pts[i + 1].y) / 2 };
      dpath += ` Q${f1(pts[i].x)} ${f1(pts[i].y)} ${f1(m2.x)} ${f1(m2.y)}`;
    }
    dpath += ` L${f1(pts[N].x)} ${f1(pts[N].y)}`;
    n.tail.setAttribute("d", dpath);
    let tipD = `M${f1(pts[N - 2].x)} ${f1(pts[N - 2].y)}`;
    for (let i = N - 1; i <= N; i++) tipD += ` L${f1(pts[i].x)} ${f1(pts[i].y)}`;
    n.tailTip.setAttribute("d", tipD);
    // The contact shadow tightens and fades as she leaves the ground.
    n.shadow.setAttribute("opacity", grounded ? "1" : "0.25");
    n.shadow.setAttribute("rx", grounded ? "30" : "21");
    n.tail.setAttribute("stroke-width", f1(7.5 + R.puff * 5));
    n.tailTip.setAttribute("stroke-width", f1(7.6 + R.puff * 5));
    if (this.tailFront !== this.tailDrawnFront) {
      this.tailDrawnFront = this.tailFront;
      if (this.tailFront) this.cat.insertBefore(n.tail, n.hn1); else this.cat.insertBefore(n.tail, n.shadow.nextSibling);
      this.cat.insertBefore(n.tailTip, n.tail.nextSibling);
    }

    // effects
    const fx = this.fx.kind;
    const sleeping = this.pose === "sleep";
    const show = fx || sleeping ? (sleeping ? "zzz" : fx) : "";
    n.fx.setAttribute("opacity", show ? "1" : "0");
    if (show) {
      const hx = this.pos.x + R.hdx * sc * Math.sign(this.face || 1), hy = this.pos.y + R.hdy * sc - 26;
      for (let i = 0; i < 3; i++) {
        const e = n["fx" + i];
        const ph = ((this.t - this.fx.t0) * 0.7 + i / 3) % 1;
        if (show === "zzz") { e.textContent = i === 2 ? "Z" : "z"; e.setAttribute("x", f1(hx + 8 + ph * 18)); e.setAttribute("y", f1(hy - ph * 30)); e.setAttribute("opacity", f1(Math.sin(ph * PI))); e.setAttribute("font-size", String(10 + i * 3)); e.setAttribute("fill", "#8b8df9"); }
        else if (show === "hearts") { e.textContent = "♥"; e.setAttribute("x", f1(hx - 14 + i * 14)); e.setAttribute("y", f1(hy - ph * 34)); e.setAttribute("opacity", f1(Math.sin(ph * PI))); e.setAttribute("fill", i === 1 ? "#f7a8c8" : "#f0607e"); e.setAttribute("font-size", "14"); }
        else { e.textContent = "•"; e.setAttribute("x", f1(hx + 4 + i * 8)); e.setAttribute("y", f1(hy - 6 - Math.max(0, Math.sin((this.t * 4 - i * 0.6))) * 4)); e.setAttribute("opacity", "1"); e.setAttribute("fill", "#8b8df9"); e.setAttribute("font-size", "18"); }
      }
    }
    this.opts.onPlace?.(this.pos.x, this.pos.y - 72 * sc, 90 * sc);
  }

  private line(key: string, a: V, b: V) {
    const e = this.n[key];
    e.setAttribute("x1", f1(a.x)); e.setAttribute("y1", f1(a.y)); e.setAttribute("x2", f1(b.x)); e.setAttribute("y2", f1(b.y));
  }

  // ------------------------------------------------------------ things: yarn, treats, knocked-off items, coins

  private spawn(kind: Thing["kind"], at: V, vx: number, on: Anchor | null = null): Thing {
    const g = mk("g", { class: "lupa-thing" }, this.layer);
    const r = kind === "ball" ? 11 : kind === "treat" ? 6 : kind === "coin" ? 8 : 8;
    if (kind === "ball") {
      mk("circle", { r: 11, fill: "#e0607e", stroke: "#a83256", "stroke-width": 1.4 }, g);
      mk("path", { d: "M-9 -4 Q0 2 9 -5 M-10 2 Q0 8 10 1 M-4 -10 Q-7 0 -3 10 M4 -10 Q7 0 3 10", stroke: "#ffc2d4", "stroke-width": 1.2, fill: "none" }, g);
      mk("path", { d: "M8 7 q7 4 4 12", stroke: "#e0607e", "stroke-width": 1.4, fill: "none" }, g);
      g.style.pointerEvents = "all";
      g.style.cursor = "pointer";
    } else if (kind === "treat") {
      mk("path", { d: "M-7 0 Q-1 -5 4 0 Q-1 5 -7 0 Z", fill: "#e8a25a", stroke: "#9c5f22", "stroke-width": 1 }, g);
      mk("path", { d: "M4 0 L8.5 -3.5 L7.5 0 L8.5 3.5 Z", fill: "#e8a25a", stroke: "#9c5f22", "stroke-width": 1 }, g);
      mk("circle", { cx: -4, cy: -0.6, r: 0.9, fill: "#3a2410" }, g);
    } else if (kind === "coin") {
      mk("circle", { r: 8, fill: "#f2c14e", stroke: "#a8791a", "stroke-width": 1.6 }, g);
      mk("text", { y: 3.5, "text-anchor": "middle", "font-size": 8, "font-weight": 700, fill: "#a8791a" }, g).textContent = "Rs";
    } else {
      mk("path", { d: "M-6 -10 L6 -10 L5 6 Q0 9 -5 6 Z", fill: "#8b8df9", stroke: "#4b4dbf", "stroke-width": 1.2 }, g);
      mk("path", { d: "M6 -6 q5 0 5 4 q0 4 -5 4", fill: "none", stroke: "#4b4dbf", "stroke-width": 1.6 }, g);
    }
    const now = performance.now();
    const t: Thing = { id: this.nextId++, kind, on, air: on ? null : { x: at.x, y: at.y, vx, vy: 0 }, vx: on ? vx : 0, rot: 0, born: now, touched: now, gone: 0, g, r };
    if (kind === "ball") g.addEventListener("pointerdown", (e) => { e.stopPropagation(); this.flick(t); });
    this.things.push(t);
    return t;
  }

  private popTreat() {
    const list = this.surfaces(true).filter((s) => s.el !== this.anchor.el);
    const s = list[Math.floor(Math.random() * list.length)];
    if (!s) return;
    const t = this.spawn("treat", { x: 0, y: 0 }, 0, { el: s.el, rel: rand(20, s.right - s.left - 20) });
    t.g.style.transformOrigin = "center";
  }

  private flick(t: Thing) {
    this.lastInput = Date.now();
    const dir = chance(0.5) ? -1 : 1;
    if (t.on) { t.vx = dir * rand(260, 420); } else if (t.air) t.air.vx = dir * rand(200, 300);
    t.touched = performance.now();
    if (!this.paused && !this.dragging) this.interrupt((tok) => this.playYarn(tok));
  }

  private thingPos(t: Thing): V {
    if (t.air) return { x: t.air.x, y: t.air.y };
    if (t.on && live(t.on.el)) { const r = rectOf(t.on.el); return { x: r.left + t.on.rel, y: r.top - t.r }; }
    return { x: t.on?.rel ?? 0, y: window.innerHeight - t.r };
  }

  private updateThings(dt: number, now: number) {
    const vw = window.innerWidth, vh = window.innerHeight;
    for (const t of this.things) {
      if (t.air) {
        const a = t.air, y0 = a.y;
        a.vy += G * dt * (t.kind === "treat" ? 0.8 : 1);
        a.x += a.vx * dt; a.y += a.vy * dt;
        if (a.x < t.r) { a.x = t.r; a.vx = Math.abs(a.vx) * 0.5; }
        if (a.x > vw - t.r) { a.x = vw - t.r; a.vx = -Math.abs(a.vx) * 0.5; }
        t.rot += (a.vx * dt) / t.r;
        if (a.vy > 0) {
          const s = this.surfaceBetween(a.x, y0 + t.r, a.y + t.r);
          if (s || a.y + t.r >= vh) {
            if (t.kind === "ball" && a.vy > 420) { a.vy = -a.vy * 0.38; a.y = (s ? s.top : vh) - t.r; }
            else if (t.kind === "item") { t.gone = t.gone || now + 900; if (a.y > vh + 30) t.gone = Math.min(t.gone, now); }
            else {
              t.on = s ? { el: s.el, rel: a.x - s.left } : { el: null, rel: a.x };
              t.vx = t.kind === "ball" ? a.vx * 0.7 : 0;
              t.air = null;
            }
          }
        }
        if (a.y > vh + 60) t.gone = Math.min(t.gone || now, now);
      } else if (t.on) {
        if (t.on.el && !live(t.on.el)) { const p = this.thingPos(t); t.air = { x: p.x, y: p.y, vx: t.vx, vy: 0 }; t.on = null; continue; }
        if (Math.abs(t.vx) > 1) {
          t.on.rel += t.vx * dt;
          t.rot += (t.vx * dt) / t.r;
          t.vx *= Math.exp(-(t.kind === "ball" ? 1.1 : t.kind === "coin" ? 2.5 : 6) * dt);
          const w = t.on.el && live(t.on.el) ? rectOf(t.on.el).width : vw;
          if (t.on.rel < 0 || t.on.rel > w) {
            const p = this.thingPos(t);
            t.air = { x: p.x, y: p.y, vx: t.vx, vy: -30 };
            t.on = null;
          }
        } else t.vx = 0;
      }
      const life = t.kind === "ball" ? 100000 : t.kind === "treat" ? 150000 : t.kind === "coin" ? 9000 : 4000;
      if (!t.gone && now - t.touched > life) t.gone = now + 600;
    }
    for (const t of this.things) {
      const p = this.thingPos(t);
      const fade = t.gone ? clamp((t.gone - now) / 600, 0, 1) : clamp((now - t.born) / 250, 0, 1);
      t.g.setAttribute("transform", `translate(${f1(p.x)} ${f1(p.y)}) rotate(${f1(t.kind === "treat" && !t.air ? 0 : t.rot * 57.3)}) scale(${f1(t.kind === "treat" ? 0.4 + 0.6 * fade : 1)})`);
      t.g.setAttribute("opacity", f1(fade));
    }
    const keep = this.things.filter((t) => !(t.gone && now >= t.gone));
    this.things.filter((t) => !keep.includes(t)).forEach((t) => t.g.remove());
    this.things = keep;
  }

  private visible(kind: Thing["kind"]): Thing | null {
    const vh = window.innerHeight;
    let best: Thing | null = null, bd = Infinity;
    for (const t of this.things) {
      if (t.kind !== kind || t.gone || t.air) continue;
      const p = this.thingPos(t);
      if (p.y < TOP_GAP + 20 || p.y > vh) continue;
      const d = Math.hypot(p.x - this.pos.x, p.y - this.pos.y);
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }

  // ------------------------------------------------------------ mind

  private interrupt(fn: (tok: number) => Promise<void>) {
    this.queued = fn;
    ++this.run;
    if (this.motion.k === "walk") this.motion = { k: "rest" };
  }

  private async wait(ms: number, tok: number) {
    const end = performance.now() + ms;
    while (performance.now() < end) {
      if (this.run !== tok || !this.alive) throw new Cancel();
      await sleep(Math.min(60, end - performance.now()));
    }
    if (this.run !== tok || !this.alive) throw new Cancel();
  }
  private async until(cond: () => boolean, tok: number, max = 15000) {
    const end = performance.now() + max;
    while (!cond() && performance.now() < end) await this.wait(40, tok);
  }

  private async life() {
    await sleep(300);
    const first = this.nearest(this.surfaces(true), { x: window.innerWidth - 150, y: window.innerHeight - 60 }, 1);
    if (first) this.anchor = { el: first.el, rel: clamp(window.innerWidth - 150 - first.left, 40, first.right - first.left - 40) };
    while (this.alive) {
      while (this.motion.k === "air" || this.motion.k === "fall") await sleep(40);
      const fn = this.queued ?? (this.paused ? null : this.choose());
      this.queued = null;
      const tok = ++this.run;
      if (fn) {
        try { await fn(tok); } catch (e) { if (!(e instanceof Cancel)) console.error(e); }
      } else await sleep(250);
      if (this.motion.k === "walk" && this.run !== tok) this.motion = { k: "rest" };
      this.lookAt = null;
      this.fx.kind = "";
      if (!this.queued) await sleep(rand(150, 500));
    }
  }

  private choose(): (tok: number) => Promise<void> {
    if (!this.anchor.el && this.surfaces().length && chance(0.85)) return (tok) => this.explore(tok);
    if (Date.now() - this.lastInput > 75000 && Date.now() - this.lastNap > 60000) return (tok) => this.doNap(tok, rand(20000, 40000));
    const treat = this.visible("treat");
    if (treat && chance(0.85)) return (tok) => this.seekTreat(tok);
    const ball = this.visible("ball");
    if (ball && performance.now() - this.lastPlay > 12000 && chance(0.65)) return (tok) => this.playYarn(tok);
    const options: [number, (tok: number) => Promise<void>][] = [
      [16, (tok) => this.sitAround(tok)],
      [11, (tok) => this.stroll(tok)],
      [15, (tok) => this.explore(tok)],
      [14, (tok) => this.batWord(tok)],
      [8, (tok) => this.groom(tok)],
      [8, (tok) => this.flopAbout(tok)],
      [6, (tok) => this.dangleEdge(tok)],
      [6, (tok) => this.zoomies(tok)],
      [4, (tok) => this.crabHop(tok)],
      [4, (tok) => this.scratchEar(tok)],
      [5, (tok) => this.doStretch(tok)],
      [4, (tok) => this.sharpenClaws(tok)],
      [3, (tok) => this.yawnNow(tok)],
      [4, (tok) => this.loafAbout(tok)],
    ];
    let r = Math.random() * options.reduce((s, o) => s + o[0], 0);
    for (const [w, f] of options) { if ((r -= w) <= 0) return f; }
    return options[0][1];
  }

  // ------------------------------------------------------------ movement building blocks

  private faceDir(dir: number) { if (dir) this.faceTo = dir > 0 ? 1 : -1; }
  private async turnTo(dir: number, tok: number) {
    const want = dir > 0 ? 1 : -1;
    if (this.faceTo === want && Math.abs(this.face - want) < 0.05) return;
    this.faceTo = want;
    await this.wait(280, tok);
  }

  private async walkTo(rel: number, tok: number, gaitName: "walk" | "trot" | "stalk" | "zoom" = "walk") {
    const a = this.anchor;
    const to = this.clampRel(a, rel);
    if (Math.abs(to - a.rel) < 4) return;
    await this.turnTo(to - a.rel, tok);
    this.setPose(gaitName);
    const speed = (gaitName === "trot" ? 115 : gaitName === "zoom" ? 290 : gaitName === "stalk" ? 22 : 44) * this.sc;
    this.motion = { k: "walk", to, speed, v: 0 };
    await this.until(() => this.motion.k !== "walk", tok, 30000);
    this.setPose("stand");
  }

  private async fly(from: V, to: Anchor, T: number, h: number, tok: number) {
    this.motion = { k: "air", from, to, t0: performance.now(), T: T * 1000, h };
    while (this.motion.k === "air") { await sleep(30); if (!this.alive) throw new Cancel(); }
    if (this.run !== tok) throw new Cancel();
  }

  private async landing(tok: number) {
    this.setPose("land");
    await this.wait(260, tok);
    this.setPose("stand");
    await this.wait(200, tok);
  }

  /** A landing (or a drop) at the given downward speed: the body sinks into its legs and rebounds. */
  private impact(vy: number) {
    const s = clamp(Math.max(0, vy) / 900, 0.25, 1.6);
    this.sqV += 9 + s * 15;
    this.tailV += s * 5;
  }

  /** Walk to the edge nearest the target, crouch with a wiggle, leap, land. */
  private async jumpTo(to: Anchor, tok: number, crouch = true) {
    const end0 = this.screenOf(to);
    if (to.el !== this.anchor.el) {
      const dx = end0.x - this.pos.x;
      if (Math.abs(dx) > 170 * this.sc) await this.walkTo(this.anchor.rel + dx - Math.sign(dx) * 150 * this.sc, tok);
    }
    const end = this.screenOf(to);
    await this.turnTo(end.x - this.pos.x || this.faceTo, tok);
    if (crouch && !this.reduce) {
      const hold = rand(650, 1150);
      this.setPose("crouch", hold / 1000);
      this.lookAt = { x: end.x, y: end.y - 20 };
      await this.wait(hold, tok);
    }
    const from = { ...this.pos };
    const rise = from.y - end.y;
    const dist = Math.hypot(end.x - from.x, end.y - from.y);
    const h = arcFor(from.y, end.y, Math.min(from.y, end.y) - (rise > 0 ? 30 : 18));
    const T = clamp(0.32 + dist / 1100 + Math.max(0, rise) / 900, 0.36, 0.85);
    this.lookAt = null;
    this.setPose("spring");
    this.sqV -= 7; // the body extends as the hind legs drive
    await this.fly(from, to, T, h, tok);
    await this.landing(tok);
  }

  private async hopInPlace(tok: number, h: number) {
    const from = { ...this.pos };
    this.setPose("spring");
    this.sqV -= 5;
    await this.fly(from, { ...this.anchor }, 0.36, h, tok);
    await this.landing(tok);
  }

  /** Go to a spot on any box: walk if it's the same box, jump if it's another. */
  private async goTo(to: Anchor, tok: number, gaitName: "walk" | "trot" | "stalk" | "zoom" = "walk") {
    if (to.el === this.anchor.el) { await this.walkTo(to.rel, tok, gaitName); return; }
    await this.jumpTo(to, tok);
    await this.walkTo(to.rel, tok, gaitName);
  }

  private nearest(list: Surf[], p: V, spread = 3): Surf | null {
    if (!list.length) return null;
    const vh = window.innerHeight;
    const score = (s: Surf) => {
      const x = clamp(p.x, s.left, s.right);
      return Math.abs(x - p.x) + Math.abs(s.top - p.y) * 2 + (s.top < vh * 0.3 || s.top > vh * 0.95 ? 300 : 0);
    };
    const sorted = [...list].sort((a, b) => score(a) - score(b));
    return sorted[Math.floor(Math.random() * Math.min(spread, sorted.length))];
  }

  private async sitDown(tok: number) {
    if (this.pose === "sit" || this.pose === "look" || this.pose === "think" || this.pose === "purr" || this.pose === "sad") return;
    if (this.motion.k === "walk") this.motion = { k: "rest" };
    this.setPose("sit");
    await this.wait(450, tok);
  }

  // ------------------------------------------------------------ behaviours

  private async sitAround(tok: number) {
    await this.sitDown(tok);
    const end = performance.now() + rand(3500, 9000);
    while (performance.now() < end) {
      this.setPose(chance(0.3) ? "look" : "sit");
      if (chance(0.5)) this.lookAt = { x: this.pos.x + rand(-300, 300), y: this.pos.y + rand(-200, 60) };
      else this.lookAt = null;
      if (chance(0.15)) this.blinkSlow();
      await this.wait(rand(1200, 2600), tok);
    }
  }

  private blinkSlow() { this.blink(0.75); }

  private async stroll(tok: number, carrying = false) {
    const a = this.anchor;
    const w = live(a.el) ? rectOf(a.el).width : window.innerWidth;
    let to = a.rel + (chance(0.5) ? -1 : 1) * rand(60, Math.max(70, w * 0.6));
    if (to < 30 || to > w - 30) to = a.rel - (to - a.rel);
    await this.walkTo(to, tok);
    if (!carrying && chance(0.5)) { await this.sitDown(tok); await this.wait(rand(800, 2000), tok); }
  }

  private async explore(tok: number) {
    const list = this.surfaces(true).filter((s) => s.el !== this.anchor.el);
    const s = this.nearest(list, this.pos, 4);
    if (!s) { await this.stroll(tok); return; }
    const w = s.right - s.left;
    const rel = clamp(this.pos.x - s.left + rand(-60, 60), 40, w - 40);
    this.lookAt = { x: s.left + rel, y: s.top };
    this.setPose("stand");
    await this.wait(rand(300, 700), tok);
    await this.jumpTo({ el: s.el, rel }, tok);
    if (chance(0.5)) await this.stroll(tok);
  }

  private async groom(tok: number, rounds = 2) {
    await this.sitDown(tok);
    for (let i = 0; i < rounds; i++) {
      this.setPose("lick"); await this.wait(rand(1800, 2800), tok);
      this.setPose("wash"); await this.wait(rand(1400, 2200), tok);
    }
    this.setPose("lick"); await this.wait(900, tok);
    this.setPose("sit"); await this.wait(600, tok);
  }

  private async scratchEar(tok: number) {
    await this.sitDown(tok);
    this.setPose("scratch"); await this.wait(rand(1300, 2000), tok);
    this.setPose("sit"); await this.wait(250, tok);
    this.earTw = 0.25; await this.wait(700, tok);
  }

  private async doStretch(tok: number) {
    this.setPose("stand"); await this.wait(300, tok);
    this.setPose("stretchF"); await this.wait(rand(1700, 2300), tok);
    this.setPose("stretchB"); await this.wait(rand(1200, 1600), tok);
    this.setPose("stand"); await this.wait(500, tok);
  }

  private async sharpenClaws(tok: number) {
    this.setPose("stand"); await this.wait(300, tok);
    this.setPose("sharpen"); await this.wait(rand(2000, 3200), tok);
    this.setPose("stand"); await this.wait(400, tok);
  }

  private async yawnNow(tok: number) {
    await this.sitDown(tok);
    this.setPose("yawn"); await this.wait(1500, tok);
    this.setPose("sit"); await this.wait(800, tok);
  }

  private async loafAbout(tok: number) {
    this.setPose("loaf");
    await this.wait(rand(6000, 12000), tok);
    if (chance(0.4)) { this.blinkSlow(); await this.wait(1500, tok); }
  }

  private async doNap(tok: number, ms: number) {
    this.lastNap = Date.now();
    await this.sitDown(tok);
    this.setPose("yawn"); await this.wait(1300, tok);
    this.setPose("loaf"); await this.wait(1500, tok);
    this.setPose("sleep");
    const end = performance.now() + ms;
    while (performance.now() < end && Date.now() - this.lastInput > 1500) await this.wait(300, tok);
    this.setPose("loaf"); await this.wait(900, tok);
    await this.doStretch(tok);
  }

  private async purr(tok: number, ms: number) {
    await this.sitDown(tok);
    this.setPose("purr");
    this.fx = { kind: "hearts", t0: this.t };
    await this.wait(ms, tok);
    this.fx.kind = "";
  }

  private async seekTreat(tok: number) {
    await this.until(() => !!this.visible("treat"), tok, 2500);
    const t = this.visible("treat");
    if (!t || !t.on) return;
    const p = this.thingPos(t);
    this.lookAt = p;
    this.setPose(this.pose === "sleep" || this.pose === "loaf" ? "sit" : "stand");
    this.earTw = 0.2;
    await this.wait(rand(500, 1100), tok);
    this.lookAt = null;
    const side = p.x > this.pos.x ? -1 : 1;
    const standRel = t.on.rel + side * 40 * this.sc;
    const far = Math.abs(p.x - this.pos.x) > 260;
    await this.goTo({ el: t.on.el, rel: standRel }, tok, far ? "trot" : "walk");
    await this.turnTo(this.thingPos(t).x - this.pos.x, tok);
    this.setPose("sniff"); await this.wait(800, tok);
    this.setPose("eat");
    await this.wait(700, tok);
    t.gone = performance.now() + 900;
    await this.wait(1300, tok);
    this.setPose("sit");
    await this.wait(300, tok);
    this.setPose("lick"); await this.wait(1200, tok);
    this.setPose("trill"); await this.wait(800, tok);
  }

  private async playYarn(tok: number) {
    this.lastPlay = performance.now();
    for (let round = 0; round < rand(3, 6); round++) {
      await this.until(() => { const b = this.visible("ball"); return !!b && Math.abs(b.vx) < 30; }, tok, 4000);
      const b = this.visible("ball");
      if (!b || !b.on) return;
      const p = this.thingPos(b);
      this.lookAt = p;
      const side = p.x > this.pos.x ? -1 : 1;
      const dist = Math.abs(p.x - this.pos.x);
      if (b.on.el !== this.anchor.el) {
        await this.goTo({ el: b.on.el, rel: b.on.rel + side * 60 * this.sc }, tok, "trot");
      } else if (dist > 90 * this.sc) {
        await this.walkTo(b.on.rel + side * 70 * this.sc, tok, round === 0 ? "stalk" : "trot");
      }
      const p2 = this.thingPos(b);
      this.lookAt = p2;
      await this.turnTo(p2.x - this.pos.x, tok);
      this.setPose("crouch");
      await this.wait(rand(400, 900), tok);
      // pounce close, then bat
      if (b.on && b.on.el === this.anchor.el) {
        const near = b.on.rel - Math.sign(p2.x - this.pos.x) * 36 * this.sc;
        if (Math.abs(near - this.anchor.rel) > 8) {
          this.setPose("leap");
          await this.fly({ ...this.pos }, { el: this.anchor.el, rel: near }, 0.3, 16, tok);
          this.setPose("land"); await this.wait(120, tok);
        }
      }
      this.setPose("bat", 0.35);
      await this.wait(150, tok);
      if (b.on) { b.vx = Math.sign(this.thingPos(b).x - this.pos.x || this.faceTo) * rand(220, 400); b.touched = performance.now(); }
      await this.wait(250, tok);
      this.setPose("stand");
      this.lookAt = this.thingPos(b);
      await this.wait(rand(300, 600), tok);
    }
    this.lookAt = null;
    await this.sitDown(tok);
    await this.groom(tok, 1);
  }

  private async knockOff(tok: number) {
    const a = this.anchor;
    const w = live(a.el) ? rectOf(a.el).width : window.innerWidth;
    const toLeft = a.rel < w / 2;
    const reach = 44 * this.sc;
    const catRel = toLeft ? 8 + reach : w - 8 - reach;
    await this.walkTo(catRel, tok);
    await this.turnTo(toLeft ? -1 : 1, tok);
    const item = this.spawn("item", { x: 0, y: 0 }, 0, { el: a.el, rel: toLeft ? 8 : w - 8 });
    item.r = 10;
    this.setPose("stand");
    this.lookAt = { x: this.pos.x, y: this.pos.y + 200 }; // looks at you
    await this.wait(900, tok);
    this.lookAt = this.thingPos(item);
    for (let i = 0; i < 3; i++) {
      this.setPose("push", 0.5);
      await this.wait(300, tok);
      if (item.on) item.on.rel += (toLeft ? -1 : 1) * (i < 2 ? 3 : 0);
      if (i === 2 && item.on) item.vx = (toLeft ? -1 : 1) * 140;
      await this.wait(250, tok);
      this.setPose("stand");
      await this.wait(i < 2 ? 700 : 300, tok);
    }
    this.lookAt = { x: this.pos.x + (toLeft ? -80 : 80), y: window.innerHeight };
    await this.wait(1100, tok);
    await this.sitDown(tok);
    this.setPose("trill"); await this.wait(900, tok);
  }

  private async coinDrop(tok: number) {
    await this.sitDown(tok);
    const x = this.pos.x + this.faceTo * 55 * this.sc;
    const c = this.spawn("coin", { x, y: -20 }, 0);
    this.lookAt = { x, y: 0 };
    await this.until(() => !c.air, tok, 3000);
    this.lookAt = this.thingPos(c);
    this.setPose("trill"); await this.hopInPlace(tok, 16);
    this.setPose("bat", 0.35); await this.wait(150, tok);
    if (c.on) c.vx = this.faceTo * 180;
    await this.wait(600, tok);
    this.setPose("trill"); await this.wait(700, tok);
  }

  // ------------------------------------------------------------ kitten play

  /** A word or number on her box that she can reach over the edge to bat. */
  private findWord(): { el: HTMLElement; x: number; depth: number } | null {
    const box = this.anchor.el;
    if (!live(box)) return null;
    const br = rectOf(box);
    const reach = 30 * this.sc;
    const found: { el: HTMLElement; x: number; depth: number }[] = [];
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    let n = 0;
    while ((node = walker.nextNode()) && n < 400) {
      n++;
      if (!node.textContent || node.textContent.trim().length < 1) continue;
      const el = node.parentElement;
      if (!el || el.closest(".lupa-layer, input, textarea, select, button")) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (r.width < 8 || r.width > 320 || r.height > 60) continue;
      const depth = r.top - br.top + Math.min(8, r.height / 2);
      if (depth < 4 || depth > reach) continue;
      const x = r.left + Math.min(r.width / 2, 40);
      if (x < br.left + 14 || x > br.right - 14) continue;
      found.push({ el, x, depth });
    }
    return found.length ? found[Math.floor(Math.random() * found.length)] : null;
  }

  private nudge(el: HTMLElement, dir: number, hard: boolean) {
    const cs = getComputedStyle(el);
    const inline = cs.display === "inline";
    if (inline) el.style.display = "inline-block";
    const x = dir * (hard ? rand(10, 18) : rand(3, 6)), rot = dir * (hard ? rand(6, 12) : rand(2, 5));
    const anim = el.animate([
      { transform: "translate(0,0) rotate(0deg)" },
      { transform: `translate(${x}px, ${hard ? 3 : 1}px) rotate(${rot}deg)`, offset: 0.25 },
      { transform: `translate(${x * 0.6}px, 0) rotate(${-rot * 0.4}deg)`, offset: 0.55 },
      { transform: `translate(${x * 0.8}px, 0) rotate(${rot * 0.2}deg)`, offset: hard ? 0.9 : 0.8 },
      { transform: "translate(0,0) rotate(0deg)" },
    ], { duration: hard ? 2600 : 700, easing: "cubic-bezier(.25,1.4,.5,1)" });
    anim.onfinish = () => { if (inline) el.style.display = ""; };
  }

  private async batWord(tok: number) {
    let w = this.findWord();
    if (!w) { if (chance(0.5)) await this.explore(tok); else await this.sitAround(tok); w = this.findWord(); if (!w) return; }
    const box = this.anchor.el!;
    const br = rectOf(box);
    const dir = w.x >= this.pos.x ? 1 : -1;
    const pawOff = 30 * KX * this.sc;
    const spot = w.x - br.left - dir * pawOff;
    if (Math.abs(spot - this.anchor.rel) > 80 * this.sc) await this.walkTo(spot - dir * 60 * this.sc, tok, "walk");
    await this.walkTo(spot, tok, "stalk");
    await this.turnTo(dir, tok);
    this.lookAt = { x: w.x, y: br.top + w.depth };
    this.setPose("crouch"); await this.wait(rand(500, 900), tok);
    this.swatDepth = w.depth / (this.sc * KY) + 2;
    const hits = Math.floor(rand(2, 5));
    for (let i = 0; i < hits; i++) {
      this.setPose("swat", 0.42);
      this.poseT0 = this.t;
      await this.wait(190, tok);
      this.nudge(w.el, dir, i === hits - 1);
      await this.wait(230, tok);
      this.setPose("crouch");
      await this.wait(i === hits - 1 ? 300 : rand(250, 700), tok);
    }
    this.lookAt = { x: w.x + dir * 30, y: br.top + w.depth };
    this.setPose("sit"); await this.wait(900, tok);
    if (chance(0.4)) { this.setPose("trill"); await this.wait(800, tok); }
  }

  private async zoomies(tok: number) {
    const a = this.anchor;
    const w = live(a.el) ? rectOf(a.el).width : window.innerWidth;
    this.setPose("crouch"); await this.wait(350, tok);
    for (let i = 0; i < Math.floor(rand(3, 5)); i++) {
      if (chance(0.3)) { await this.explore(tok); continue; }
      const to = a.rel < w / 2 ? w - 30 : 30;
      await this.walkTo(to, tok, "zoom");
      if (chance(0.5)) await this.hopInPlace(tok, 18);
    }
    await this.sitDown(tok);
    await this.groom(tok, 1);
  }

  private async flopAbout(tok: number) {
    if (chance(0.5)) await this.stroll(tok, true);
    this.setPose("sit"); await this.wait(400, tok);
    this.setPose("loaf"); await this.wait(500, tok);
    this.setPose("flop");
    const end = performance.now() + rand(6000, 12000);
    while (performance.now() < end) { if (chance(0.25)) this.blinkSlow(); await this.wait(1200, tok); }
    this.setPose("loaf"); await this.wait(700, tok);
  }

  private async dangleEdge(tok: number) {
    const a = this.anchor;
    if (!live(a.el)) { await this.loafAbout(tok); return; }
    const w = rectOf(a.el).width;
    const toRight = a.rel > w / 2;
    await this.walkTo(toRight ? w - 20 * this.sc : 20 * this.sc, tok);
    await this.turnTo(toRight ? 1 : -1, tok);
    this.setPose("loaf"); await this.wait(600, tok);
    this.setPose("dangle");
    await this.wait(rand(5000, 9000), tok);
    this.setPose("loaf"); await this.wait(800, tok);
  }

  private async crabHop(tok: number) {
    for (let i = 0; i < 2; i++) {
      this.setPose("arch");
      const a = this.anchor;
      const from = { ...this.pos };
      await this.fly(from, { el: a.el, rel: a.rel + (i % 2 ? -1 : 1) * 26 * this.sc }, 0.32, 16, tok);
      this.setPose("arch"); await this.wait(250, tok);
    }
    this.setPose("stand"); await this.wait(300, tok);
    if (chance(0.5)) await this.zoomies(tok);
  }

  /** The cursor darted past: crouch, wiggle, pounce. */
  private async pounceCursor(tok: number, target: V) {
    const a = this.anchor;
    const dir = target.x >= this.pos.x ? 1 : -1;
    await this.turnTo(dir, tok);
    this.lookAt = target;
    this.setPose("crouch"); await this.wait(rand(500, 900), tok);
    this.lookAt = null;
    const br = live(a.el) ? rectOf(a.el) : null;
    const rel = br ? clamp(target.x - br.left, 0, br.width) : target.x;
    this.setPose("leap");
    await this.fly({ ...this.pos }, { el: a.el, rel }, 0.38, 30, tok);
    this.setPose("bat", 0.35); await this.wait(350, tok);
    this.setPose("sit"); await this.wait(600, tok);
  }

  // ------------------------------------------------------------ input

  private onMouse = (e: MouseEvent) => {
    const now = performance.now();
    const p = { x: e.clientX, y: e.clientY };
    if (this.lastCursor) {
      const v = Math.hypot(p.x - this.lastCursor.x, p.y - this.lastCursor.y) / Math.max(8, now - this.cursorAt) * 1000;
      this.cursorSpeed = this.cursorSpeed * 0.7 + v * 0.3;
    }
    this.lastCursor = p;
    this.cursor = p;
    this.cursorAt = now;
    this.lastInput = Date.now();
    const near = Math.abs(p.x - this.pos.x) < 230 * this.sc && p.y > this.pos.y - 160 * this.sc && p.y < this.pos.y + 40;
    if (!this.puppet && !this.reduce && !this.paused && !this.dragging && near && this.cursorSpeed > 900 && now - this.pounceAt > 25000
        && this.motion.k === "rest" && !["sleep", "flop", "dangle", "swat"].includes(this.pose) && chance(0.35)) {
      this.pounceAt = now;
      const target = { ...p };
      this.interrupt((tok) => this.pounceCursor(tok, target));
    }
  };
  private onKey = () => { this.lastInput = Date.now(); };
  private onResize = () => { this.sc = window.innerWidth < 768 ? 0.6 : 0.84; };

  private onDown = (e: PointerEvent) => {
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    this.dragging = { dx: e.clientX - this.pos.x, dy: e.clientY - this.pos.y, sx: e.clientX, sy: e.clientY, moved: false };
    window.clearTimeout(this.hoverTimer);
  };
  private onMove = (e: PointerEvent) => {
    const d = this.dragging;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6) {
      d.moved = true;
      // picked up by the scruff
      d.dx = 0; d.dy = -64 * this.sc;
      this.interrupt(async (tok) => {
        this.setPose("held");
        while (this.dragging) await this.wait(40, tok);
      });
      this.motion = { k: "free", p: { x: e.clientX, y: e.clientY + 64 * this.sc } };
      this.setPose("held");
    }
    if (d.moved) this.motion = { k: "free", p: { x: e.clientX - d.dx, y: e.clientY - d.dy } };
  };
  private onUp = () => {
    const d = this.dragging;
    this.dragging = null;
    if (!d) return;
    this.lastInput = Date.now();
    if (d.moved) {
      this.surfaces(true);
      this.motion = { k: "fall", x: this.pos.x, y: this.pos.y, vx: 0, vy: 0 };
      this.interrupt(async (tok) => {
        this.setPose("reach");
        await this.until(() => this.motion.k === "rest", tok, 5000);
        await this.landing(tok);
        this.earTw = 0.2;
        await this.groom(tok, 1);
      });
    } else {
      const now = performance.now();
      window.clearTimeout(this.clickTimer);
      if (now - this.lastClick < 330) { this.lastClick = 0; this.opts.onDouble?.(); }
      else {
        this.lastClick = now;
        this.clickTimer = window.setTimeout(() => this.react("pet"), 300);
      }
    }
  };
}
