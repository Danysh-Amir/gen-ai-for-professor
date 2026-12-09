import type { CSSProperties } from "react";
import Link from "next/link";
import { Contact } from "@/components/landing/contact";
import { CountUp, GrowBar } from "@/components/landing/count-up";
import { FxLink } from "@/components/landing/fx";
import { MotionRoot } from "@/components/landing/motion";
import { OrderRail } from "@/components/landing/order-rail";
import { Sorter } from "@/components/landing/sorter";
import { SiteFooter, Wordmark } from "@/components/site";
import { PLANS } from "@/lib/plans";

const HEADLINE = "Every order, followed all the way to the money.";
// The kinetic sentence. Words marked with * are set heavy.
const SENTENCE = "Most online shops know what they *sell. Very few know what they *keep.";
const STEPS = [
  ["Add your products", "Price, what each one costs you, and how long your vendor takes."],
  ["Bring in your orders", "Upload a CSV or Excel export, or type in WhatsApp and Instagram orders."],
  ["Upload your returns", "The AI sorts each one by cause and sends the unclear ones to you."],
  ["Act on the list", "Restock in time, call risky COD parcels, fix what loses money."],
];
// Figures in the morning brief come from the built-in demo store, and are labelled as such.
const MARGINS = [
  { name: "Vitamin C serum", margin: 57.8 },
  { name: "White sneaker", margin: 46.5 },
  { name: "Field jacket", margin: 44.9 },
  { name: "Black tee", margin: 40.2 },
  { name: "Desk lamp", margin: -2.4 },
];

const d = (ms: number) => ({ ["--d" as string]: `${ms}ms` }) as CSSProperties;
/** Fixed scatter for each word of the kinetic sentence, so server and browser agree. */
const scatter = (i: number) => ({
  ["--dx" as string]: ((i * 137) % 640) - 320,
  ["--dy" as string]: ((i * 89) % 420) - 260,
  ["--r" as string]: ((i * 53) % 60) - 30,
}) as CSSProperties;

