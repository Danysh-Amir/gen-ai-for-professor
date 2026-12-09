import Link from "next/link";
import type { CSSProperties } from "react";
import { Contact } from "@/components/landing/contact";
import { CountUp, GrowBar } from "@/components/landing/count-up";
import { MotionRoot } from "@/components/landing/motion";
import { OrderRail } from "@/components/landing/order-rail";
import { Sorter } from "@/components/landing/sorter";
import { PricingTable } from "@/components/pricing-table";
import { SiteFooter, SiteHeader } from "@/components/site";

// Figures in the morning brief come from the built-in demo store, and are labelled as such.
const MARGINS = [
  { name: "Vitamin C serum", margin: 57.8 },
  { name: "White sneaker", margin: 46.5 },
  { name: "Mug set", margin: 45.5 },
  { name: "Field jacket", margin: 44.9 },
  { name: "Black tee", margin: 40.2 },
  { name: "Desk lamp", margin: -2.4 },
];
const RISKY = [
  { order: "Field jacket to Multan", score: 63, why: "Customer refused 2 before" },
  { order: "Field jacket to Karachi", score: 62, why: "Customer refused 2 before" },
  { order: "Mug set to Peshawar", score: 48, why: "Peshawar refuses 26% of COD orders" },
];
const BEST = [
  { city: "Lahore", courier: "City Courier", pct: 96.0 },
  { city: "Islamabad", courier: "Rapid Riders", pct: 95.8 },
  { city: "Faisalabad", courier: "Rapid Riders", pct: 95.2 },
  { city: "Peshawar", courier: "City Courier", pct: 86.1 },
];
const STEPS = [
  ["Add your products", "Price, what each one costs you, and how long your vendor takes to deliver."],
  ["Bring in your orders", "Upload a CSV or Excel export, type in WhatsApp and Instagram orders, or have your store connected on Growth and Pro."],
  ["Upload your returns", "The AI matches your columns, sorts every return by cause, and sends the unclear ones to you."],
  ["Act on the list", "Restock before you run out, call the risky COD parcels, fix the product that loses money, and approve the drafted follow-ups."],
];
const TICKER_A = ["size bara hai fit nahi aa raha", "Arrived cracked", "Colour is nothing like the photo", "button pehle din toot gaya", "Rider never showed up", "I ordered the blue one and received red", "Stitching came apart after the first wash"];
const TICKER_B = ["ghalat item bheja hai", "Too small even though I ordered my usual size", "Parcel was soaked and torn open", "tasveer se bilkul alag cheez hai", "Found it cheaper at another shop", "Only one of the two earrings was in the box", "Stopped working after two days"];
const STATEMENT = "Your sales report counts every parcel that leaves. It does not count the ones refused at the door, sent back, or paid for weeks late.";
const HEADLINE = "Every order, followed all the way to the money.";

/** Delay for a staggered reveal. */
const d = (ms: number) => ({ ["--d" as string]: `${ms}ms` }) as CSSProperties;

function Ticker({ items, dir }: { items: string[]; dir: 1 | -1 }) {
  const row = [...items, ...items];
  return (
    <div className="overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)]">
      <div data-marquee={dir} className="flex w-max gap-3 py-1.5">
        {row.map((t, i) => (
          <span key={i} className="rounded-full border border-line-strong bg-surface px-4 py-2 text-sm whitespace-nowrap text-muted">{t}</span>
        ))}
      </div>
    </div>
  );
}

const LIMITS = [
  ["No blame from a reason", "A return reason is a report, not proof. It never decides who is at fault."],
  ["No scores on guesses", "Unverified complaints do not lower a score, and thin data is labelled as thin."],
  ["No refusals", "It never refuses a refund or flags a customer as a fraudster."],
  ["Nothing sent on its own", "Every follow-up is a draft that waits for you to approve, edit or reject."],
];

