"use client";

import { type PointerEvent, useRef, useState } from "react";

export type PlanCell = { id: string; name: string; price: string; monthly: boolean; line: string; custom: boolean };

type Box = { x: number; y: number; w: number; h: number; on: boolean; snap: boolean };

/** The landing plan row: one lit panel glides to whichever plan the pointer is on, with a light that follows the pointer. */
export function PlanRow({ plans }: { plans: PlanCell[] }) {
  const glider = useRef<HTMLSpanElement>(null);
  const [box, setBox] = useState<Box>({ x: 0, y: 0, w: 0, h: 0, on: false, snap: true });
  const [active, setActive] = useState<number | null>(null);

  const show = (el: HTMLElement, i: number) => {
    setActive(i);
    setBox((b) => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight, on: true, snap: !b.on }));
  };
  const hide = () => { setActive(null); setBox((b) => ({ ...b, on: false })); };
  const light = (e: PointerEvent) => {
    const g = glider.current;
    if (!g) return;
    const r = g.getBoundingClientRect();
    g.style.setProperty("--px", `${e.clientX - r.left}px`);
    g.style.setProperty("--py", `${e.clientY - r.top}px`);
  };

  return (
    <div className="plan-row scene-rule relative mt-14 grid border-t sm:grid-cols-2 lg:grid-cols-4" onPointerLeave={hide} onPointerMove={light}>
      <span ref={glider} aria-hidden className={`plan-glider ${box.snap ? "snap" : ""}`}
        style={{ transform: `translate(${box.x}px, ${box.y}px)`, width: box.w, height: box.h, opacity: box.on ? 1 : 0 }} />
      {plans.map((p, i) => (
        <div key={p.id} tabIndex={0} onPointerEnter={(e) => show(e.currentTarget, i)} onFocus={(e) => show(e.currentTarget, i)} onBlur={hide}
          className={`plan-cell scene-rule relative border-b py-8 outline-none lg:border-b-0 ${i > 0 ? "lg:border-l lg:pl-8" : ""} ${i % 2 ? "sm:border-l sm:pl-8 lg:pl-8" : ""} ${active === i ? "is-on" : ""}`}>
          <p className="plan-name text-sm font-medium">{p.name}</p>
          <p className={`plan-price mt-3 font-display font-semibold tracking-[-0.03em] whitespace-nowrap ${p.custom ? "text-[clamp(1.75rem,2.6vw,2.25rem)] leading-[2.5rem]" : "text-4xl"}`}>
            {p.price}{p.monthly && <span className="scene-muted text-base font-normal tracking-normal"> / month</span>}
          </p>
          <p className="scene-muted mt-2 text-sm">{p.line}</p>
        </div>
      ))}
    </div>
  );
}
