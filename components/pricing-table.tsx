import Link from "next/link";
import { CALENDLY_URL, checkoutHref, PLANS } from "@/lib/plans";

export function PricingTable() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {PLANS.map((plan) => {
        const featured = plan.id === "growth";
        return (
          <div key={plan.id} className={`tile panel relative flex flex-col p-6 ${featured ? "border-accent/40 shadow-[0_0_0_1px_rgba(139,141,249,0.15),0_20px_60px_-30px_rgba(94,106,210,0.6)]" : ""}`}>
            <div className="flex min-h-6 items-center justify-between gap-2">
              <h3 className="text-base font-semibold">{plan.name}</h3>
              {featured && <span className="rounded-full border border-accent/30 bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-strong">Most popular</span>}
            </div>
            <p className="mt-1 min-h-10 text-sm text-muted">{plan.summary}</p>
            {plan.byRequest ? (
              <p className="mt-5 text-4xl font-semibold tracking-[-0.03em]">Custom quote</p>
            ) : (
              <p className="tnum mt-5 text-4xl font-semibold tracking-[-0.03em]">
                ${plan.price}
                <span className="text-sm font-normal tracking-normal text-muted"> / month</span>
              </p>
            )}
            <p className="mt-1 h-4 text-xs text-muted">{plan.byRequest ? "Book a call, we look at your needs and send a price" : plan.price ? "Test checkout · no money is taken" : "No card needed"}</p>
            <ul className="mt-6 flex-1 space-y-2.5 text-sm">
              {plan.includes.map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-accent)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0"><path d="M5 12l5 5L20 7" /></svg>
                  {line}
                </li>
              ))}
            </ul>
            {plan.byRequest ? (
              <div className="mt-6 grid gap-2">
                <a href={CALENDLY_URL} target="_blank" rel="noopener noreferrer" className="btn-quiet">Book a meeting</a>
                <Link href={checkoutHref(plan.id)} className="text-center text-xs text-muted underline underline-offset-4 hover:text-ink">Already have a quote? Activate {plan.name}</Link>
              </div>
            ) : (
              <Link href="/signup" className={`${featured ? "btn" : "btn-quiet"} mt-6`}>{plan.price ? "Start on Trial, upgrade any time" : "Start free"}</Link>
            )}
          </div>
        );
      })}
    </div>
  );
}
