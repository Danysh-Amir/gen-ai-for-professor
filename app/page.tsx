import type { CSSProperties } from "react";
import { GlideGroup } from "@/components/landing/glide";
import { PlanRow } from "@/components/landing/plan-row";
import { NavLinks } from "@/components/nav-links";
import { Contact } from "@/components/landing/contact";
import { CountUp, GrowBar } from "@/components/landing/count-up";
import { FxLink } from "@/components/landing/fx";
import { Heading } from "@/components/landing/heading";
import { Sub } from "@/components/landing/sub";
import { HeroHeadline } from "@/components/landing/hero-headline";
import { MotionRoot } from "@/components/landing/motion";
import { OrderRail } from "@/components/landing/order-rail";
import { Lupa } from "@/components/lupa";
import { CauseMap } from "@/components/cause-map";
import { Sorter } from "@/components/landing/sorter";
import { SiteFooter, Wordmark } from "@/components/site";
import { PLANS, priceLabel } from "@/lib/plans";

const HEADLINE = "Every order, followed all the way to the money.";
// The kinetic sentence. Words marked with * are set heavy.
const SENTENCE = "Most online shops know what they *sell. Very few know what they *keep.";
const STEPS = [
  ["Add your products", "Price, what each one costs you, and how long your vendor takes."],
  ["Bring in your orders", "Upload messy CSV or Excel exports, even several at once. The AI lines them up and asks before using them."],
  ["Upload your returns", "The AI sorts each one by cause and sends the unclear ones to you."],
  ["Act on the list", "Restock in time, chase risky parcels, fix what loses money."],
];
// Figures in the morning brief come from the built-in demo store, and are labelled as such.
const SAMPLE_CAUSES = [
  { category: "size_fit", count: 29, refunds: 1109 }, { category: "damaged_delivery", count: 19, refunds: 652 },
  { category: "defect_quality", count: 13, refunds: 537 }, { category: "change_of_mind", count: 12, refunds: 526 },
  { category: "wrong_missing", count: 11, refunds: 561 }, { category: "not_as_described", count: 4, refunds: 204 },
  { category: "delivery_delay", count: 3, refunds: 189 }, { category: "unknown", count: 3, refunds: 106 },
];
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

const NEW_TOOLS: [string, string, string][] = [
  ["Ask ReturnSignal", "“Which courier loses me most in Karachi?”", "Ask in plain words. The AI turns the question into a query on your own data, runs it and answers with the number, a chart and the rows behind it."],
  ["What if", "See the profit before you switch couriers.", "Try a different courier per city, a prepaid discount, new prices or dropping a vendor, and watch monthly profit move before you change anything."],
  ["Connections and API", "Shopify, WooCommerce, Leopards, PostEx.", "Orders and parcel status sync without exporting files, and your own API key pulls findings into any spreadsheet or tool."],
];

