import Link from "next/link";
import { ask } from "@/app/app/ask/actions";
import { SubmitButton } from "@/components/submit-button";

const QUICK = ["Which city refuses the most COD parcels?", "Which vendor causes the most refunds?", "Revenue lost to refusals each month"];

/** The dashboard's way in to Ask ReturnSignal. */
export function AskBar() {
  return (
    <form action={ask} className="ask-bar mb-8 rounded-xl border border-accent/30 bg-accent-soft/40 p-4">
      <label htmlFor="dash-question" className="mb-2 flex items-center justify-between gap-3 text-sm font-medium">
        <span>Ask ReturnSignal about your shop</span>
        <Link href="/app/ask" className="link text-xs font-normal">Earlier questions</Link>
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input id="dash-question" name="question" maxLength={300} autoComplete="off" placeholder="e.g. Which courier loses me the most money in Karachi?" className="field flex-1" />
        <SubmitButton pending="Asking…">Ask</SubmitButton>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {QUICK.map((q) => (
          <button key={q} type="submit" name="question" value={q} className="rounded-full border border-line px-3 py-1 text-xs text-muted hover:border-accent hover:text-ink">{q}</button>
        ))}
      </div>
    </form>
  );
}
