import Link from "next/link";
import { CauseBreakdown } from "@/components/causes";
import { CauseMap } from "@/components/cause-map";
import { AskBar } from "@/components/ask-bar";
import { Trend } from "@/components/trend";
import { MoneyWaterfall } from "@/components/waterfall";
import { Empty, Flash, Notice, Panel, Severity, Stats } from "@/components/ui";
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
const TILE = ["#241f5c:#c2bbff", "#3d2412:#ffad73", "#0f3742:#67e3f5", "#43141f:#ff8aa0", "#3a2b0b:#ffd27a", "#33174a:#e1b4ff"];

function Initials({ text, i }: { text: string; i: number }) {
  const [bg, fg] = TILE[i % TILE.length].split(":");
  return <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] text-[10px] font-bold" style={{ background: bg, color: fg }}>{text.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase()}</span>;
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
  const profitInfo = profitData as StoreProfit | null;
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
        <h1 className="display mb-8 text-[34px] font-semibold">Dashboard</h1>
        <Flash params={await searchParams} />
        {checklist}
        <StoreStats profit={profitInfo} plan={planData as StorePlan | null} cod={codData as StoreCod | null} />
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

  const waterfall = profitInfo?.has_sales ? <MoneyWaterfall t={profitInfo.totals} /> : null;
  const notes = profitInfo ? storeNotes(profitInfo, planData as StorePlan | null) : null;

  return (
    <>
      <header className="mb-8 flex flex-wrap items-end justify-between gap-5">
        <h1 className="display max-w-3xl text-[34px] leading-[1.12] font-semibold sm:text-[40px]">
          {num(d.totals.incidents)} returns, <span className="text-danger">{money(d.totals.refunds)}</span> refunded.{" "}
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
      <StoreStats profit={profitInfo} plan={planData as StorePlan | null} cod={codData as StoreCod | null} />

      <div className="bento grid grid-cols-1 gap-5 lg:grid-cols-12">
        {waterfall && (
          <Panel title="Where the money goes" note="From sales down to what you keep" className="mb-0 lg:col-span-7" action={<Link href="/app/simulator" className="link">Try a change</Link>}>
            {waterfall}
          </Panel>
        )}
        <Panel title="Returns by month" note={d.orders ? "Hover a month for its refunds" : "Counts, not rates"} className={`mb-0 ${waterfall ? "lg:col-span-5" : "lg:col-span-12"}`}>
          <Trend name="Returns" data={d.months.map((m) => ({ label: monthLabel(m.month), value: m.count, extra: `${money(m.refunds)} refunded` }))} height={waterfall ? 250 : 220} />
          {!d.orders && <p className="mt-3 text-xs text-muted"><Link href="/app/uploads" className="link">Add an orders file</Link> to see the return rate.</p>}
        </Panel>
      </div>
      {notes}

      {d.totals.unclassified > 0 && <Notice tone="warn">{d.totals.unclassified} records have no category yet. Open the upload and run the analysis again.</Notice>}
      <Stats items={[
        { label: "Return records", value: num(d.totals.incidents), href: "/app/incidents", tone: "accent" },
        { label: "Refunds", value: money(d.totals.refunds), note: "Paid back on these returns", tone: "danger" },
        { label: "Return rate", value: rate == null ? "–" : `${num(rate, 1)}%`, note: rateNote, tone: "warn" },
        { label: "Needs you", value: num(d.totals.review + d.drafts_pending), href: "/app/incidents?view=review", note: `${num(d.totals.review)} to review · ${num(d.drafts_pending)} ${d.drafts_pending === 1 ? "draft" : "drafts"} to approve`, tone: d.totals.review + d.drafts_pending ? "warn" : "ok" },
      ]} />

      <div className="bento grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Panel title="Why orders came back" note="Each tile is one cause, sized by how many returns it explains" className="mb-0 lg:col-span-7">
          <CauseMap causes={causes} total={d.totals.incidents} />
          <div className="mt-5"><CauseBreakdown causes={causes} total={d.totals.incidents} bar={false} /></div>
        </Panel>
        <div className="flex flex-col gap-5 lg:col-span-5">
        <Panel title="Check these first" note="Ranked by what they cost you each month" flush className="mb-0" action={<Link href="/app/findings" className="link">All {d.findings_open}</Link>}>
          {findings.length ? (
            <ol className="px-3 pb-3">
              {findings.map((f, i) => (
                <li key={f.id}>
                  <Link href={`/app/findings/${f.id}`} className="group flex items-start gap-3 rounded-2xl px-3 py-3 transition-colors hover:bg-white/[.035]">
                    <span className="num mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-raised text-xs text-muted group-hover:bg-accent/20 group-hover:text-accent-strong">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm leading-snug">{f.title}</span>
                      <span className="mt-1.5 flex items-center gap-3"><Severity level={f.severity} />{f.status === "investigating" && <span className="text-xs text-accent">Investigating</span>}</span>
                    </span>
                    {cost.get(f.id) ? <span className="num shrink-0 text-sm text-danger">{money(cost.get(f.id))}<span className="font-sans text-xs text-muted">/mo</span></span>
                      : f.metrics?.refunds != null && <span className="num shrink-0 text-sm text-muted">{money(f.metrics.refunds)}</span>}
                  </Link>
                </li>
              ))}
            </ol>
          ) : <p className="px-6 pb-6 text-sm text-muted">No repeating pattern has enough records behind it yet.</p>}
        </Panel>
          <Panel title="Most returned products" note="Refunds per product" flush className="mb-0" action={<Link href="/app/scorecards" className="link">Scorecards</Link>}>
            {d.skus.length ? (
              <ul className="px-3 pb-3">
                {d.skus.slice(0, 6).map((s, i) => (
                  <li key={s.sku}>
                    <Link href={`/app/incidents?sku=${encodeURIComponent(s.sku)}`} className="group flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors hover:bg-white/[.035]">
                      <Initials text={s.product ?? s.sku} i={i} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="truncate text-sm">{s.product ?? s.sku}</span>
                          <span className={`num shrink-0 text-sm ${Number(s.refunds) === maxRefund ? "text-danger" : ""}`}>{money(s.refunds)}</span>
                        </span>
                        <span className="mt-1.5 flex items-center gap-3">
                          <span className="h-1 flex-1 overflow-hidden rounded-full bg-well"><span className="grow-x block h-full rounded-full bg-[linear-gradient(90deg,#6c5cff,#ff5f7e)]" style={{ width: `${maxRefund ? (Number(s.refunds) / maxRefund) * 100 : 0}%`, ["--i" as string]: i }} /></span>
                          <span className="num shrink-0 text-xs text-muted">{num(s.count)} returns</span>
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="px-6 pb-6 text-sm text-muted">Your files have no SKU column.</p>}
          </Panel>
        </div>
      </div>
    </>
  );
}

type StoreProfit = { totals: Record<string, number>; fixed_costs: number; has_sales: boolean; products: { sku: string; name: string | null; profit: number }[] };
type StorePlan = { items: { status: string; name: string }[]; seasonal: { event: string; name: string; order_by: string }[] };
type StoreCod = { queue: { score: number }[]; cash: { amount: number }[] };

/** Store health above the returns analysis: profit, losses, stock and COD cash as four tiles. */
function StoreStats({ profit, plan, cod }: { profit: StoreProfit | null; plan: StorePlan | null; cod: StoreCod | null }) {
  if (!profit?.has_sales) return null;
  const t = profit.totals;
  const urgent = (plan?.items ?? []).filter((i) => i.status === "order now");
  const risky = (cod?.queue ?? []).filter((q) => q.score >= 30).length;
  const owed = (cod?.cash ?? []).reduce((s, c) => s + Number(c.amount), 0);
  return (
    <Stats items={[
      { label: "Gross profit", value: money(t.gross_profit), note: `${money(t.revenue)} revenue · ${t.revenue ? ((t.gross_profit / t.revenue) * 100).toFixed(1) : 0}% margin`, href: "/app/profit", tone: "ok" },
      { label: "Lost to returns and refusals", value: money(t.refunds + t.return_cost + t.refused_shipping), note: `${money(t.refunds)} refunds, ${money(t.return_cost)} handling, ${money(t.refused_shipping)} on ${num(t.refused)} refused parcels`, tone: "danger" },
      { label: "Restock now", value: num(urgent.length), note: urgent.length ? urgent.map((u) => u.name).slice(0, 2).join(", ") : "Stock covers lead times", href: "/app/stock", tone: urgent.length ? "warn" : "ok" },
      { label: "COD cash with couriers", value: money(owed), note: `${num(risky)} pending parcels likely to be refused`, href: "/app/cod", tone: "accent" },
    ]} />
  );
}

/** The seasonal order and the product that loses money, as two short lines under the charts. */
function storeNotes(profit: StoreProfit, plan: StorePlan | null) {
  const next = plan?.seasonal?.[0];
  const loser = profit.products.find((p) => p.profit < 0);
  if (!next && !loser) return null;
  return (
    <ul className="mt-4 mb-6 flex flex-wrap gap-2 text-sm">
      {next && <li className="rounded-full border border-line bg-surface px-3.5 py-1.5 text-muted"><span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-warn align-middle" />Order extra <Link href="/app/stock" className="link">{next.name}</Link> by {day(next.order_by)} for {next.event}</li>}
      {loser && <li className="rounded-full border border-line bg-surface px-3.5 py-1.5 text-muted"><span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-danger align-middle" /><Link href={`/app/products/${encodeURIComponent(loser.sku)}`} className="link">{loser.name ?? loser.sku}</Link> loses money after delivery, fees and returns</li>}
    </ul>
  );
}

/** What is left to set up, with a progress ring. Disappears once everything is done. */
function SetupChecklist({ steps }: { steps: { done: boolean; label: string; href: string }[] }) {
  const done = steps.filter((x) => x.done).length;
  if (done === steps.length) return null;
  const C = 2 * Math.PI * 22;
  return (
    <section className="panel glow mb-5 flex flex-col gap-5 p-6 sm:flex-row sm:items-center">
      <div className="flex items-center gap-4 sm:w-56 sm:shrink-0">
        <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden className="-rotate-90">
          <circle cx="28" cy="28" r="22" fill="none" stroke="var(--color-line-strong)" strokeWidth="6" />
          <circle cx="28" cy="28" r="22" fill="none" stroke="url(#setup-ring)" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${(done / steps.length) * C} ${C}`} />
          <defs><linearGradient id="setup-ring"><stop offset="0" stopColor="#22d3ee" /><stop offset="1" stopColor="#8f82ff" /></linearGradient></defs>
        </svg>
        <div>
          <h2 className="text-[15px] font-semibold">Finish setting up</h2>
          <p className="num mt-0.5 text-sm text-muted">{done} of {steps.length} done</p>
        </div>
      </div>
      <ol className="grid flex-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {steps.map((x) => (
          <li key={x.label} className="flex items-start gap-2.5">
            <span aria-hidden className={`mt-0.5 grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full text-[10px] font-bold ${x.done ? "bg-ok text-canvas" : "border border-line-strong"}`}>{x.done ? "✓" : ""}</span>
            {x.done ? <span className="text-muted line-through decoration-line-strong">{x.label}</span>
              : <Link href={x.href} className="link font-medium">{x.label}</Link>}
            <span className="sr-only">{x.done ? "(done)" : "(to do)"}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