export default function Home() {
  return (
    <div className="scene-root min-h-screen">
      <MotionRoot />
      <header className="fixed inset-x-0 top-0 z-20 backdrop-blur-md" style={{ background: "color-mix(in srgb, var(--scene-bg) 70%, transparent)" }}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-4">
          <Wordmark />
          <nav className="flex items-center gap-2 text-sm whitespace-nowrap sm:gap-4">
            <NavLinks tone="scene" />
            <FxLink href="/signup" size="sm" className="nav-cta">Sign up</FxLink>
          </nav>
        </div>
      </header>

      <main>
        <section data-scene="night" className="mx-auto max-w-6xl px-5 pt-36 pb-28 sm:pt-44">
          <HeroHeadline text={HEADLINE} />
          <div className="hero-rise mt-10 flex flex-wrap items-end justify-between gap-8" style={{ animationDelay: "550ms" }}>
            <Sub onLoad className="scene-muted max-w-md text-lg leading-relaxed" text="*Sales, *costs, *stock and *returns for online shops in Pakistan and beyond: cash on delivery, refused parcels and couriers included, with a clear list of what to fix first." />
            <div className="flex flex-wrap items-center gap-3">
              <FxLink href="/signup">Create a free account</FxLink>
              <FxLink href="/pricing" variant="quiet">See plans</FxLink>
            </div>
          </div>
          <div className="hero-rise relative mt-20" style={{ animationDelay: "750ms" }}>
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

        <section data-scene="tide" className="relative py-28">
          <div aria-hidden className="tide-light" />
          <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-14 px-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
            <div data-reveal className="min-w-0">
              <Heading text="Customers write however they like. The AI sorts it out." className="font-display text-[clamp(2rem,4.2vw,3.25rem)] leading-[1.05] tracking-[-0.035em]" />
              <Sub className="scene-muted mt-6 max-w-md leading-relaxed" text="*Any *language, any spelling, or barely a word. Each return gets a *cause you can act on. Unclear ones go to a *person, and instructions hidden in the text are *ignored and *flagged." />
              <p className="scene-muted mt-6 max-w-md text-sm">English, Spanish, French, German, Polish, Roman Urdu and more. Reports come back in the language you choose.</p>
            </div>
            <div data-reveal style={d(150)} className="tide-card min-w-0"><Sorter /></div>
          </div>

          <div className="relative mx-auto mt-28 max-w-6xl px-5">
            <div className="scene-rule border-t" />
            <GlideGroup className="mt-14">
            <ol className="grid grid-cols-1 gap-12 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map(([title, body], i) => (
                <li key={title} data-reveal data-glide tabIndex={0} style={d(i * 100)} className="step outline-none">
                  <span className="scene-accent font-display text-5xl font-semibold tracking-[-0.04em]">{i + 1}</span>
                  <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                  <p className="scene-muted mt-2 text-sm leading-relaxed">{body}</p>
                </li>
              ))}
            </ol>
            </GlideGroup>
            <p data-reveal className="scene-muted mt-16 max-w-2xl text-sm leading-relaxed">
              It never refuses a refund, never blames a customer or courier from a reason alone, and never sends a message without your approval.
            </p>
          </div>
        </section>

        <section data-scene="navy" className="py-28">
          <div className="mx-auto max-w-6xl px-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <Heading text="What you see each morning" className="font-display text-[clamp(2rem,4.2vw,3.25rem)] leading-[1.05] tracking-[-0.035em]" />
              <span data-reveal className="scene-muted text-sm">Example figures from a store dashboard</span>
            </div>

            <GlideGroup over className="mt-14 grid grid-cols-1 gap-5 lg:grid-cols-3">
              <article data-reveal data-glide tabIndex={0} className="tile panel p-7 text-ink outline-none lg:col-span-2">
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
                <article data-reveal data-glide tabIndex={0} style={d(120)} className="tile panel p-7 text-ink outline-none">
                  <h3 className="text-sm text-muted">Stock</h3>
                  <p className="mt-3 font-display text-2xl leading-snug font-semibold tracking-[-0.02em]">Order 134 black tees today.</p>
                  <p className="mt-2 text-sm text-muted">9 days of stock left. The vendor takes 21.</p>
                </article>
                <article data-reveal data-glide tabIndex={0} style={d(220)} className="tile panel p-7 text-ink outline-none">
                  <h3 className="text-sm text-muted">Cash on delivery</h3>
                  <p className="mt-3 font-display text-2xl leading-snug font-semibold tracking-[-0.02em]"><CountUp to={14} /> parcels on the way are likely to be refused.</p>
                  <p className="mt-2 text-sm text-muted">Couriers still owe you <CountUp to={5872} prefix="$" />.</p>
                </article>
              </div>
              <article data-reveal data-glide tabIndex={0} style={d(300)} className="tile panel p-7 text-ink outline-none lg:col-span-3">
                <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3">
                  <h3 className="text-sm text-muted">Why orders came back</h3>
                  <span className="text-xs text-muted">95 returns, sorted by the AI into causes you can fix</span>
                </div>
                <CauseMap causes={SAMPLE_CAUSES} total={94} links={false} ratio={30} />
              </article>
            </GlideGroup>
          </div>
        </section>

        <section data-scene="navy" className="pb-28">
          <div className="mx-auto max-w-6xl px-5">
            <Heading text="Ask your data. Try a change before you make it." className="font-display text-[clamp(2rem,4.2vw,3.25rem)] leading-[1.05] tracking-[-0.035em]" />
            <GlideGroup over className="mt-14 grid grid-cols-1 gap-5 md:grid-cols-3">
              {NEW_TOOLS.map(([title, line, body], i) => (
                <article key={title} data-reveal data-glide tabIndex={0} style={d(i * 100)} className="tile panel p-7 text-ink outline-none">
                  <h3 className="text-sm text-muted">{title}</h3>
                  <p className="mt-3 font-display text-2xl leading-snug font-semibold tracking-[-0.02em]">{line}</p>
                  <p className="mt-2 text-sm text-muted">{body}</p>
                </article>
              ))}
            </GlideGroup>
          </div>
        </section>

        <section data-scene="plum" className="pt-24">
          <div className="mx-auto max-w-6xl px-5">
            <Heading text="Start free. Upgrade when it pays for itself." className="font-display text-[clamp(2rem,4.2vw,3.25rem)] leading-[1.05] tracking-[-0.035em]" />
            <div data-reveal>
              <PlanRow plans={PLANS.map((plan) => ({
                id: plan.id, name: plan.name, price: priceLabel(plan), monthly: !plan.byRequest, custom: !!plan.byRequest, featured: plan.id === "growth",
                line: `${plan.records == null ? "No monthly record limit" : `${plan.records.toLocaleString("en-US")} return records a month`}${plan.byRequest ? ". Book a call for a quote" : ""}`,
              }))} />
            </div>
            <div data-reveal className="mt-10 flex flex-wrap items-center gap-3">
              <FxLink href="/signup">Start free</FxLink>
              <FxLink href="/pricing" variant="quiet">Compare plans</FxLink>
              <span className="scene-muted text-sm">Upgrade, downgrade or cancel any time.</span>
            </div>
          </div>

          <div id="contact" className="mx-auto mt-32 max-w-6xl scroll-mt-24 px-5 pb-8">
            <div className="scene-rule border-t pt-24">
              <Heading text="Talk to us." className="font-display text-[clamp(2.5rem,6vw,4.75rem)] leading-[1] tracking-[-0.045em]" />
              <Sub className="scene-muted mt-6 max-w-lg leading-relaxed" text="Want a *Pro quote, a store or CRM *connection, or a *walk-through with your own data? Book a call and we will size a plan to your shop, or email and we will reply within a working day." />
              <div data-reveal className="mt-10"><Contact /></div>
            </div>
          </div>
          <SiteFooter tone="scene" />
          <div aria-hidden className="overflow-hidden px-3 pt-6">
            <p data-reveal className="signature font-display font-bold">ReturnSignal</p>
          </div>
        </section>
      </main>
      <Lupa mode="landing" />
    </div>
  );
}
