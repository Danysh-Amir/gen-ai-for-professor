"use client";

import { useEffect, useRef, useState } from "react";

// A figure that counts up to its value the first time it scrolls into view. It takes the finished text
// ("$60,364.02", "Rs 412k", "12.8%", "2") and animates only the number inside it, keeping the prefix,
// suffix, separators and decimals. Screen readers and reduced-motion users get the final text at once.
export function CountUp({ value, className }: { value: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const m = /^(.*?)(-?[\d,]*\.?\d+)(.*)$/.exec(value);
  const [shown, setShown] = useState(value);

  useEffect(() => {
    const el = ref.current;
    if (!el || !m) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const [, pre, numText, post] = m;
    const target = Number(numText.replace(/,/g, ""));
    if (!Number.isFinite(target) || target === 0) return;
    const decimals = numText.includes(".") ? numText.split(".")[1].length : 0;
    const commas = numText.includes(",");
    const fmt = (n: number) => {
      const fixed = n.toFixed(decimals);
      if (!commas) return fixed;
      const [i, d] = fixed.split(".");
      return i.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (d ? "." + d : "");
    };
    let raf = 0;
    const run = () => {
      const t0 = performance.now();
      const dur = 1100;
      const step = (now: number) => {
        const k = Math.min(1, (now - t0) / dur);
        const e = 1 - Math.pow(1 - k, 4);
        setShown(pre + fmt(target * e) + post);
        if (k < 1) raf = requestAnimationFrame(step);
      };
      setShown(pre + fmt(0) + post);
      raf = requestAnimationFrame(step);
    };
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); run(); }
    }, { threshold: 0.4 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <span ref={ref} className={className}>
      <span aria-hidden>{shown}</span>
      <span className="sr-only">{value}</span>
    </span>
  );
}
