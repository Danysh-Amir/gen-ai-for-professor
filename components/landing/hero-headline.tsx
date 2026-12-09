"use client";

import { useEffect, useRef, type CSSProperties } from "react";

/**
 * The hero headline. Each word rises out of a mask on load; afterwards a slow wave of weight ripples
 * through the letters, and on a mouse the letters near the pointer swell heavier as it moves across.
 * Bricolage Grotesque is a variable font, so weight changes are smooth rather than stepped.
 */
export function HeroHeadline({ text }: { text: string }) {
  const ref = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !window.matchMedia("(pointer: fine)").matches) return;
    const chars = Array.from(el.querySelectorAll<HTMLElement>(".hc"));
    const weights = chars.map(() => 600);
    let px = 0, py = 0, active = false, frame = 0, idle = 0;

    const step = () => {
      let moving = false;
      const radius = Math.max(140, el.clientWidth * 0.14);
      chars.forEach((c, i) => {
        let target = 600;
        if (active) {
          const r = c.getBoundingClientRect();
          const d = Math.hypot(px - (r.left + r.width / 2), py - (r.top + r.height / 2));
          target = 430 + 370 * Math.max(0, 1 - d / radius) ** 1.6;
        }
        const next = weights[i] + (target - weights[i]) * 0.16;
        if (Math.abs(next - weights[i]) > 0.5) moving = true;
        weights[i] = next;
        c.style.fontWeight = String(Math.round(next));
      });
      frame = moving || active ? requestAnimationFrame(step) : 0;
      if (!active && !moving) { el.classList.remove("pressing"); chars.forEach((c) => (c.style.fontWeight = "")); }
    };
    const start = () => { if (!frame) frame = requestAnimationFrame(step); };
    const onMove = (e: PointerEvent) => {
      px = e.clientX; py = e.clientY;
      if (!active) { active = true; el.classList.add("pressing"); }
      clearTimeout(idle);
      idle = window.setTimeout(() => { active = false; start(); }, 1600);
      start();
    };
    const onLeave = () => { active = false; start(); };
    const zone = el.parentElement ?? el;
    zone.addEventListener("pointermove", onMove, { passive: true });
    zone.addEventListener("pointerleave", onLeave);
    return () => { zone.removeEventListener("pointermove", onMove); zone.removeEventListener("pointerleave", onLeave); cancelAnimationFrame(frame); clearTimeout(idle); };
  }, []);

  let n = 0;
  return (
    <h1 ref={ref} aria-label={text} className="hero-type glow-hover max-w-5xl font-display text-[clamp(2.75rem,7.5vw,5.75rem)] leading-[0.98] font-semibold tracking-[-0.045em]">
      {text.split(" ").map((word, w) => (
        <span key={w} aria-hidden className="word mr-[0.24em] last:mr-0">
          <span style={{ ["--i" as string]: w } as CSSProperties}>
            {Array.from(word).map((ch, c) => (
              <span key={c} className="hc" style={{ ["--n" as string]: n++ } as CSSProperties}>{ch}</span>
            ))}
          </span>
        </span>
      ))}
    </h1>
  );
}
