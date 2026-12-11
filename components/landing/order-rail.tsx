"use client";

import { useEffect, useRef, useState } from "react";

// Sample orders flowing to their outcome. Prices and costs match the demo store; nothing here is a real shop.
const PRODUCTS = [
  { name: "Black tee", price: 19, cost: 7 },
  { name: "Field jacket", price: 75, cost: 32 },
  { name: "Desk lamp", price: 41, cost: 34 },
  { name: "Mug set", price: 28, cost: 9 },
  { name: "White sneaker", price: 63, cost: 26 },
  { name: "Vitamin C serum", price: 24, cost: 6 },
];
// The example follows the visitor's region, guessed from their time zone: UK, US or Pakistan.
const REGIONS = {
  UK: { cities: ["London", "Manchester", "Leeds", "Bristol", "Glasgow", "Birmingham"], symbol: "£", rate: 0.8, cod: 0, failed: 0.06, paid: "card", lostTitle: "Failed delivery", lostNote: "delivery paid both ways" },
  US: { cities: ["New York", "Austin", "Chicago", "Seattle", "Atlanta", "Denver"], symbol: "$", rate: 1, cod: 0, failed: 0.06, paid: "card", lostTitle: "Failed delivery", lostNote: "delivery paid both ways" },
  PK: { cities: ["Lahore", "Karachi", "Islamabad", "Faisalabad", "Multan", "Peshawar"], symbol: "Rs ", rate: 280, cod: 0.72, failed: 0.17, paid: "prepaid", lostTitle: "Refused at the door", lostNote: "delivery paid both ways" },
} as const;
type Region = keyof typeof REGIONS;
function guessRegion(): Region {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  if (zone === "Asia/Karachi") return "PK";
  if (zone === "Europe/London" || zone === "Europe/Belfast") return "UK";
  return "US";
}
const REASONS = ["Size or fit", "Damaged in delivery", "Not as described", "Defect or quality"];
const SHIP = 2.5;
const HANDLING = 1;
const DURATION = 3600;
const LANES = { delivered: "20%", refused: "50%", returned: "80%" } as const;
type Outcome = keyof typeof LANES;

type Parcel = { id: number; outcome: Outcome; value: number; reason?: string };
type Order = { id: number; product: string; city: string; cod: boolean; price: number };

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

