"use client";

import { useEffect } from "react";

/**
 * Landing page motion, driven by data attributes:
 *   data-scene="night|indigo|tide|navy|plum"  the page's colours crossfade to this scene while it fills the middle of the screen
 *   data-kinetic                                its words fly from scattered positions into the sentence as it scrolls through
 *   data-reveal                                 rises into place once, when it scrolls into view (delay with style --d)
 *   .btn-fx                                     its hover flood starts where the pointer enters and drains where it leaves
 * Work happens only when the page scrolls or resizes, at most once per frame, so an idle page costs nothing.
 * People who ask for less motion (an accessibility setting, but also Android's "Remove animations" and
 * many battery savers) get a calm version: words travel a short way without spinning, reveals only fade.
 * Without JavaScript the page shows its settled state.
 */
export function MotionRoot() {
  useEffect(() => {
    const root = document.documentElement;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const q = (sel: string) => Array.from(document.querySelectorAll<HTMLElement>(sel));
    const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const ease = (t: number) => 1 - Math.pow(1 - t, 3);
    const scenes = q("[data-scene]");
    const kinetic = q("[data-kinetic]");
    if (reduced) root.classList.add("calm");

    const flood = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.(".btn-fx") as HTMLElement | null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--x", `${e.clientX - r.left}px`);
      el.style.setProperty("--y", `${e.clientY - r.top}px`);
    };

    // The light behind a heading follows the pointer while it is over the heading.
    const glow = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.(".glow-hover") as HTMLElement | null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--gx", `${e.clientX - r.left + 80}px`);
      el.style.setProperty("--gy", `${e.clientY - r.top + 80}px`);
    };

    let queued = false;
    const update = () => {
      queued = false;
      const h = window.innerHeight;
      const mid = h * 0.5;
      const current = scenes.find((s) => { const r = s.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; });
      if (current && root.dataset.scene !== current.dataset.scene) root.dataset.scene = current.dataset.scene;
      const max = document.documentElement.scrollHeight - h;
      root.style.setProperty("--progress", (max > 0 ? window.scrollY / max : 0).toFixed(4));
      for (const s of sentences) {
        const r = s.el.getBoundingClientRect();
        if (r.bottom < -h || r.top > h * 2) continue;
        // The section is taller than the screen and its sentence is sticky: progress runs while it is pinned.
        s.target = clamp(clamp(-r.top / Math.max(1, r.height - h)) / 0.92);
      }
      if (!running) { running = true; last = performance.now(); requestAnimationFrame(follow); }
    };

    // Scroll arrives in steps (a mouse wheel moves about 100px a notch, phones report in bursts), so the
    // words never jump to the scroll position: they follow it with a short, frame-rate-independent ease.
    // Each word has its own window, so they land one after another in roughly reading order.
    const sentences = kinetic.map((el) => ({ el, words: Array.from(el.querySelectorAll<HTMLElement>(".kw")), cur: 0, target: 0, drawn: -1 }));
    let running = false;
    let last = 0;
    const draw = (s: (typeof sentences)[number]) => {
      const n = s.words.length;
      s.words.forEach((w, i) => {
        const start = (i / Math.max(1, n - 1)) * 0.36 + ((i * 37) % 7) * 0.006;
        const local = clamp((s.cur - start) / 0.6);
        // Starts softly and settles softly: no word ever lurches at the beginning of its flight.
        w.style.setProperty("--k", (0.5 + 0.5 * Math.cos(Math.PI * local)).toFixed(4));
      });
      s.drawn = s.cur;
    };
    const follow = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      const a = 1 - Math.exp(-dt / 180);
      let moving = false;
      for (const s of sentences) {
        const gap = s.target - s.cur;
        s.cur = Math.abs(gap) < 0.0004 ? s.target : s.cur + gap * a;
        if (s.cur !== s.target) moving = true;
        if (s.cur !== s.drawn) draw(s);
      }
      if (moving) requestAnimationFrame(follow); else running = false;
    };
    const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
    update();
    // Start where the page already is (a reload halfway down), without gliding in from the top.
    for (const s of sentences) { s.cur = s.target; draw(s); }

    let io: IntersectionObserver | null = null;
    {
      const reveals = q("[data-reveal]");
      reveals.forEach((el) => { if (el.getBoundingClientRect().top < window.innerHeight * 0.9) el.dataset.in = ""; });
      root.classList.add("motion");
      io = new IntersectionObserver((entries) => {
        for (const e of entries) if (e.isIntersecting) { (e.target as HTMLElement).dataset.in = ""; io?.unobserve(e.target); }
      }, { rootMargin: "0px 0px -12% 0px", threshold: 0.1 });
      reveals.forEach((el) => { if (!("in" in el.dataset)) io?.observe(el); });
    }

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    document.addEventListener("pointerover", flood, { passive: true });
    document.addEventListener("pointerout", flood, { passive: true });
    document.addEventListener("pointermove", glow, { passive: true });
    return () => {
      document.removeEventListener("pointermove", glow);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      document.removeEventListener("pointerover", flood);
      document.removeEventListener("pointerout", flood);
      io?.disconnect();
      root.classList.remove("motion", "calm");
      delete root.dataset.scene;
      root.style.removeProperty("--progress");
    };
  }, []);

  return <div aria-hidden className="scroll-progress" />;
}
