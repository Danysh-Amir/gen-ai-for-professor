import Link from "next/link";
import { CauseBreakdown } from "@/components/causes";
import { AskBar } from "@/components/ask-bar";
import { Columns } from "@/components/charts";
import { MoneyWaterfall } from "@/components/waterfall";
import { Empty, Flash, Notice, Panel, Severity, Stats, Table } from "@/components/ui";
import { CATEGORIES, day, monthLabel, money, num } from "@/lib/format";
import { requireUser } from "@/lib/session";

type Dashboard = {
  totals: { incidents: number; refunds: number; review: number; unclassified: number; suspicious: number };
  orders: number; returned_orders: number; matched_returns: number; findings_open: number; drafts_pending: number;
  categories: { category: string; count: number; refunds: number }[];
  months: { month: string; count: number; refunds: number }[];
  skus: { sku: string; product: string | null; count: number; refunds: number }[];
};

const RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };
const TILE = ["#22234a:#a5a7fb", "#3b2a14:#f59e5b", "#17384a:#4fb8e8", "#3f1c26:#f0607e", "#2e2a10:#f2c14e", "#2a1f45:#c4a5fa"];

function Initials({ text, i }: { text: string; i: number }) {
  const [bg, fg] = TILE[i % TILE.length].split(":");
  return <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-[10px] font-bold" style={{ background: bg, color: fg }}>{text.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase()}</span>;
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, profile } = await requireUser();
  const [{ data, error }, { data: findingRows }, { data: costs }, { data: profitData }, { data: planData }, { data: codData }, { data: costSettings }] = await Promise.all([
    supabase.rpc("dashboard_data"),
    supabase.from("findings").select("id, title, severity, status, metrics").eq("user_id", profile.id).in("status", ["open", "investigating"]).limit(100),
    supabase.rpc("finding_money"),
    supabase.rpc("profit_report", { p_from: null, p_to: null }),
    supabase.rpc("stock_plan"),
    supabase.rpc("cod_report"),
    supabase.from("cost_settings").select("user_id").eq("user_id", profile.id).maybeSingle(),
  ]);
  if (error) throw new Error("dashboard");
  const d = data as Dashboard;
  const cost = new Map(((costs ?? []) as { finding_id: string; monthly_cost: number }[]).map((c) => [c.finding_id, Number(c.monthly_cost)]));
  const findings = [...(findingRows ?? [])].sort((a, b) => (cost.get(b.id) ?? 0) - (cost.get(a.id) ?? 0) || (RANK[a.severity] ?? 3) - (RANK[b.severity] ?? 3)).slice(0, 5);
  const store = <StoreStrip profit={profitData as StoreProfit | null} plan={planData as StorePlan | null} cod={codData as StoreCod | null} />;
  const checklist = (
    <SetupChecklist steps={[
      { done: Boolean(profile.company), label: "Name your shop and choose where you sell", href: "/app/settings" },
      { done: (d?.orders ?? 0) > 0, label: "Import your orders, or load the demo shop", href: "/app/uploads" },
      { done: Boolean((profitData as { has_costs?: boolean } | null)?.has_costs), label: "Add your products with their unit costs", href: "/app/products" },
      { done: Boolean(costSettings), label: "Check delivery, fees and return cost assumptions", href: "/app/costs" },
      { done: (d?.totals.incidents ?? 0) > 0, label: "Import your returns, or use the sample file", href: "/app/uploads" },
      { done: (d?.totals.incidents ?? 0) > 0 && (d?.totals.review ?? 0) === 0, label: "Clear the review queue", href: "/app/incidents?view=review" },
    ]} />
  );

  if (!d.totals.incidents) {
    return (
      <>
        <h1 className="mb-8 text-2xl font-semibold tracking-[-0.02em]">Dashboard</h1>
        <Flash params={await searchParams} />
        {checklist}
        {store}
        <Empty title="No returns analysed yet" body="Upload a returns export, or try the labelled sample file, and your figures appear here."
          href={profile.onboarded_at ? "/app/uploads" : "/app/onboarding"} cta={profile.onboarded_at ? "Upload returns" : "Start set-up"} />
      </>
    );
  }

  // Only show a return rate when most return records belong to orders on file; otherwise it would mislead.
  const matchedShare = d.totals.incidents ? (d.matched_returns ?? 0) / d.totals.incidents : 0;
  const rate = d.orders && matchedShare >= 0.5 ? (d.returned_orders / d.orders) * 100 : null;
  const rateNote = !d.orders ? "Upload an orders file to get this"
    : rate == null ? `${num(d.matched_returns ?? 0)} of ${num(d.totals.incidents)} returns match an order on file. Upload the orders they came from; per-product rates are on Products.`
    : `${num(d.returned_orders)} of ${num(d.orders)} orders came back`;
  const causes = [...d.categories].sort((a, b) => b.count - a.count);
  const [first, second] = causes;
  const topShare = d.totals.incidents ? (((first?.count ?? 0) + (second?.count ?? 0)) / d.totals.incidents) * 100 : 0;
  const maxRefund = Math.max(...d.skus.map((s) => Number(s.refunds)));

  return (
    <>
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <h1 className="max-w-2xl text-[28px] leading-[1.3] font-semibold tracking-[-0.022em]">
          {num(d.totals.incidents)} returns, {money(d.totals.refunds)} refunded.{" "}
          {first && second && (
            <span className="text-muted">
              {CATEGORIES[first.category] ?? first.category} and {(CATEGORIES[second.category] ?? second.category).toLowerCase()} account for {num(topShare)}% of them.
            </span>
          )}
        </h1>
        <Link href="/app/uploads" className="btn">Upload returns</Link>
      </header>
      <Flash params={await searchParams} />
      <AskBar />
      {checklist}
      {store}
      {d.totals.unclassified > 0 && <Notice tone="warn">{d.totals.unclassified} records have no category yet. Open the upload and run the analysis again.</Notice>}
      <Stats items={[
        { label: "Return records", value: num(d.totals.incidents), href: "/app/incidents" },
        { label: "Refunds", value: money(d.totals.refunds), note: "Paid back on these returns" },
        { label: "Return rate", value: rate == null ? "–" : `${num(rate, 1)}%`, note: rateNote },
        { label: "Needs you", value: num(d.totals.review + d.drafts_pending), href: "/app/incidents?view=review", note: `${num(d.totals.review)} to review · ${num(d.drafts_pending)} ${d.drafts_pending === 1 ? "draft" : "drafts"} to approve` },
      ]} />

      <div className="grid grid-cols-1 gap-x-5 lg:grid-cols-5">
        <div className="lg:col-span-3"><Panel title="Why orders came back"><CauseBreakdown causes={causes} total={d.totals.incidents} /></Panel></div>
        <div className="lg:col-span-2">
          <Panel title="Returns by month">
            <Columns name="Returns" data={d.months.map((m) => ({ label: monthLabel(m.month), value: m.count }))} />
            {!d.orders && <p className="mt-3 text-xs text-muted">Counts, not rates. <Link href="/app/uploads" className="link">Add an orders file</Link> to see the return rate.</p>}
          </Panel>
        </div>
      </div>

      <Panel title="Check these first" flush action={<Link href="/app/findings" className="link text-sm">All findings ({d.findings_open})</Link>}>
        {findings.length ? (
          <ul>
            {findings.map((f) => (
              <li key={f.id} className="border-b border-line/70 last:border-0">
                <Link href={`/app/findings/${f.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm transition-colors hover:bg-raised/60">
                  <span className="w-20 shrink-0"><Severity level={f.severity} /></span>
                  <span className="min-w-0 flex-1">{f.title}{f.status === "investigating" && <span className="text-accent"> · investigating</span>}</span>
                  {cost.get(f.id) ? <span className="tnum text-muted">{money(cost.get(f.id))}/mo</span> : f.metrics?.refunds != null && <span className="tnum text-muted">{money(f.metrics.refunds)}</span>}
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="p-5 text-sm text-muted">No repeating pattern has enough records behind it yet.</p>}
      </Panel>

      <Panel title="Most returned products" flush action={<Link href="/app/scorecards" className="link text-sm">Scorecards</Link>}>
        {d.skus.length ? (
          <Table head={["Product", "Returns", "Refunds"]} align={["left", "right", "right"]}>
            {d.skus.map((s, i) => (
              <tr key={s.sku}>
                <td className="td">
                  <Link href={`/app/incidents?sku=${encodeURIComponent(s.sku)}`} className="flex items-center gap-3 transition-colors hover:text-accent">
                    <Initials text={s.product ?? s.sku} i={i} />
                    <span className="min-w-0">{s.product ?? s.sku}<span className="ml-2 font-mono text-xs text-muted">{s.sku}</span></span>
                  </Link>
                </td>
                <td className="td text-right">{num(s.count)}</td>
                <td className={`td text-right ${Number(s.refunds) === maxRefund ? "font-semibold text-ink" : ""}`}>{money(s.refunds)}</td>
              </tr>
            ))}
          </Table>
        ) : <p className="p-5 text-sm text-muted">Your files have no SKU column.</p>}
      </Panel>
    </>
  );
}

type StoreProfit = { totals: Record<string, number>; fixed_costs: number; has_sales: boolean; products: { sku: string; name: string | null; profit: number }[] };
type StorePlan = { items: { status: string; name: string }[]; seasonal: { event: string; name: string; order_by: string }[] };
type StoreCod = { queue: { score: number }[]; cash: { amount: number }[] };

/** One line of store health above the returns analysis: profit, stock, COD and the next seasonal order. */
function StoreStrip({ profit, plan, cod }: { profit: StoreProfit | null; plan: StorePlan | null; cod: StoreCod | null }) {
  if (!profit?.has_sales) return null;
  const t = profit.totals;
  const urgent = (plan?.items ?? []).filter((i) => i.status === "order now");
  const risky = (cod?.queue ?? []).filter((q) => q.score >= 30).length;
  const owed = (cod?.cash ?? []).reduce((s, c) => s + Number(c.amount), 0);
  const next = plan?.seasonal?.[0];
  const loser = profit.products.find((p) => p.profit < 0);
  return (
    <section className="mb-8">
      <div className="mb-3 flex items-baseline justify-between gap-3"><h2 className="text-sm font-semibold">Store</h2><Link href="/app/profit" className="link text-xs">Profit report →</Link></div>
      <Stats items={[
        { label: "Gross profit", value: money(t.gross_profit), note: `${money(t.revenue)} revenue · ${t.revenue ? ((t.gross_profit / t.revenue) * 100).toFixed(1) : 0}% margin`, href: "/app/profit" },
        { label: "Lost to returns and refusals", value: money(t.refunds + t.return_cost + t.refused_shipping), note: `${money(t.refunds)} refunds + ${money(t.return_cost)} return costs + ${money(t.refused_shipping)} on ${num(t.refused)} refused parcels` },
        { label: "Restock now", value: num(urgent.length), note: urgent.length ? urgent.map((u) => u.name).slice(0, 2).join(", ") : "Stock covers lead times", href: "/app/stock" },
        { label: "COD cash with couriers", value: money(owed), note: `${num(risky)} pending parcels likely to be refused`, href: "/app/cod" },
      ]} />
      <Panel title="Where the money goes" action={<Link href="/app/simulator" className="link text-sm">Try changes in What if</Link>}><MoneyWaterfall t={t} /></Panel>
      {(next || loser) && (
        <ul className="space-y-1.5 text-sm text-muted">
          {next && <li>Seasonal: order extra <Link href="/app/stock" className="link">{next.name}</Link> by {day(next.order_by)} for {next.event}.</li>}
          {loser && <li>Margin: <Link href={`/app/products/${encodeURIComponent(loser.sku)}`} className="link">{loser.name ?? loser.sku}</Link> loses money after delivery, fees and returns.</li>}
        </ul>
      )}
    </section>
  );
}

/** What is left to set up. Disappears once everything is done. */
function SetupChecklist({ steps }: { steps: { done: boolean; label: string; href: string }[] }) {
  const done = steps.filter((x) => x.done).length;
  if (done === steps.length) return null;
  return (
    <Panel title={`Finish setting up: ${done} of ${steps.length} done`}>
      <ol className="grid gap-1.5 text-sm sm:grid-cols-2">
        {steps.map((x) => (
          <li key={x.label} className="flex items-start gap-2">
            <span aria-hidden className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border text-[10px] ${x.done ? "border-accent bg-accent text-canvas" : "border-line-strong"}`}>{x.done ? "✓" : ""}</span>
            {x.done ? <span className="text-muted line-through decoration-line-strong">{x.label}</span>
              : <Link href={x.href} className="link">{x.label}</Link>}
            <span className="sr-only">{x.done ? "(done)" : "(to do)"}</span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
