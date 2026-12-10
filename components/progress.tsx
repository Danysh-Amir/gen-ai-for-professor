"use client";

import { useEffect, useState } from "react";

/**
 * Shows background AI work as named steps with elapsed time. The steps advance with the time a run
 * usually takes, the bar never claims to be finished, and the page refreshes itself when the work ends.
 */
export function Progress({ steps, startedAt, typicalSeconds }: { steps: string[]; startedAt: string; typicalSeconds: number }) {
  const started = new Date(startedAt).getTime();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const elapsed = Math.max(0, Math.round((now - started) / 1000));
  const share = Math.min(0.95, elapsed / typicalSeconds);
  const current = Math.min(steps.length - 1, Math.floor(share * steps.length));
  const over = elapsed > typicalSeconds * 1.5;
  return (
    <div className="rounded-xl border border-line bg-surface p-4" role="status" aria-live="polite">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">{steps[current]}…</span>
        <span className="tnum text-xs text-muted">{elapsed < 60 ? `${elapsed}s` : `${Math.floor(elapsed / 60)}m ${elapsed % 60}s`} · usually about {typicalSeconds < 90 ? `${typicalSeconds} seconds` : `${Math.round(typicalSeconds / 60)} minutes`}</span>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line-strong">
        <div className="h-full rounded-full bg-accent transition-[width] duration-1000 ease-linear" style={{ width: `${share * 100}%` }} />
      </div>
      <ol className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {steps.map((s, i) => (
          <li key={s} className={i < current ? "text-muted line-through decoration-line-strong" : i === current ? "font-medium text-ink" : "text-muted"}>{i + 1}. {s}</li>
        ))}
      </ol>
      <p className="mt-3 text-xs text-muted">
        This page updates on its own; you can leave and come back.
        {over && " It is taking longer than usual. If it does not finish, it will be marked as failed and you can try again."}
      </p>
    </div>
  );
}
