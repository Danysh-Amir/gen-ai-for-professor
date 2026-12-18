"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Point = { label: string; value: number; extra?: string };

/** A smooth area line that draws itself in; move across it to read each point. SVG only. */
export function Trend({ data, name, unit = "count", height = 200 }: {
  data: Point[]; name: string; unit?: "count" | "money"; height?: number;
}) {
  const format = (v: number) => (unit === "money" ? `$${v.toLocaleString("en-US", { maximumFractionDigits: 0 })}` : v.toLocaleString("en-US"));
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    const r = requestAnimationFrame(() => requestAnimationFrame(() => setDrawn(true)));
    return () => { ro.disconnect(); cancelAnimationFrame(r); };
  }, []);

  const pad = { l: 8, r: 8, t: 30, b: 26 };
  const H = height;
  const max = Math.max(1, ...data.map((d) => d.value));
  const peak = data.findIndex((d) => d.value === max);
  const pts = useMemo(() => {
    const iw = Math.max(1, w - pad.l - pad.r), ih = H - pad.t - pad.b;
    return data.map((d, i) => ({
      x: pad.l + (data.length === 1 ? iw / 2 : (i / (data.length - 1)) * iw),
      y: pad.t + ih - (d.value / max) * ih,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, data, max, H]);

  if (!data.length) return null;
  // Monotone cubic through the points so the line never overshoots.
  const path = pts.reduce((acc, p, i) => {
    if (i === 0) return `M${p.x},${p.y}`;
    const q = pts[i - 1];
    const cx = (q.x + p.x) / 2;
    return `${acc} C${cx},${q.y} ${cx},${p.y} ${p.x},${p.y}`;
  }, "");
  const base = H - pad.b;
  const area = `${path} L${pts[pts.length - 1].x},${base} L${pts[0].x},${base} Z`;
  const active = hover ?? peak;
  const ap = pts[active];
  const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const id = `tr-${name.replace(/\W/g, "")}`;

  const onMove = (e: React.PointerEvent) => {
    const r = wrap.current!.getBoundingClientRect();
    const x = e.clientX - r.left;
    let best = 0, bd = Infinity;
    pts.forEach((p, i) => { const d = Math.abs(p.x - x); if (d < bd) { bd = d; best = i; } });
    setHover(best);
  };

  return (
    <div ref={wrap} className="relative w-full select-none" style={{ height: H }} onPointerMove={onMove} onPointerLeave={() => setHover(null)}
      role="img" aria-label={`${name}: ${data.map((d) => `${d.label} ${format(d.value)}`).join(", ")}`}>
      {w > 0 && (
        <svg width={w} height={H} className="overflow-visible">
          <defs>
            <linearGradient id={`${id}-fill`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--color-accent)" stopOpacity=".38" />
              <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`${id}-line`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="#22d3ee" />
              <stop offset="100%" stopColor="var(--color-accent)" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75, 1].map((f) => (
            <line key={f} x1={pad.l} x2={w - pad.r} y1={pad.t + (H - pad.t - pad.b) * (1 - f)} y2={pad.t + (H - pad.t - pad.b) * (1 - f)} stroke="var(--color-line)" strokeDasharray="2 5" />
          ))}
          <path d={area} fill={`url(#${id}-fill)`} style={{ opacity: drawn || reduce ? 1 : 0, transition: reduce ? "none" : "opacity 1s ease .5s" }} />
          <path d={path} fill="none" stroke={`url(#${id}-line)`} strokeWidth={2.5} strokeLinecap="round" pathLength={1}
            style={{ strokeDasharray: 1, strokeDashoffset: drawn || reduce ? 0 : 1, transition: reduce ? "none" : "stroke-dashoffset 1.4s cubic-bezier(.3,.8,.2,1) .2s" }} />
          {ap && hover == null && <text x={ap.x} y={ap.y - 14} textAnchor="middle" fontSize={12} fontWeight={600} fill="var(--color-ink)">{format(data[active].value)}</text>}
          {ap && <line x1={ap.x} x2={ap.x} y1={pad.t - 6} y2={base} stroke="var(--color-line-strong)" />}
          {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={i === active ? 5 : 2.5} fill={i === active ? "var(--color-ink)" : "var(--color-accent)"} stroke={i === active ? "var(--color-accent)" : "none"} strokeWidth={3} style={{ transition: "r .2s" }} />)}
          {data.map((d, i) => (i === 0 || i === data.length - 1 || i === active) && (
            <text key={i} x={pts[i].x} y={H - 6} textAnchor={i === 0 ? "start" : i === data.length - 1 ? "end" : "middle"} fontSize={11} fill={i === active ? "var(--color-ink)" : "var(--color-muted)"}>{d.label}</text>
          ))}
        </svg>
      )}
      {ap && hover != null && (
        <div className="pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded-xl border border-line-strong bg-raised/95 px-2.5 py-1.5 text-xs shadow-xl backdrop-blur"
          style={{ left: Math.min(Math.max(ap.x, 60), w - 60), top: ap.y - 12 }}>
          <div className="text-muted">{data[active].label}</div>
          <div className="num text-sm font-medium text-ink">{format(data[active].value)} <span className="font-sans text-muted">{name.toLowerCase()}</span></div>
          {data[active].extra && <div className="text-muted">{data[active].extra}</div>}
        </div>
      )}
    </div>
  );
}
