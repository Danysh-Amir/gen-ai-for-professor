"use client";

import { useEffect } from "react";

/**
 * Landing page motion, driven by data attributes:
 *   data-scene="night|indigo|steel|navy|plum"  the page's colours crossfade to this scene while it fills the middle of the screen
 *   data-kinetic                                its words fly from scattered positions into the sentence as it scrolls through
 *   data-reveal                                 rises into place once, when it scrolls into view (delay with style --d)
 * Nothing moves for people who ask for reduced motion; without JavaScript the page shows its settled state.
 */
export function MotionRoot() {
  useEffect(() => {
    const root = document.documentElement;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const q = (sel: string) => Array.from(document.querySelectorAll<HTMLElement>(sel));
    const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const ease = (t: number) => 1 - Math.pow(1 - t, 3);

    // Button floods start where the pointer enters and drain out where it leaves.
    const flood = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.(".btn-fx") as HTMLElement | null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--x", `${e.clientX - r.left}px`);
      el.style.setProperty("--y", `${e.clientY - r.top}px`);
    };
    document.addEventListener("pointerover", flood, { passive: true });
    document.addEventListener("pointerout", flood, { passive: true });

    const scenes = q("[data-scene]");
    const setScene = () => {
      const mid = window.innerHeight * 0.5;
      const current = scenes.find((s) => { const r = s.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; });
      if (current) root.dataset.scene = current.dataset.scene;
    };
    setScene();

    if (reduced) {
      window.addEventListener("scroll", setScene, { passive: true });
      return () => { window.removeEventListener("scroll", setScene); document.removeEventListener("pointerover", flood); document.removeEventListener("pointerout", flood); };
    }

    const reveals = q("[data-reveal]");
    reveals.forEach((el) => { if (el.getBoundingClientRect().top < window.innerHeight * 0.9) el.dataset.in = ""; });
    root.classList.add("motion");
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { (e.target as HTMLElement).dataset.in = ""; io.unobserve(e.target); }
    }, { rootMargin: "0px 0px -12% 0px", threshold: 0.1 });
    reveals.forEach((el) => { if (!("in" in el.dataset)) io.observe(el); });

    const kinetic = q("[data-kinetic]");
    let frame = 0;
    const tick = () => {
      setScene();
      const h = window.innerHeight;
      for (const el of kinetic) {
        const r = el.getBoundingClientRect();
        // The section is taller than the screen and its sentence is sticky: progress runs while it is pinned.
        const p = clamp(-r.top / Math.max(1, r.height - h));
        el.style.setProperty("--k", (1 - ease(clamp(p / 0.75))).toFixed(4));
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
      document.removeEventListener("pointerover", flood);
      document.removeEventListener("pointerout", flood);
      root.classList.remove("motion");
      delete root.dataset.scene;
    };
  }, []);

  return null;
}