export function OrderRail() {
  const [region, setRegion] = useState<Region>("US");
  const R = REGIONS[region];
  const usd = (n: number) => `${n < 0 ? "−" : ""}${R.symbol}${Math.abs(Math.round(n * R.rate)).toLocaleString("en-US")}`;
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [order, setOrder] = useState<Order | null>(null);
  const [totals, setTotals] = useState({ delivered: 0, refused: 0, returned: 0, kept: 0, lostRefused: 0, lostReturned: 0 });
  const [lastReason, setLastReason] = useState("Size or fit");
  const [bumped, setBumped] = useState<Outcome | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const seq = useRef(0);

  useEffect(() => {
    const here = guessRegion();
    setRegion(here);
    const cfg = REGIONS[here];
    // Cash on delivery only exists in the Pakistan example; elsewhere a share of parcels fail delivery.
    const lost = (cod: boolean, roll: number) => (cfg.cod > 0 ? cod && roll < cfg.failed : roll < cfg.failed);
    // Phones that ask for less motion (Android "Remove animations", many battery savers) still see the
    // parcels sorted, just at a calmer pace: the animation is the explanation, not decoration.
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Start from a short simulated history, made with the same rules as the live parcels.
    const seed = { delivered: 0, refused: 0, returned: 0, kept: 0, lostRefused: 0, lostReturned: 0 };
    for (let i = 0; i < 40; i++) {
      const p = pick(PRODUCTS);
      const cod = Math.random() < cfg.cod;
      const roll = Math.random();
      if (lost(cod, roll)) { seed.refused++; seed.lostRefused += SHIP * 2; }
      else if (roll > 0.84) { seed.returned++; seed.lostReturned += SHIP * 2 + HANDLING + (Math.random() < 0.5 ? p.cost : 0); }
      else { seed.delivered++; seed.kept += p.price - p.cost - SHIP; }
    }
    setTotals(seed);
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.1 });
    if (stage.current) io.observe(stage.current);
    const spawn = () => {
      if (!visible || document.hidden) return;
      const p = pick(PRODUCTS);
      const cod = Math.random() < cfg.cod;
      const roll = Math.random();
      const outcome: Outcome = lost(cod, roll) ? "refused" : roll > 0.84 ? "returned" : "delivered";
      const id = ++seq.current;
      const reason = outcome === "returned" ? pick(REASONS) : undefined;
      // A return earns nothing back and costs delivery both ways plus handling; damaged or faulty stock is written off too.
      const writeOff = reason === "Damaged in delivery" || reason === "Defect or quality" ? p.cost : 0;
      const value = outcome === "delivered" ? p.price - p.cost - SHIP : outcome === "refused" ? -SHIP * 2 : -(SHIP * 2 + HANDLING + writeOff);
      setOrder({ id, product: p.name, city: pick(cfg.cities), cod, price: p.price });
      setParcels((list) => [...list.slice(-14), { id, outcome, value, reason }]);
    };
    spawn();
    const timer = setInterval(spawn, calm ? 1800 : 1050);
    return () => { clearInterval(timer); io.disconnect(); };
  }, []);

  const land = (p: Parcel) => {
    setParcels((list) => list.filter((x) => x.id !== p.id));
    setTotals((t) => ({
      ...t,
      [p.outcome]: t[p.outcome] + 1,
      kept: t.kept + (p.outcome === "delivered" ? p.value : 0),
      lostRefused: t.lostRefused + (p.outcome === "refused" ? -p.value : 0),
      lostReturned: t.lostReturned + (p.outcome === "returned" ? -p.value : 0),
    }));
    if (p.reason) setLastReason(p.reason);
    setBumped(p.outcome);
  };

  const net = totals.kept - totals.lostRefused - totals.lostReturned;
  const bins: { key: Outcome; title: string; money: string; note: string; color: string }[] = [
    { key: "delivered", title: "Delivered", money: `+${usd(totals.kept)}`, note: "profit after product and delivery", color: "var(--color-ok)" },
    { key: "refused", title: R.lostTitle, money: usd(-totals.lostRefused), note: R.lostNote, color: "var(--color-danger)" },
    { key: "returned", title: "Returned", money: usd(-totals.lostReturned), note: `latest cause: ${lastReason}`, color: "var(--color-warn)" },
  ];

  return (
    <div ref={stage} className="relative overflow-hidden rounded-[28px] text-ink border border-line-strong bg-[radial-gradient(120%_90%_at_30%_0%,#14162a_0%,#0b0c0f_55%)] shadow-[0_50px_140px_-50px_rgba(94,106,210,0.55)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3 text-sm">
        <span className="font-medium">Every order, followed to the money</span>
        <span className="rounded-full border border-warn/30 bg-warn-soft px-2.5 py-0.5 text-xs font-medium text-warn">Live example</span>
      </div>

      {order && <p key={`m-${order.id}`} className="slide-in truncate border-b border-line px-5 py-2 text-xs text-muted sm:hidden">New order: <span className="text-ink">{order.product}</span>, {order.city}, {order.cod ? "cash on delivery" : R.paid}, {usd(order.price)}</p>}
      <div className="relative h-[300px] [--rail-start:4%] [--rail-fork:22%] [--rail-turn:36%] [--rail-end:50%] sm:h-[360px] sm:[--rail-start:27%] sm:[--rail-fork:52%] sm:[--rail-turn:64%] sm:[--rail-end:71%]" aria-hidden>
        <svg className="sm:hidden absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          <g fill="none">
            <path d="M4 50 H22" vectorEffect="non-scaling-stroke" strokeWidth="10" stroke="#16181d" />
            <path d="M22 50 C28 50 28 20 36 20 H52" vectorEffect="non-scaling-stroke" strokeWidth="10" stroke="#16181d" />
            <path d="M22 50 H52" vectorEffect="non-scaling-stroke" strokeWidth="10" stroke="#16181d" />
            <path d="M22 50 C28 50 28 80 36 80 H52" vectorEffect="non-scaling-stroke" strokeWidth="10" stroke="#16181d" />
          </g>
          <g fill="none" strokeWidth="1.2" className="flow-dash">
            <path d="M4 50 H22" stroke="var(--color-muted)" vectorEffect="non-scaling-stroke" opacity=".55" />
            <path d="M22 50 C28 50 28 20 36 20 H52" stroke="var(--color-ok)" vectorEffect="non-scaling-stroke" opacity=".55" />
            <path d="M22 50 H52" stroke="var(--color-danger)" vectorEffect="non-scaling-stroke" opacity=".55" />
            <path d="M22 50 C28 50 28 80 36 80 H52" stroke="var(--color-warn)" vectorEffect="non-scaling-stroke" opacity=".55" />
          </g>
        </svg>
        <svg className="hidden sm:block absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          <g fill="none">
            <path d="M4 50 H52" vectorEffect="non-scaling-stroke" strokeWidth="10" stroke="#16181d" />
            <path d="M52 50 C58 50 58 20 64 20 H73" vectorEffect="non-scaling-stroke" strokeWidth="10" stroke="#16181d" />
            <path d="M52 50 H73" vectorEffect="non-scaling-stroke" strokeWidth="10" stroke="#16181d" />
            <path d="M52 50 C58 50 58 80 64 80 H73" vectorEffect="non-scaling-stroke" strokeWidth="10" stroke="#16181d" />
          </g>
          <g fill="none" strokeWidth="1.2" className="flow-dash">
            <path d="M4 50 H52" stroke="var(--color-muted)" vectorEffect="non-scaling-stroke" opacity=".55" />
            <path d="M52 50 C58 50 58 20 64 20 H73" stroke="var(--color-ok)" vectorEffect="non-scaling-stroke" opacity=".55" />
            <path d="M52 50 H73" stroke="var(--color-danger)" vectorEffect="non-scaling-stroke" opacity=".55" />
            <path d="M52 50 C58 50 58 80 64 80 H73" stroke="var(--color-warn)" vectorEffect="non-scaling-stroke" opacity=".55" />
          </g>
        </svg>

        {parcels.map((p) => (
          <span key={p.id} className="parcel" style={{ ["--lane" as string]: LANES[p.outcome], ["--dur" as string]: `${DURATION}ms` }} onAnimationEnd={() => land(p)} />
        ))}

        <div className="absolute top-1/2 left-3 hidden w-[24%] -translate-y-1/2 sm:block">
          <p className="mb-2 text-xs text-muted">New order</p>
          {order ? (
            <div key={order.id} className="slide-in rounded-xl border border-line-strong bg-raised/90 p-3 text-sm shadow-lg">
              <p className="truncate font-medium">{order.product}</p>
              <p className="mt-0.5 truncate text-xs text-muted">{order.city}, {order.cod ? "cash on delivery" : R.paid}</p>
              <p className="tnum mt-2 text-base font-semibold">{usd(order.price)}</p>
            </div>
          ) : <div className="h-[86px] rounded-xl border border-line bg-raised/50" />}
        </div>

        {bins.map((b) => (
          <div key={b.key} className="absolute right-2 w-[44%] -translate-y-1/2 sm:right-3 sm:w-[25%]" style={{ top: LANES[b.key] }}>
            <div key={bumped === b.key ? `${b.key}-${totals[b.key]}` : b.key} className={`${bumped === b.key ? "bump" : ""} rounded-xl border bg-surface/90 px-3 py-2`} style={{ borderColor: `color-mix(in srgb, ${b.color} 35%, transparent)` }}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs leading-tight font-medium" style={{ color: b.color }}>{b.title}</span>
                <span className="tnum text-xs text-muted">{totals[b.key]}</span>
              </div>
              <p className="tnum mt-0.5 text-base leading-tight font-semibold sm:text-lg">{b.money}</p>
              <p className="hidden truncate text-[11px] text-muted sm:block">{b.note}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3 border-t border-line px-5 py-4">
        <div>
          <p className="text-xs text-muted">What these orders really made</p>
          <p className={`tnum font-display text-3xl font-semibold tracking-[-0.03em] sm:text-4xl ${net < 0 ? "text-danger" : ""}`}>{usd(net)}</p>
        </div>
        <p className="max-w-xs text-xs leading-relaxed text-muted">
          {totals.delivered + totals.refused + totals.returned} orders so far. Refusals and returns took back {usd(totals.lostRefused + totals.lostReturned)} of the {usd(totals.kept)} the delivered ones earned.
        </p>
      </div>
      <p className="sr-only">An animation of sample orders: most are delivered and add profit, some are refused at the door and cost delivery both ways, and some are returned with a cause. A running total shows what the orders really made.</p>
    </div>
  );
}
