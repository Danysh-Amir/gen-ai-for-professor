import Link from "next/link";
import { AskChart } from "@/components/ask-chart";
import { AutoRefresh } from "@/components/auto-refresh";
import { SubmitButton } from "@/components/submit-button";
import { Badge, Empty, Flash, PageHeader, Panel } from "@/components/ui";
import { dateTime, money, num } from "@/lib/format";
import { requireUser } from "@/lib/session";
import { ask } from "./actions";

const EXAMPLES = [
  "Which city refuses the most cash-on-delivery parcels?",
  "How much revenue did I lose to refused parcels each month?",
  "Which vendor causes the most refunds?",
  "What are the top reasons customers send things back?",
  "Which courier has the highest return rate in Karachi?",
  "How much cash do couriers still owe me?",
];

const MEASURE_NAMES: Record<string, string> = {
  orders: "Orders", revenue: "Revenue", refused: "Refused parcels", refusal_rate_pct: "Refusal rate",
  returned: "Returned parcels", return_rate_pct: "Return rate", revenue_lost_to_refusals: "Revenue lost to refusals",
  shipping_cost: "Shipping cost", cod_cash_outstanding: "COD cash outstanding", average_order_value: "Average order value",
  returns: "Returns", refunds: "Refunds", average_refund: "Average refund", needs_review: "Waiting for review",
};
const MONEY = new Set(["revenue", "revenue_lost_to_refusals", "shipping_cost", "cod_cash_outstanding", "average_order_value", "refunds", "average_refund"]);

type Ask = {
  id: string; question: string; status: string; answer: string | null; error: string | null; created_at: string;
  plan: { measure?: string; group_by?: string | null; dataset?: string; chart?: string; title?: string; filters?: { field: string; value: unknown }[]; from?: string; to?: string } | null;
  rows: { rows: { label: string; value: number | null }[]; total: { value: number | null; rows_matched: number } } | null;
};

export const maxDuration = 30;

