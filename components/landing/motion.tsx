"use client";

import { useEffect } from "react";

/**
 * One motion engine for the landing page, driven by data attributes in the markup:
 *   data-reveal="up|scale|left|blur"  enters when scrolled into view (delay with style --d)
 *   data-words                         its child spans light up word by word as it scrolls past
 *   data-parallax="0.3"                drifts and fades as the page scrolls
 *   data-progress                      gets --p from 0 to 1 as it scrolls through the viewport
 *   data-marquee="1|-1"                scrolls sideways, faster while the page is being scrolled
 *   data-tilt                          tilts toward the pointer
 *   data-magnetic                      is pulled toward a nearby pointer
 *   .spot                              gets --x and --y for a border glow under the pointer
 * Nothing runs for people who ask for reduced motion; without JavaScript everything is simply visible.
 */
export function MotionRoot() {
  useEffect(() => {
    const root = document.documentElement;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const finePointer = window.matchMedia("(pointer: fine)").matches;
    const q = <T extends Element = HTMLElement>(sel: string) => Array.from(document.querySelectorAll<HTMLElement>(sel)) as unknown as T[];
    const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const vh = () => window.innerHeight;

    // Reveals: whatever is already on screen stays visible, everything below waits for its turn.
    const reveals = q<HTMLElement>("[data-reveal]");
    reveals.forEach((el) => { if (el.getBoundingClientRect().top < vh() * 0.92) el.dataset.in = ""; });
    root.classList.add("motion");
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { (e.target as HTMLElement).dataset.in = ""; io.unobserve(e.target); }
    }, { rootMargin: "0px 0px -10% 0px", threshold: 0.12 });
    reveals.forEach((el) => { if (!("in" in el.dataset)) io.observe(el); });

    const words = q<HTMLElement>("[data-words]").map((el) => ({ el, spans: Array.from(el.querySelectorAll<HTMLElement>("span")) }));
    const parallax = q<HTMLElement>("[data-parallax]");
    const progress = q<HTMLElement>("[data-progress]");
    const marquees = q<HTMLElement>("[data-marquee]").map((el) => ({ el, dir: Number(el.dataset.marquee) || 1, x: 0 }));
    const tilts = q<HTMLElement>("[data-tilt]").map((el) => ({ el, rx: 0, ry: 0, tx: 0, ty: 0 }));
    const magnets = q<HTMLElement>("[data-magnetic]").map((el) => ({ el, x: 0, y: 0, tx: 0, ty: 0 }));
    const spots = q<HTMLElement>(".spot");

    let mx = -9999, my = -9999, gx = -9999, gy = -9999;
    let lastScroll = window.scrollY, velocity = 0, last = performance.now(), frame = 0;

    const onPointer = (e: PointerEvent) => {
      mx = e.clientX; my = e.clientY;
      for (const s of spots) {
        const r = s.getBoundingClientRect();
        if (mx > r.left - 40 && mx < r.right + 40 && my > r.top - 40 && my < r.bottom + 40) {
          s.style.setProperty("--x", `${mx - r.left}px`);
          s.style.setProperty("--y", `${my - r.top}px`);
        }
      }
      for (const t of tilts) {
        const r = t.el.getBoundingClientRect();
        const inside = mx > r.left && mx < r.right && my > r.top && my < r.bottom;
        t.tx = inside ? ((my - r.top) / r.height - 0.5) * -5 : 0;
        t.ty = inside ? ((mx - r.left) / r.width - 0.5) * 7 : 0;
      }
      for (const m of magnets) {
        const r = m.el.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const dx = mx - cx, dy = my - cy;
        const near = Math.hypot(dx, dy) < Math.max(r.width, r.height) * 0.9;
        m.tx = near ? dx * 0.28 : 0; m.ty = near ? dy * 0.38 : 0;
      }
    };
    if (finePointer) window.addEventListener("pointermove", onPointer, { passive: true });

    const tick = (now: number) => {
      const dt = Math.min(64, now - last) / 1000; last = now;
      const sy = window.scrollY;
      velocity = velocity * 0.9 + ((sy - lastScroll) / Math.max(dt, 0.001)) * 0.1;
      lastScroll = sy;
      const h = vh();

      if (finePointer) {
        gx += (mx - gx) * 0.12; gy += (my - gy) * 0.12;
        root.style.setProperty("--mx", `${gx}px`);
        root.style.setProperty("--my", `${gy}px`);
        for (const t of tilts) {
          t.rx += (t.tx - t.rx) * 0.1; t.ry += (t.ty - t.ry) * 0.1;
          t.el.style.transform = `perspective(1400px) rotateX(${t.rx.toFixed(2)}deg) rotateY(${t.ry.toFixed(2)}deg)`;
        }
        for (const m of magnets) {
          m.x += (m.tx - m.x) * 0.18; m.y += (m.ty - m.y) * 0.18;
          m.el.style.transform = `translate(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px)`;
        }
      }

      for (const { el, spans } of words) {
        const r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > h) continue;
        const p = clamp((h * 0.88 - r.top) / (r.height + h * 0.45));
        const lit = p * (spans.length + 4);
        spans.forEach((s, i) => { s.style.opacity = String(0.16 + 0.84 * clamp(lit - i)); });
      }
      for (const el of parallax) {
        const k = Number(el.dataset.parallax) || 0.3;
        const r = el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > h) continue;
        el.style.transform = `translate3d(0, ${(sy * k).toFixed(1)}px, 0)`;
        el.style.opacity = String(clamp(1 - sy / (h * 0.9), 0.15));
      }
      for (const el of progress) {
        const r = el.getBoundingClientRect();
        el.style.setProperty("--p", clamp((h * 0.85 - r.top) / (h * 0.6)).toFixed(3));
      }
      for (const m of marquees) {
        const r = m.el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > h) continue;
        const speed = 40 + Math.min(900, Math.abs(velocity)) * 0.6;
        const half = m.el.scrollWidth / 2;
        if (half <= 0) continue;
        m.x = (m.x + speed * dt) % half; // always 0..half; direction only changes which way it reads
        const x = m.dir > 0 ? m.x - half : -m.x;
        m.el.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
      window.removeEventListener("pointermove", onPointer);
      root.classList.remove("motion");
    };
  }, []);

  return <div aria-hidden className="cursor-glow" />;
}