export default function Home() {
  return (
    <div className="scene-root min-h-screen">
      <MotionRoot />
      <header className="fixed inset-x-0 top-0 z-20 backdrop-blur-md" style={{ background: "color-mix(in srgb, var(--scene-bg) 70%, transparent)" }}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-4">
          <Wordmark />
          <nav className="flex items-center gap-1 text-sm whitespace-nowrap sm:gap-5">
            <Link href="/pricing" className="scene-muted px-1.5 py-1.5 hover:opacity-80">Pricing</Link>
            <a href="#contact" className="scene-muted hidden px-1.5 py-1.5 hover:opacity-80 sm:inline">Contact</a>
            <Link href="/login" className="scene-muted px-1.5 py-1.5 hover:opacity-80">Sign in</Link>
            <FxLink href="/signup" size="sm">Sign up</FxLink>
          </nav>
        </div>
      </header>

      <main>
        <section data-scene="night" className="mx-auto max-w-6xl px-5 pt-36 pb-28 sm:pt-44">
          <h1 className="max-w-5xl font-display text-[clamp(2.75rem,7.5vw,5.75rem)] leading-[0.98] font-semibold tracking-[-0.045em]" aria-label={HEADLINE}>
            {HEADLINE.split(" ").map((w, i) => (
              <span key={i} aria-hidden className="word mr-[0.24em] last:mr-0"><span style={{ ["--i" as string]: i } as CSSProperties}>{w}</span></span>
            ))}
          </h1>
          <div className="hero-rise mt-10 flex flex-wrap items-end justify-between gap-8" style={{ animationDelay: "550ms" }}>
            <p className="scene-muted max-w-md text-lg leading-relaxed">
              Sales, costs, stock and returns for online shops in Pakistan, and a clear list of what to fix first.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <FxLink href="/signup">Create a free account</FxLink>
              <FxLink href="/pricing" variant="quiet">See plans</FxLink>
            </div>
          </div>
          <div className="hero-rise mt-20" style={{ animationDelay: "750ms" }}>
            <OrderRail />
          </div>
        </section>

        <section data-scene="indigo" data-kinetic className="relative h-[230vh]">
          <div className="sticky top-0 flex h-screen items-center justify-center overflow-hidden px-5">
            <p className="max-w-5xl text-center font-display text-[clamp(2.25rem,6.5vw,5.5rem)] leading-[1.05] tracking-[-0.04em]">
              {SENTENCE.split(" ").map((raw, i) => {
                const heavy = raw.startsWith("*");
                return (
                  <span key={i} className={`kw mr-[0.22em] ${heavy ? "scene-accent font-extrabold" : "font-light"}`} style={scatter(i)}>
                    {heavy ? raw.slice(1) : raw}
                  </span>
                );
              })}
            </p>
          </div>
        </section>

        <section data-scene="steel" className="py-28">
          <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
            <div data-reveal>
              <h2 className="font-display text-[clamp(2rem,4.2vw,3.25rem)] leading-[1.05] font-semibold tracking-[-0.035em]">Customers write however they like. The AI sorts it out.</h2>
              <p className="scene-muted mt-6 max-w-md leading-relaxed">
                English, Roman Urdu, or barely a word. Each return gets a cause you can act on. Unclear ones go to a person, and instructions hidden in the text are ignored and flagged.
              </p>
              <p className="scene-muted mt-6 max-w-md text-sm">Cases from the product&apos;s own test set, with the answer it is tested against.</p>
            </div>
            <div data-reveal style={d(150)}><Sorter /></div>
          </div>

          <div className="mx-auto mt-28 max-w-6xl px-5">
            <div className="scene-rule border-t" />
            <ol className="mt-14 grid gap-12 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map(([title, body], i) => (
                <li key={title} data-reveal style={d(i * 100)}>
                  <span className="scene-accent font-display text-5xl font-semibold tracking-[-0.04em]">{i + 1}</span>
                  <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                  <p className="scene-muted mt-2 text-sm leading-relaxed">{body}</p>
                </li>
              ))}
            </ol>
            <p data-reveal className="scene-muted mt-16 max-w-2xl text-sm leading-relaxed">
              It never refuses a refund, never blames a customer or courier from a reason alone, and never sends a message without your approval.
            </p>
          </div>
        </section>

        <section data-scene="navy" className="py-28">
          <div className="mx-auto max-w-6xl px-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 data-reveal className="font-display text-[clamp(2rem,4.2vw,3.25rem)] leading-[1.05] font-semibold tracking-[-0.035em]">What you see each morning</h2>
              <span data-reveal className="scene-muted text-sm">Figures from the built-in demo store</span>
            </div>

            <div className="mt-14 grid gap-5 lg:grid-cols-3">
              <article data-reveal className="panel p-7 lg:col-span-2">
                <h3 className="text-sm text-muted">Profit after delivery, fees and returns</h3>
                <p className="mt-2 font-display text-5xl font-semibold tracking-[-0.04em]"><CountUp to={60823} prefix="$" /></p>
                <ul className="mt-8 space-y-3.5">
                  {MARGINS.map((m) => (
                    <li key={m.name} className="grid grid-cols-[8.5rem_1fr_3.5rem] items-center gap-3 text-sm">
                      <span className={m.margin < 0 ? "text-danger" : "text-muted"}>{m.name}</span>
                      <div className="h-1.5 rounded-full bg-line">{m.margin > 0 ? <GrowBar share={(m.margin / 60) * 100} color="var(--color-accent)" /> : <div className="h-full w-2 rounded-full bg-danger" />}</div>
                      <span className={`tnum text-right ${m.margin < 0 ? "font-semibold text-danger" : ""}`}>{m.margin}%</span>
                    </li>
                  ))}
                </ul>
              </article>

              <div className="grid gap-5">
                <article data-reveal style={d(120)} className="panel p-7">
                  <h3 className="text-sm text-muted">Stock</h3>
                  <p className="mt-3 font-display text-2xl leading-snug font-semibold tracking-[-0.02em]">Order 134 black tees today.</p>
                  <p className="mt-2 text-sm text-muted">9 days of stock left. The vendor takes 21.</p>
                </article>
                <article data-reveal style={d(220)} className="panel p-7">
                  <h3 className="text-sm text-muted">Cash on delivery</h3>
                  <p className="mt-3 font-display text-2xl leading-snug font-semibold tracking-[-0.02em]"><CountUp to={14} /> parcels on the way are likely to be refused.</p>
                  <p className="mt-2 text-sm text-muted">Couriers still owe you <CountUp to={5872} prefix="$" />.</p>
                </article>
              </div>
            </div>
          </div>
        </section>

        <section data-scene="plum" className="pt-24">
          <div className="mx-auto max-w-6xl px-5">
            <h2 data-reveal className="font-display text-[clamp(2rem,4.2vw,3.25rem)] leading-[1.05] font-semibold tracking-[-0.035em]">Start free. Upgrade when it pays for itself.</h2>
            <div data-reveal className="scene-rule mt-14 grid border-t sm:grid-cols-2 lg:grid-cols-4">
              {PLANS.map((plan, i) => (
                <div key={plan.id} className={`scene-rule border-b py-8 lg:border-b-0 ${i > 0 ? "lg:border-l lg:pl-8" : ""} ${i % 2 ? "sm:border-l sm:pl-8 lg:pl-8" : ""}`}>
                  <p className="text-sm font-medium">{plan.name}</p>
                  <p className="mt-3 font-display text-4xl font-semibold tracking-[-0.03em]">${plan.price}<span className="scene-muted text-base font-normal tracking-normal"> / month</span></p>
                  <p className="scene-muted mt-2 text-sm">{plan.records == null ? "No practical record limit" : `${plan.records.toLocaleString("en-US")} return records a month`}{plan.byRequest ? ", on request" : ""}</p>
                </div>
              ))}
            </div>
            <div data-reveal className="mt-10 flex flex-wrap items-center gap-3">
              <FxLink href="/signup">Start free</FxLink>
              <FxLink href="/pricing" variant="quiet">Compare plans</FxLink>
              <span className="scene-muted text-sm">Paid plans use a test checkout. No money is taken.</span>
            </div>
          </div>

          <div id="contact" className="mx-auto mt-32 max-w-6xl scroll-mt-24 px-5 pb-8">
            <div className="scene-rule border-t pt-24">
              <h2 data-reveal className="font-display text-[clamp(2.5rem,6vw,4.75rem)] leading-[1] font-semibold tracking-[-0.045em]">Talk to us.</h2>
              <p data-reveal className="scene-muted mt-6 max-w-lg leading-relaxed">
                Want Pro, a store or CRM connection, or a walk-through with your own data? Book a call, or email and we will reply within a working day.
              </p>
              <div data-reveal className="mt-10"><Contact /></div>
            </div>
          </div>
          <SiteFooter />
          <div aria-hidden className="overflow-hidden px-3 pt-6">
            <p data-reveal className="signature font-display font-bold">ReturnSignal</p>
          </div>
        </section>
      </main>
    </div>
  );
}
