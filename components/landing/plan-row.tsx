"use client";

import { type CSSProperties, type PointerEvent, useEffect, useRef, useState } from "react";
import { useScrollSpy } from "@/components/landing/glide";

export type PlanCell = { id: string; name: string; price: string; monthly: boolean; line: string; custom: boolean; featured?: boolean };

type Box = { x: number; y: number; w: number; h: number; on: boolean; snap: boolean };

const vars = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [`--${k}`, v])) as CSSProperties;

/** Text split into characters that can rise in and roll over. Each word's letters stay together, so a
 *  narrow column can only wrap between words, never inside one. */
function Chars({ text, base, cls }: { text: string; base: number; cls: string }) {
  let n = 0;
  return (
    <span>
      <span className="sr-only">{text}</span>
      {text.split(" ").map((word, w) => (
        <span key={w} aria-hidden>
          {w > 0 && " "}
          <span className="inline-block whitespace-nowrap">
            {[...word].map((ch) => { const i = n++; return <span key={i} className={cls} data-c={ch} style={vars({ i, d: base + i })}><span>{ch}</span></span>; })}
          </span>
        </span>
      ))}
    </span>
  );
}

/** The landing plan row: one lit panel glides to whichever plan the pointer is on, with a light that follows the pointer. */
export function PlanRow({ plans }: { plans: PlanCell[] }) {
  const glider = useRef<HTMLSpanElement>(null);
  const [box, setBox] = useState<Box>({ x: 0, y: 0, w: 0, h: 0, on: false, snap: true });
  const [active, setActive] = useState<number | null>(null);
  const row = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  const [settled, setSettled] = useState(false);

  // The text rises in once, the first time the row comes into view.
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      setSeen(true);
      timer = setTimeout(() => setSettled(true), 1800);
      io.disconnect();
    }, { threshold: 0.35 });
    io.observe(el);
    return () => { io.disconnect(); if (timer) clearTimeout(timer); };
  }, []);

  const show = (el: HTMLElement, i: number) => {
    setActive(i);
    setBox((b) => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight, on: true, snap: !b.on }));
  };
  const hide = () => { setActive(null); setBox((b) => ({ ...b, on: false })); };
  // On touch screens the plan nearest the middle of the screen lights up as the page scrolls.
  useScrollSpy(row, ".plan-cell", (i) => {
    const cell = row.current?.querySelectorAll<HTMLElement>(".plan-cell")[i];
    if (!cell) return hide();
    show(cell, i);
    glider.current?.style.setProperty("--px", `${cell.offsetWidth * 0.3}px`);
    glider.current?.style.setProperty("--py", `${cell.offsetHeight * 0.3}px`);
  });
  const light = (e: PointerEvent) => {
    const g = glider.current;
    if (!g) return;
    const r = g.getBoundingClientRect();
    g.style.setProperty("--px", `${e.clientX - r.left}px`);
    g.style.setProperty("--py", `${e.clientY - r.top}px`);
  };

  return (
    <div ref={row} className={`plan-row scene-rule relative mt-14 grid border-t sm:grid-cols-2 lg:grid-cols-4 ${seen ? "in" : ""} ${settled ? "settled" : ""}`} onPointerLeave={(e) => { if (e.pointerType !== "touch") hide(); }} onPointerMove={light}>
      <span ref={glider} aria-hidden className={`plan-glider ${box.snap ? "snap" : ""} ${active != null && plans[active]?.featured ? "gold" : ""}`}
        style={{ transform: `translate(${box.x}px, ${box.y}px)`, width: box.w, height: box.h, opacity: box.on ? 1 : 0 }} />
      {plans.map((p, i) => (
        <div key={p.id} tabIndex={0} onPointerEnter={(e) => { if (e.pointerType !== "touch") show(e.currentTarget, i); }} onFocus={(e) => show(e.currentTarget, i)} onBlur={hide}
          className={`plan-cell scene-rule relative border-b py-8 outline-none lg:border-b-0 ${i > 0 ? "lg:border-l lg:pl-8" : ""} ${i % 2 ? "sm:border-l sm:pl-8 lg:pl-8" : ""} ${active === i ? "is-on" : ""} ${p.featured ? "is-featured" : ""}`}>
          <div className="flex items-center gap-2.5">
            <p className="plan-name text-sm font-medium"><Chars text={p.name} base={i * 4} cls="pn" /></p>
            {p.featured && <span className="plan-badge">All Star</span>}
          </div>
          <p className={`plan-price mt-3 font-display font-semibold tracking-[-0.03em] ${p.custom ? "" : "whitespace-nowrap"} ${p.custom ? "text-[clamp(1.6rem,2.3vw,1.875rem)] leading-[2.5rem]" : "text-4xl"}`}>
            <Chars text={p.price} base={i * 4 + 2} cls="pc" />{p.monthly && <span className="plan-unit scene-muted text-base font-normal tracking-normal"> / month</span>}
          </p>
          <p className="plan-line scene-muted mt-2 text-sm" style={vars({ d: i * 4 + 6 })}>{p.line}</p>
        </div>
      ))}
    </div>
  );
}