export default async function AskPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const { supabase, profile } = await requireUser();
  const { data } = await supabase.from("asks").select("*").eq("user_id", profile.id).order("created_at", { ascending: false }).limit(12);
  const asks = (data ?? []) as Ask[];
  const current = asks.find((a) => a.id === params.id) ?? asks[0];
  const stale = current && Date.now() - new Date(current.created_at).getTime() > 90_000;
  const waiting = current && (current.status === "queued" || current.status === "running") && !stale;
  if (current && stale && (current.status === "queued" || current.status === "running")) { current.status = "failed"; current.error = "This question took too long to answer. Please ask again."; }
  const unit = (m?: string) => (m && MONEY.has(m) ? (profile.currency === "PKR" ? "Rs " : profile.currency === "GBP" ? "£" : profile.currency === "EUR" ? "€" : "$") : m?.endsWith("_pct") ? "%" : "");
  const show = (m: string | undefined, v: number | null | undefined) => (m && MONEY.has(m) ? money(v) : m?.endsWith("_pct") ? `${num(v, 1)}%` : num(v, 2));

  return (
    <>
      <PageHeader title="Ask ReturnSignal" description="Ask about your own orders and returns in plain words. The AI turns your question into a query on your data, runs it, and explains the result. It never sees anyone else's data and never makes figures up." />
      <Flash params={params} />
      {waiting && <AutoRefresh seconds={2} />}

      <section className="relative mb-6 rounded-[22px] p-px">
      <div aria-hidden className="ask-ring pointer-events-none absolute inset-0 rounded-[22px]" />
      <div className="relative rounded-[21px] bg-[radial-gradient(120%_140%_at_0%_0%,#1b1748_0%,#0d0e11_55%)] p-6">
        <form action={ask} className="grid gap-3">
          <label htmlFor="question" className="flex items-center gap-2.5 text-[15px] font-semibold">
            <span aria-hidden className="grid h-7 w-7 place-items-center rounded-lg bg-accent/20 text-accent-strong">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l1.8 5.6L19.5 9l-5.7 1.6L12 16l-1.8-5.4L4.5 9l5.7-1.4z" /><path d="M19 15l.9 2.4 2.4.9-2.4.9L19 21.6l-.9-2.4-2.4-.9 2.4-.9z" opacity=".7" /></svg>
            </span>Your question</label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input id="question" name="question" required minLength={3} maxLength={300} autoComplete="off"
              placeholder="Which courier loses me the most money in Karachi?"
              className="field flex-1" />
            <SubmitButton pending="Asking…">Ask</SubmitButton>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {EXAMPLES.map((q) => (
              <button key={q} type="submit" name="question" value={q} formNoValidate
                className="rounded-full border border-line-strong bg-raised/60 px-3 py-1 text-xs text-muted transition-colors hover:border-accent hover:bg-accent-soft hover:text-ink">
                {q}
              </button>
            ))}
          </div>
        </form>
      </div>
      </section>

      {current ? (
        <div className="mt-5">
          <Panel title={current.question} action={<Badge tone={current.status === "done" ? "ok" : current.status === "failed" ? "danger" : "info"}>{current.status === "done" ? "Answered" : current.status === "failed" ? "Could not answer" : "Working"}</Badge>}>
            {waiting && (
              <div className="grid gap-2 text-sm text-muted" aria-live="polite">
                <p>Reading your question and planning the query…</p>
                <p className="text-xs">This usually takes 5 to 10 seconds. The page updates by itself.</p>
              </div>
            )}
            {current.status === "failed" && <p className="text-sm">{current.error}</p>}
            {current.status === "done" && (
              <div className="grid gap-5">
                <p className="text-base leading-relaxed">{current.answer}</p>
                {current.rows && current.rows.rows.length > 0 && current.plan?.chart !== "number" && (
                  <div>
                    <p className="mb-2 text-sm font-medium">{current.plan?.title || MEASURE_NAMES[current.plan?.measure ?? ""]}</p>
                    <AskChart rows={current.rows.rows} kind={current.plan?.group_by === "month" ? "line" : "bar"}
                      name={MEASURE_NAMES[current.plan?.measure ?? ""] ?? "Value"} unit={unit(current.plan?.measure)} />
                  </div>
                )}
                {current.rows && current.rows.rows.length > 0 && (
                  <details className="text-sm">
                    <summary className="cursor-pointer text-muted">How this was worked out</summary>
                    <div className="mt-3 grid gap-3">
                      <p className="text-muted">
                        From your {current.plan?.dataset === "orders" ? "orders" : "return records"}: {MEASURE_NAMES[current.plan?.measure ?? ""]?.toLowerCase()}
                        {current.plan?.group_by ? ` by ${current.plan.group_by.replace("_", " ")}` : ""}
                        {current.plan?.filters?.length ? `, only where ${current.plan.filters.map((f) => `${f.field.replace("_", " ")} is ${([] as unknown[]).concat(f.value).join(" or ")}`).join(" and ")}` : ""}
                        {current.plan?.from ? `, from ${current.plan.from}` : ""}{current.plan?.to ? ` to ${current.plan.to}` : ""}.
                        {" "}{num(current.rows.total.rows_matched)} records matched; overall {show(current.plan?.measure, current.rows.total.value)}.
                      </p>
                      <table className="w-full text-left text-sm">
                        <thead><tr className="text-muted"><th className="py-1 font-normal">{current.plan?.group_by ? current.plan.group_by.replace("_", " ") : ""}</th><th className="py-1 text-right font-normal">{MEASURE_NAMES[current.plan?.measure ?? ""]}</th></tr></thead>
                        <tbody>
                          {current.rows.rows.map((r) => (
                            <tr key={r.label} className="border-t border-line"><td className="py-1.5">{r.label}</td><td className="py-1.5 text-right tabular-nums">{show(current.plan?.measure, r.value)}</td></tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                )}
              </div>
            )}
          </Panel>
        </div>
      ) : (
        <div className="mt-5"><Empty title="Ask your first question" body="Try one of the examples above. Answers use only the orders and returns in your account." /></div>
      )}

      {asks.length > 1 && (
        <div className="mt-5">
          <Panel title="Earlier questions">
            <ul className="grid gap-1 text-sm">
              {asks.filter((a) => a.id !== current?.id).map((a) => (
                <li key={a.id} className="flex items-baseline justify-between gap-3">
                  <Link href={`/app/ask?id=${a.id}`} className="link truncate">{a.question}</Link>
                  <span className="shrink-0 text-xs text-muted">{dateTime(a.created_at)}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
    </>
  );
}
