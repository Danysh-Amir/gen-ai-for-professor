"use client";

import { type RefObject, useEffect, useRef } from "react";

/** True on phones and tablets, where nothing can hover. */
const touchOnly = () => typeof window !== "undefined" && window.matchMedia("(hover: none)").matches;

/** Position of a cell inside its group, ignoring hover lifts and reveal transforms. */
function offsetWithin(cell: HTMLElement, group: HTMLElement) {
  let x = 0, y = 0;
  let el: HTMLElement | null = cell;
  while (el && el !== group) {
    x += el.offsetLeft; y += el.offsetTop;
    const parent = el.offsetParent as HTMLElement | null;
    if (!parent || !group.contains(parent) && parent !== group) break;
    el = parent;
  }
  return { x, y, w: cell.offsetWidth, h: cell.offsetHeight };
}

/**
 * Without a mouse, the cell nearest the middle of the screen is the one that lights up, so the
 * glide plays as the page scrolls. Calls `pick(index)` with -1 when the group is out of view.
 */
export function useScrollSpy(group: RefObject<HTMLElement | null>, selector: string, pick: (index: number) => void) {
  const pickRef = useRef(pick);
  pickRef.current = pick;
  useEffect(() => {
    const el = group.current;
    if (!el || !touchOnly() || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let queued = false;
    let last = -2;
    const update = () => {
      queued = false;
      const h = window.innerHeight;
      const box = el.getBoundingClientRect();
      let best = -1;
      if (box.bottom > h * 0.15 && box.top < h * 0.85) {
        let gap = Infinity;
        el.querySelectorAll<HTMLElement>(selector).forEach((cell, i) => {
          const r = cell.getBoundingClientRect();
          const d = Math.abs((r.top + r.bottom) / 2 - h * 0.5);
          if (d < gap) { gap = d; best = i; }
        });
      }
      if (best !== last) { last = best; pickRef.current(best); }
    };
    const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => { window.removeEventListener("scroll", schedule); window.removeEventListener("resize", schedule); };
  }, [group, selector]);
}

/**
 * Side-by-side boxes with one lit panel that glides to whichever box the pointer (or keyboard focus)
 * is on, with a light that follows the pointer. On touch screens it follows the scroll instead.
 * Mark each box with data-glide. `over` lays the panel on top of solid boxes as a lit frame;
 * otherwise it sits behind see-through boxes, like the plan row.
 */
export function GlideGroup({ className = "", over = false, children }: { className?: string; over?: boolean; children: React.ReactNode }) {
  const group = useRef<HTMLDivElement | null>(null);
  const glider = useRef<HTMLSpanElement>(null);
  const on = useRef(false);

  const cells = () => Array.from(group.current?.querySelectorAll<HTMLElement>("[data-glide]") ?? []);
  const activate = (cell: HTMLElement | null) => {
    const g = glider.current, root = group.current;
    if (!g || !root) return;
    cells().forEach((c) => c.classList.toggle("is-on", c === cell));
    if (!cell) { g.style.opacity = "0"; on.current = false; return; }
    const b = offsetWithin(cell, root);
    // The first time it appears it jumps into place; after that it glides.
    g.classList.toggle("snap", !on.current);
    g.style.transform = `translate(${b.x}px, ${b.y}px)`;
    g.style.width = `${b.w}px`;
    g.style.height = `${b.h}px`;
    g.style.opacity = "1";
    if (touchOnly()) { g.style.setProperty("--px", `${b.w * 0.3}px`); g.style.setProperty("--py", `${b.h * 0.25}px`); }
    on.current = true;
  };

  useScrollSpy(group, "[data-glide]", (i) => activate(i >= 0 ? cells()[i] ?? null : null));

  useEffect(() => {
    const root = group.current;
    if (!root) return;
    const cellOf = (t: EventTarget | null) => (t as Element | null)?.closest?.("[data-glide]") as HTMLElement | null;
    const enter = (e: PointerEvent) => { if (e.pointerType === "mouse" || e.pointerType === "pen") { const c = cellOf(e.target); if (c && root.contains(c)) activate(c); } };
    const leave = (e: PointerEvent) => { if (e.pointerType === "mouse" || e.pointerType === "pen") activate(null); };
    const move = (e: PointerEvent) => {
      const g = glider.current;
      if (!g || e.pointerType === "touch") return;
      const r = g.getBoundingClientRect();
      g.style.setProperty("--px", `${e.clientX - r.left}px`);
      g.style.setProperty("--py", `${e.clientY - r.top}px`);
    };
    const focus = (e: FocusEvent) => activate(cellOf(e.target));
    const blur = (e: FocusEvent) => { if (!root.contains(e.relatedTarget as Node | null)) activate(null); };
    const resize = () => { const current = cells().find((c) => c.classList.contains("is-on")); if (current) activate(current); };
    root.addEventListener("pointerover", enter);
    root.addEventListener("pointerleave", leave);
    root.addEventListener("pointermove", move);
    root.addEventListener("focusin", focus);
    root.addEventListener("focusout", blur);
    window.addEventListener("resize", resize);
    return () => {
      root.removeEventListener("pointerover", enter);
      root.removeEventListener("pointerleave", leave);
      root.removeEventListener("pointermove", move);
      root.removeEventListener("focusin", focus);
      root.removeEventListener("focusout", blur);
      window.removeEventListener("resize", resize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={group} className={`glide-group relative ${className}`}>
      <span ref={glider} aria-hidden className={`plan-glider snap ${over ? "glide-over" : ""}`} style={{ opacity: 0 }} />
      {children}
    </div>
  );
}
