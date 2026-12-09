import Link from "next/link";
import { PricingTable } from "@/components/pricing-table";
import { SiteFooter, SiteHeader } from "@/components/site";
import { Severity } from "@/components/ui";

const SAMPLE = [
  ["TEE-BLK-M", "14 of 19 returns are size or fit mismatch", "high", "Check the size chart on the listing", "$270.00"],
  ["MUG-CER-01", "11 of 14 returns are damaged in delivery", "high", "Ask the courier and packer for evidence", "$306.00"],
  ["C-1042", "5 return claims. Worth reviewing; not proof of misuse", "low", "Compare against order records", "$319.00"],
];

const CAUSES = [
  ["Size or fit", 28, "#8b8cf8"], ["Damaged in delivery", 21, "#f59e5b"], ["Defect or quality", 14, "#4fb8e8"],
  ["Change of mind", 14, "#c4a5fa"], ["Wrong or missing", 11, "#f0607e"], ["Other", 12, "#4a4e57"],
] as const;

const STEPS = [
  ["Upload an export", "A CSV or Excel file of returns, with whatever columns your store or courier gives you."],
  ["Confirm the columns", "The columns are matched for you. You check the matches and see what is missing before anything runs."],
  ["Review what it is unsure about", "Each return is sorted by cause. Vague or conflicting ones wait for a person."],
  ["Act with evidence", "Open a pattern, read the records behind it, and approve or edit the drafted follow-up."],
];

const LIMITS = [
  ["No blame from a reason", "A return reason is a report, not proof. It never decides who is at fault."],
  ["No scores on guesses", "Unverified complaints do not lower a score, and thin data is labelled as thin."],
  ["No refusals", "It never refuses a refund or flags a customer as a fraudster."],
  ["Nothing sent alone", "Every follow-up is a draft that waits for you to approve, edit or reject."],
];

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main>
        <section className="relative overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-40 mx-auto h-[480px] max-w-4xl rounded-full bg-brand/20 blur-[120px]" />
          <div className="relative mx-auto max-w-6xl px-5 pt-20 pb-16 sm:pt-28">
            <p className="inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface px-3 py-1 text-xs text-muted">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-ok" />For online shops in Pakistan that sell physical products
            </p>
            <h1 className="mt-6 max-w-4xl text-5xl leading-[1.05] font-semibold tracking-[-0.04em] sm:text-7xl">
              Know what every order really earns.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted sm:text-xl">
              ReturnSignal tracks sales, costs and stock for your online shop, then shows where the money leaks: returns sorted by cause,
              parcels likely to be refused, cash couriers still owe you, and stock to order before the next Eid or 11.11.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link href="/signup" className="btn rounded-full px-5 py-2.5">Create a free account</Link>
              <Link href="/pricing" className="btn-quiet rounded-full px-5 py-2.5">See plans</Link>
              <span className="text-sm text-muted">Free trial · no card needed</span>
            </div>
          </div>

          <figure className="relative mx-auto max-w-6xl px-5 pb-8">
            <div className="overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-[0_40px_120px_-40px_rgba(94,106,210,0.45)]">
              <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3 text-sm">
                <span className="flex items-center gap-3">
                  <span aria-hidden className="flex gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-line-strong" /><span className="h-2.5 w-2.5 rounded-full bg-line-strong" /><span className="h-2.5 w-2.5 rounded-full bg-line-strong" /></span>
                  <span className="font-medium">Findings</span>
                </span>
                <span className="rounded-full border border-warn/30 bg-warn-soft px-2 py-0.5 text-xs font-medium text-warn">Sample data, not a real shop</span>
              </figcaption>
              <div className="grid lg:grid-cols-[1fr_20rem]">
                <ul className="min-w-0">
                  {SAMPLE.map(([item, pattern, severity, check, refunds]) => (
                    <li key={item} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line/70 px-5 py-4 text-sm last:border-0">
                      <span className="w-20 shrink-0"><Severity level={severity} /></span>
                      <span className="w-24 shrink-0 font-mono text-xs text-muted">{item}</span>
                      <span className="min-w-0 flex-1">
                        {pattern}
                        <span className="mt-0.5 block text-xs text-muted">{check}</span>
                      </span>
                      <span className="tnum text-muted">{refunds}</span>
                    </li>
                  ))}
                </ul>
                <div className="border-t border-line p-5 lg:border-t-0 lg:border-l">
                  <p className="text-xs font-medium text-muted">Why orders came back</p>
                  <div aria-hidden className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full">
                    {CAUSES.map(([label, share, color]) => <div key={label} style={{ width: `${share}%`, background: color }} />)}
                  </div>
                  <ul className="mt-4 space-y-2 text-sm">
                    {CAUSES.map(([label, share, color]) => (
                      <li key={label} className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-2"><span aria-hidden className="h-2 w-2 rounded-[3px]" style={{ background: color }} />{label}</span>
                        <span className="tnum text-muted">{share}%</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </figure>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-24">
          <p className="eyebrow">How it works</p>
          <h2 className="mt-3 max-w-2xl text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">From a spreadsheet to a decision. <span className="text-muted">In about three minutes.</span></h2>
          <ol className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(([title, body], i) => (
              <li key={title} className="bg-surface p-6">
                <span className="tnum font-mono text-xs text-accent">0{i + 1}</span>
                <h3 className="mt-4 text-base font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-24">
          <p className="eyebrow">Guardrails</p>
          <h2 className="mt-3 max-w-2xl text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">What it will not do.</h2>
          <p className="mt-4 max-w-2xl text-muted">Scores show their sample size, and when there is not enough data it says so instead of guessing.</p>
          <div className="mt-12 grid gap-4 sm:grid-cols-2">
            {LIMITS.map(([title, body]) => (
              <div key={title} className="panel p-6">
                <h3 className="flex items-center gap-2.5 text-base font-semibold">
                  <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-danger)" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-24">
          <p className="eyebrow">Plans</p>
          <h2 className="mt-3 mb-12 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">Start free. <span className="text-muted">Upgrade when the patterns pay off.</span></h2>
          <PricingTable />
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
