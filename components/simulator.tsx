"use client";

import { useMemo, useState } from "react";

// The profit simulator. All arithmetic runs here so every slider answers instantly.
// Each segment is one city x courier x vendor x payment method over the data window; figures are scaled to 30 days.

type Segment = {
  city: string; courier: string; vendor: string; pm: string; n: number; refused: number;
  revenue: number; cogs: number; shipping: number; packaging: number; fees: number; refused_cost: number | null;
};
export type SimData = {
  days: number; from: string; to: string; segments: Segment[];
  vendor_returns: Record<string, { refunds: number; cost: number }>; fixed_monthly: number;
};

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

export function Simulator({ data, currency }: { data: SimData; currency: string }) {
  const fmt = (v: number) => new Intl.NumberFormat(currency === "PKR" ? "en-PK" : "en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(v);
  const signed = (v: number) => `${v >= 0 ? "+" : "−"}${fmt(Math.abs(v))}`;
  const k = 30 / Math.max(1, data.days);
  const segs = data.segments.map((s) => ({ ...s, revenue: +s.revenue, cogs: +s.cogs, shipping: +s.shipping, packaging: +s.packaging, fees: +s.fees, refused_cost: +(s.refused_cost ?? 0) }));

  // Refusal rates by courier, in a city and overall, per payment method.
  const rate = useMemo(() => {
    const acc = new Map<string, { n: number; r: number }>();
    const add = (key: string, s: Segment) => { const a = acc.get(key) ?? { n: 0, r: 0 }; a.n += s.n; a.r += s.refused; acc.set(key, a); };
    for (const s of segs) { add(`${s.courier}|${s.city}|${s.pm}`, s); add(`${s.courier}|*|${s.pm}`, s); add(`*|*|${s.pm}`, s); add(`${s.courier}|${s.city}|*`, s); }
    return (courier: string, city: string, pm: string) => {
      for (const key of [`${courier}|${city}|${pm}`, `${courier}|*|${pm}`, `*|*|${pm}`]) { const a = acc.get(key); if (a && a.n >= 15) return a.r / a.n; }
      const a = acc.get(`*|*|${pm}`); return a && a.n ? a.r / a.n : 0;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);
  const cityCourier = useMemo(() => {
    const m = new Map<string, Map<string, { n: number; r: number }>>();
    for (const s of segs) {
      const c = m.get(s.city) ?? new Map(); const a = c.get(s.courier) ?? { n: 0, r: 0 }; a.n += s.n; a.r += s.refused; c.set(s.courier, a); m.set(s.city, c);
    }
    return [...m.entries()].map(([city, cs]) => ({ city, n: [...cs.values()].reduce((t, a) => t + a.n, 0), couriers: [...cs.entries()].map(([courier, a]) => ({ courier, n: a.n, rate: a.n ? a.r / a.n : 0 })).sort((a, b) => b.n - a.n) }))
      .filter((c) => c.city !== "Unknown" && c.n * k >= 1).sort((a, b) => b.n - a.n).slice(0, 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);
  const couriers = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of segs) m.set(s.courier, (m.get(s.courier) ?? 0) + s.n);
    return [...m.entries()].filter(([c, n]) => c !== "Unknown" && n >= 10).map(([c]) => c).sort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);
  const vendors = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of segs) m.set(s.vendor, (m.get(s.vendor) ?? 0) + s.revenue - s.cogs - s.shipping - s.packaging - s.fees);
    for (const [v, r] of Object.entries(data.vendor_returns)) m.set(v, (m.get(v) ?? 0) - r.refunds - r.cost);
    return [...m.entries()].filter(([v]) => v !== "Unknown").map(([vendor, profit]) => ({ vendor, profit: profit * k })).sort((a, b) => a.profit - b.profit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);
  const avgRefusedCost = useMemo(() => { const n = segs.reduce((t, s) => t + s.refused, 0); return n ? segs.reduce((t, s) => t + s.refused_cost, 0) / n : 0; }, [segs]);

  const [route, setRoute] = useState<Record<string, string>>({});
  const [prepaidShare, setPrepaidShare] = useState(0);
  const [prepaidDiscount, setPrepaidDiscount] = useState(5);
  const [price, setPrice] = useState(0);
  const [elasticity, setElasticity] = useState(1);
  const [dropped, setDropped] = useState<string[]>([]);

  const result = useMemo(() => {
    type L = { courier: boolean; cod: boolean; price: boolean; vendor: boolean };
    const run = (on: L) => {
      let total = 0;
      for (const s of segs) {
        if (on.vendor && dropped.includes(s.vendor)) continue;
        const kept = s.n - s.refused;
        const contribution = s.revenue - s.cogs - s.shipping - s.packaging - s.fees;
        const refusedCost = s.refused ? s.refused_cost / s.refused : avgRefusedCost;
        const perKept = kept > 0 ? (contribution + s.refused_cost) / kept : 0;
        const revPerKept = kept > 0 ? s.revenue / kept : 0;
        const feeRate = s.revenue > 0 ? s.fees / s.revenue : 0;
        let n = s.n;
        let refusal = s.n ? s.refused / s.n : 0;
        let unit = perKept;
        if (on.courier && route[s.city] && route[s.city] !== s.courier) refusal = rate(route[s.city], s.city, s.pm);
        if (on.price && price !== 0) { n = n * Math.max(0, 1 - (elasticity * price) / 100); unit = unit + revPerKept * (price / 100) * (1 - feeRate); }
        if (on.cod && s.pm === "cod" && prepaidShare > 0) {
          const moved = n * (prepaidShare / 100);
          const pre = rate(on.courier && route[s.city] ? route[s.city] : s.courier, s.city, "prepaid");
          const movedUnit = unit - revPerKept * (1 + (on.price ? price / 100 : 0)) * (prepaidDiscount / 100);
          total += (moved * (1 - pre)) * movedUnit - moved * pre * refusedCost;
          n -= moved;
        }
        total += n * (1 - refusal) * unit - n * refusal * refusedCost;
      }
      for (const [v, r] of Object.entries(data.vendor_returns)) {
        if (on.vendor && dropped.includes(v)) continue;
        total -= (+r.refunds + +r.cost) * (on.price && price ? Math.max(0, 1 - (elasticity * price) / 100) : 1);
      }
      return total * k - data.fixed_monthly;
    };
    const none = { courier: false, cod: false, price: false, vendor: false };
    const base = run(none);
    const a = run({ ...none, courier: true });
    const b = run({ ...none, courier: true, cod: true });
    const c = run({ ...none, courier: true, cod: true, price: true });
    const d = run({ courier: true, cod: true, price: true, vendor: true });
    return { base, after: d, steps: [
      { label: "Courier choices", delta: a - base },
      { label: "Prepaid push", delta: b - a },
      { label: "Price change", delta: c - b },
      { label: "Vendors dropped", delta: d - c },
    ] };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route, prepaidShare, prepaidDiscount, price, elasticity, dropped, data]);

  const delta = result.after - result.base;
  const maxStep = Math.max(1, ...result.steps.map((s) => Math.abs(s.delta)));
  const touched = Object.keys(route).length || prepaidShare || price || dropped.length;

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
      <div className="grid gap-5">
        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="text-sm font-semibold">Send each city with a different courier</h2>
          <p className="mt-1 text-xs text-muted">Refusal rates are what each courier actually achieved in that city in your data; where a courier has under 15 parcels there, its rate across all cities is used.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {cityCourier.map((c) => (
              <label key={c.city} className="grid gap-1 text-sm">
                <span className="flex justify-between"><span>{c.city}</span><span className="text-xs text-muted">{Math.round(c.n * k)} orders a month</span></span>
                <select className="field" value={route[c.city] ?? ""} onChange={(e) => setRoute((r) => { const n = { ...r }; if (e.target.value) n[c.city] = e.target.value; else delete n[c.city]; return n; })}>
                  <option value="">As now ({c.couriers.map((x) => `${x.courier} ${pct(x.rate)}`).join(", ")})</option>
                  {couriers.map((name) => {
                    const here = c.couriers.find((x) => x.courier === name);
                    return <option key={name} value={name}>All with {name}: {here && here.n >= 15 ? `${pct(here.rate)} refused here` : `${pct(rate(name, "*", "cod"))} refused elsewhere`}</option>;
                  })}
                </select>
              </label>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="text-sm font-semibold">Move cash-on-delivery buyers to prepaid</h2>
          <p className="mt-1 text-xs text-muted">Offer a discount for paying upfront. Prepaid parcels are refused far less often.</p>
          <Slider label="Share of COD buyers who switch" value={prepaidShare} set={setPrepaidShare} min={0} max={60} step={5} unit="%" />
          <Slider label="Discount you give them" value={prepaidDiscount} set={setPrepaidDiscount} min={0} max={15} step={1} unit="%" />
        </section>

        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="text-sm font-semibold">Change prices</h2>
          <p className="mt-1 text-xs text-muted">Demand sensitivity 1 means a 5% price rise loses 5% of orders; 0 means nobody notices.</p>
          <Slider label="Price change" value={price} set={setPrice} min={-20} max={20} step={1} unit="%" signedValue />
          <Slider label="Demand sensitivity" value={elasticity} set={setElasticity} min={0} max={3} step={0.1} unit="" />
        </section>

        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="text-sm font-semibold">Stop selling a vendor&apos;s products</h2>
          <p className="mt-1 text-xs text-muted">Profit a month from each vendor after delivery, fees, refused parcels and returns. Lowest first.</p>
          <div className="mt-3 grid gap-2">
            {vendors.map((v) => (
              <label key={v.vendor} className="flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-2"><input type="checkbox" checked={dropped.includes(v.vendor)} onChange={(e) => setDropped((d) => e.target.checked ? [...d, v.vendor] : d.filter((x) => x !== v.vendor))} />{v.vendor}</span>
                <span className={`tabular-nums ${v.profit < 0 ? "text-danger" : "text-muted"}`}>{fmt(v.profit)}</span>
              </label>
            ))}
          </div>
        </section>
      </div>

      <aside className="lg:sticky lg:top-6 h-fit rounded-xl border border-line bg-surface p-5" aria-live="polite">
        <p className="text-xs text-muted">Profit a month, after fixed costs</p>
        <p className="mt-1 text-3xl font-semibold tabular-nums">{fmt(result.after)}</p>
        <p className={`mt-1 text-sm tabular-nums ${delta > 0.5 ? "text-ok" : delta < -0.5 ? "text-danger" : "text-muted"}`}>
          {touched ? `${signed(delta)} a month against today (${fmt(result.base)})` : `Today, from your last ${data.days} days of orders. Move something to see the change.`}
        </p>
        <div className="mt-5 grid gap-3">
          {result.steps.map((s) => (
            <div key={s.label} className="grid gap-1">
              <div className="flex justify-between text-xs"><span>{s.label}</span><span className="tabular-nums">{Math.abs(s.delta) < 0.5 ? "–" : signed(s.delta)}</span></div>
              <div className="relative h-2 rounded-full bg-raised">
                <div className={`absolute top-0 h-2 rounded-full ${s.delta >= 0 ? "left-1/2 bg-ok" : "right-1/2 bg-danger"}`} style={{ width: `${(Math.abs(s.delta) / maxStep) * 50}%` }} />
              </div>
            </div>
          ))}
        </div>
        {touched ? (
          <button type="button" className="mt-5 text-xs text-muted underline" onClick={() => { setRoute({}); setPrepaidShare(0); setPrice(0); setDropped([]); }}>Reset</button>
        ) : null}
        <p className="mt-5 text-xs leading-relaxed text-muted">An estimate from your own orders between {data.from} and {data.to}. It assumes each courier keeps its current refusal rate and costs stay the same; real results will differ.</p>
      </aside>
    </div>
  );
}

function Slider({ label, value, set, min, max, step, unit, signedValue }: { label: string; value: number; set: (v: number) => void; min: number; max: number; step: number; unit: string; signedValue?: boolean }) {
  return (
    <label className="mt-4 grid gap-1 text-sm">
      <span className="flex justify-between"><span>{label}</span><span className="tabular-nums text-muted">{signedValue && value > 0 ? "+" : ""}{value}{unit}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(Number(e.target.value))} className="w-full accent-[var(--color-accent)]" />
    </label>
  );
}