export default function Home() {
  return (
    <>
      <SiteHeader />
      <MotionRoot />
      <main className="grain overflow-x-clip">
        <section className="relative">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-40 mx-auto h-[620px] max-w-6xl">
            <div className="aurora aurora-a top-0 left-[10%] h-[420px] w-[520px] bg-brand/35" />
            <div className="aurora aurora-b top-24 right-[5%] h-[360px] w-[440px] bg-[#7c5cd6]/25" />
          </div>
          <div data-parallax="0.22" className="relative mx-auto max-w-6xl px-5 pt-14 pb-10 sm:pt-20">
            <p className="hero-rise inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface px-3 py-1 text-xs text-muted">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-ok" />For online shops in Pakistan that sell physical products
            </p>
            <h1 className="mt-7 max-w-5xl font-display text-[clamp(2.6rem,7vw,5.25rem)] leading-[0.98] font-semibold tracking-[-0.045em]" aria-label={HEADLINE}>
              {HEADLINE.split(" ").map((w, i) => (
                <span key={i} aria-hidden className="word mr-[0.24em] last:mr-0"><span style={{ ["--i" as string]: i } as CSSProperties}>{w}</span></span>
              ))}
            </h1>
            <p className="hero-rise mt-7 max-w-2xl text-lg leading-relaxed text-muted sm:text-xl" style={{ animationDelay: "200ms" }}>
              ReturnSignal tracks what you sell, what each order costs to deliver, and why parcels come back. Then it tells you what to fix first.
            </p>
            <div className="hero-rise mt-9 flex flex-wrap items-center gap-3" style={{ animationDelay: "300ms" }}>
              <Link href="/signup" data-magnetic className="btn rounded-full px-5 py-2.5">Create a free account</Link>
              <Link href="/pricing" data-magnetic className="btn-quiet rounded-full px-5 py-2.5">See plans</Link>
              <span className="text-sm text-muted">Free trial, no card needed</span>
            </div>
          </div>
          <div className="hero-rise relative mx-auto max-w-6xl px-5" style={{ animationDelay: "420ms" }}>
            <div data-tilt className="spot rounded-[28px]"><OrderRail /></div>
          </div>
        </section>

        <section aria-label="Real return reasons" className="mt-20 space-y-2">
          <Ticker items={TICKER_A} dir={-1} />
          <Ticker items={TICKER_B} dir={1} />
        </section>

        <section className="mx-auto max-w-6xl px-5 pt-28 pb-8">
          <p data-words className="max-w-4xl font-display text-[clamp(1.75rem,4vw,3rem)] leading-[1.08] font-semibold tracking-[-0.035em]">
            {STATEMENT.split(" ").map((w, i) => <span key={i}>{w} </span>)}
          </p>
        </section>

        <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div data-reveal="left">
            <h2 className="font-display text-3xl leading-tight font-semibold tracking-[-0.03em] sm:text-[2.6rem]">Customers write however they like. The AI sorts it out.</h2>
            <p className="mt-5 max-w-lg leading-relaxed text-muted">
              Return reasons arrive in English, Roman Urdu, or barely a word. Each one is sorted into a cause you can act on. Vague and contradictory ones go to a person instead of being guessed, and instructions hidden in the text are ignored and flagged.
            </p>
            <p className="mt-5 max-w-lg text-sm leading-relaxed text-muted">These are cases from the product&apos;s own test set, shown with the answer the product is tested against.</p>
          </div>
          <div data-reveal="scale" style={d(150)} className="spot rounded-[24px]"><Sorter /></div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 data-reveal="blur" className="max-w-2xl font-display text-3xl leading-tight font-semibold tracking-[-0.03em] sm:text-[2.6rem]">What you see each morning</h2>
            <span className="rounded-full border border-warn/30 bg-warn-soft px-2.5 py-0.5 text-xs font-medium text-warn">Figures from the built-in demo store</span>
          </div>

          <div className="mt-10 grid gap-4 lg:grid-cols-6">
            <article data-reveal="scale" className="spot panel p-6 lg:col-span-4">
              <h3 className="text-sm text-muted">Profit after delivery, fees and returns</h3>
              <p className="mt-2 font-display text-5xl font-semibold tracking-[-0.04em]"><CountUp to={60823} prefix="$" /></p>
              <p className="mt-1 text-sm text-muted">38.9% margin on $156,166 of sales</p>
              <ul className="mt-7 space-y-3">
                {MARGINS.map((m) => (
                  <li key={m.name} className="grid grid-cols-[8.5rem_1fr_3.5rem] items-center gap-3 text-sm">
                    <span className={m.margin < 0 ? "text-danger" : "text-muted"}>{m.name}</span>
                    <div className="h-2 rounded-full bg-line">{m.margin > 0 ? <GrowBar share={(m.margin / 60) * 100} color="var(--color-accent)" /> : <div className="h-full w-2 rounded-full bg-danger" />}</div>
                    <span className={`tnum text-right ${m.margin < 0 ? "font-semibold text-danger" : ""}`}>{m.margin}%</span>
                  </li>
                ))}
              </ul>
              <p className="mt-5 text-sm text-danger">The desk lamp loses money once delivery and returns are counted.</p>
            </article>

            <article data-reveal="scale" style={d(120)} className="spot panel flex flex-col p-6 lg:col-span-2">
              <h3 className="text-sm text-muted">Stock</h3>
              <p className="mt-3 font-display text-2xl leading-snug font-semibold tracking-[-0.02em]">Order 134 black tees today.</p>
              <p className="mt-2 text-sm text-muted">9 days of stock left, and the vendor takes 21 days.</p>
              <div className="mt-6 space-y-3 text-xs">
                <div>
                  <div className="mb-1.5 flex justify-between text-muted"><span>Stock lasts</span><span className="tnum text-danger">9 days</span></div>
                  <div className="h-2 rounded-full bg-line"><GrowBar share={30} color="var(--color-danger)" /></div>
                </div>
                <div>
                  <div className="mb-1.5 flex justify-between text-muted"><span>Vendor needs</span><span className="tnum">21 days</span></div>
                  <div className="h-2 rounded-full bg-line"><GrowBar share={70} color="var(--color-muted)" /></div>
                </div>
              </div>
              <div className="mt-auto border-t border-line pt-5">
                <p className="text-sm">Before Eid ul Fitr last year, black tees sold 2.2 times faster.</p>
                <p className="mt-1 text-sm text-muted">Order about 73 extra by 26 January.</p>
              </div>
            </article>

            <article data-reveal="scale" style={d(60)} className="spot panel p-6 lg:col-span-3">
              <h3 className="text-sm text-muted">Cash on delivery</h3>
              <p className="mt-3 font-display text-2xl leading-snug font-semibold tracking-[-0.02em]"><CountUp to={14} /> of 33 parcels on the way are likely to be refused.</p>
              <ul className="mt-5 space-y-3">
                {RISKY.map((r) => (
                  <li key={r.order} className="text-sm">
                    <div className="flex items-baseline justify-between gap-3"><span>{r.order}</span><span className={`tnum font-semibold ${r.score >= 50 ? "text-danger" : "text-warn"}`}>{r.score}</span></div>
                    <div className="mt-1.5 h-1 rounded-full bg-line"><GrowBar share={r.score} color={r.score >= 50 ? "var(--color-danger)" : "var(--color-warn)"} /></div>
                    <p className="mt-1 text-xs text-muted">{r.why}</p>
                  </li>
                ))}
              </ul>
              <p className="mt-5 border-t border-line pt-4 text-sm">Couriers still owe you <span className="font-semibold"><CountUp to={5872} prefix="$" /></span> for delivered parcels.</p>
            </article>

            <article data-reveal="scale" style={d(180)} className="spot panel p-6 lg:col-span-3">
              <h3 className="text-sm text-muted">Best courier in each city</h3>
              <ul className="mt-4 divide-y divide-line">
                {BEST.map((b) => (
                  <li key={b.city} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <span className="w-24 text-muted">{b.city}</span>
                    <span className="flex-1 font-medium">{b.courier}</span>
                    <span className="tnum"><CountUp to={b.pct} decimals={1} suffix="%" /> delivered</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs leading-relaxed text-muted">Ranked on delivered share, with damage and delay claims counted against them. A city needs at least 10 orders per courier to count.</p>
            </article>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20">
          <h2 data-reveal="blur" className="max-w-2xl font-display text-3xl leading-tight font-semibold tracking-[-0.03em] sm:text-[2.6rem]">From a spreadsheet to a to-do list</h2>
          <div data-progress className="mt-12 h-px bg-line"><div className="progress-line h-px bg-gradient-to-r from-accent to-accent-strong" /></div>
          <ol className="mt-6 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(([title, body], i) => (
              <li key={title} data-reveal="up" style={d(i * 110)} className="bg-surface p-6">
                <span className="grid h-8 w-8 place-items-center rounded-full border border-line-strong font-display text-sm font-semibold text-accent">{i + 1}</span>
                <h3 className="mt-5 text-base font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20">
          <h2 data-reveal="blur" className="max-w-2xl font-display text-3xl leading-tight font-semibold tracking-[-0.03em] sm:text-[2.6rem]">What it will not do</h2>
          <dl className="mt-10 grid gap-x-12 gap-y-8 sm:grid-cols-2">
            {LIMITS.map(([title, body], i) => (
              <div key={title} data-reveal="left" style={d(i * 90)} className="border-l-2 border-danger/50 pl-5">
                <dt className="text-base font-semibold">{title}</dt>
                <dd className="mt-1.5 text-sm leading-relaxed text-muted">{body}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20">
          <h2 data-reveal="blur" className="mb-12 font-display text-3xl leading-tight font-semibold tracking-[-0.03em] sm:text-[2.6rem]">Start free, upgrade when it pays for itself</h2>
          <div data-reveal="up"><PricingTable /></div>
        </section>

        <section className="mx-auto max-w-6xl px-5 pt-12">
          <div data-reveal="scale" className="spot relative overflow-hidden rounded-[28px] border border-line-strong bg-[radial-gradient(90%_140%_at_100%_0%,#1b1d3a_0%,#0b0c0f_60%)] px-6 py-14 sm:px-12">
            <h2 className="max-w-2xl font-display text-[clamp(2rem,5vw,3.5rem)] leading-[1.02] font-semibold tracking-[-0.04em]">See what your orders really earn.</h2>
            <p className="mt-4 max-w-lg text-muted">Sign up, load the demo store or your own files, and get your first list in a few minutes.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup" data-magnetic className="btn inline-flex rounded-full px-6 py-3">Create a free account</Link>
              <a href="#contact" data-magnetic className="btn-quiet inline-flex rounded-full px-6 py-3">Book a call</a>
            </div>
            <div aria-hidden className="pointer-events-none absolute -right-6 bottom-6 hidden gap-3 opacity-80 md:flex">
              {[0, 1, 2, 3].map((i) => <span key={i} className="h-14 w-16 rounded-lg bg-[linear-gradient(180deg,#d6b47e,var(--color-kraft))] shadow-[inset_0_-5px_0_var(--color-kraft-dark)]" style={{ transform: `rotate(${[-8, 4, -3, 7][i]}deg) translateY(${[6, -4, 2, -8][i]}px)` }} />)}
            </div>
          </div>
        </section>

        <Contact />
      </main>
      <SiteFooter />
    </>
  );
}
