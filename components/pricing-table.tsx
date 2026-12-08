import Link from "next/link";
import { PLANS } from "@/lib/plans";

export function PricingTable() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {PLANS.map((plan) => {
        const paid = plan.price > 0;
        return (
          <div key={plan.id} className={`panel relative flex flex-col p-6 ${paid ? "border-accent/40 shadow-[0_0_0_1px_rgba(139,141,249,0.15),0_20px_60px_-30px_rgba(94,106,210,0.6)]" : ""}`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold">{plan.name}</h3>
              {paid && <span className="rounded-full border border-warn/30 bg-warn-soft px-2 py-0.5 text-xs font-medium text-warn">Test mode · no charge</span>}
            </div>
            <p className="mt-1 text-sm text-muted">{plan.summary}</p>
            <p className="tnum mt-6 text-4xl font-semibold tracking-[-0.03em]">${plan.price}<span className="text-sm font-normal tracking-normal text-muted"> / month</span></p>
            <ul className="mt-6 flex-1 space-y-2.5 text-sm">
              {plan.includes.map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-accent)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0"><path d="M5 12l5 5L20 7" /></svg>
                  {line}
                </li>
              ))}
            </ul>
            <Link href="/signup" className={`${paid ? "btn" : "btn-quiet"} mt-6`}>
              {paid ? "Start free, upgrade in settings" : "Start free"}
            </Link>
            {paid && <p className="mt-2 text-center text-xs text-muted">Every account starts on Starter. Upgrade under Plan and settings.</p>}
          </div>
        );
      })}
    </div>
  );
}
