import Link from "next/link";
import { ask } from "@/app/app/ask/actions";
import { SubmitButton } from "@/components/submit-button";

const QUICK = ["Which city refuses the most COD parcels?", "Which vendor causes the most refunds?", "Revenue lost to refusals each month"];

/** The dashboard's way in to Ask ReturnSignal. */
export function AskBar() {
  return (
    <form action={ask} className="ask-bar relative mb-5 rounded-[22px] p-px">
      <div aria-hidden className="ask-ring pointer-events-none absolute inset-0 rounded-[22px]" />
      <div className="relative rounded-[21px] bg-[radial-gradient(120%_140%_at_0%_0%,#1b1748_0%,#0d0e11_55%)] p-5">
        <label htmlFor="dash-question" className="mb-3 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2.5 text-[15px] font-semibold">
            <span aria-hidden className="grid h-7 w-7 place-items-center rounded-lg bg-accent/20 text-accent-strong">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l1.8 5.6L19.5 9l-5.7 1.6L12 16l-1.8-5.4L4.5 9l5.7-1.4z" /><path d="M19 15l.9 2.4 2.4.9-2.4.9L19 21.6l-.9-2.4-2.4-.9 2.4-.9z" opacity=".7" /></svg>
            </span>
            Ask ReturnSignal about your shop
          </span>
          <Link href="/app/ask" className="link text-xs font-normal">Earlier questions</Link>
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input id="dash-question" name="question" maxLength={300} autoComplete="off" placeholder="Which courier loses me the most money in Karachi?" className="field flex-1 bg-black/30" />
          <SubmitButton pending="Asking…">Ask</SubmitButton>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {QUICK.map((q) => (
            <button key={q} type="submit" name="question" value={q} className="rounded-full border border-white/10 bg-white/[.03] px-3 py-1 text-xs text-muted transition-colors hover:border-accent/60 hover:bg-accent/10 hover:text-ink">{q}</button>
          ))}
        </div>
      </div>
    </form>
  );
}
