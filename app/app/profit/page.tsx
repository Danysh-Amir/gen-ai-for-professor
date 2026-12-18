import Link from "next/link";
import { loadDemoStore } from "@/app/app/store-actions";
import { Trend } from "@/components/trend";
import { MoneyWaterfall } from "@/components/waterfall";
import { Empty, Flash, Initials, Meter, Notice, PageHeader, Panel, Pill, Stats, Table } from "@/components/ui";
import { money, monthLabel, num } from "@/lib/format";
import { requireUser } from "@/lib/session";

export type ProfitRow = {
  sku: string; name: string | null; category: string | null; units: number; orders: number; revenue: number; cogs: number;
  shipping: number; packaging: number; fees: number; returns: number; refunds: number; return_cost: number; refused: number;
  refused_shipping: number; profit: number; margin_pct: number | null; unit_cost: number | null;
};
type Report = {
  totals: Record<string, number>; fixed_costs: number; products: ProfitRow[];
  months: { month: string; revenue: number; contribution: number }[]; has_costs: boolean; has_sales: boolean;
};

const RANGES = [
  { key: "30", label: "30 days" },
  { key: "90", label: "90 days" },
  { key: "365", label: "12 months" },
  { key: "all", label: "All time" },
];

export default async function Profit({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const range = RANGES.some((r) => r.key === params.range) ? params.range! : "all";
  const { supabase, profile } = await requireUser();
  const { data: last } = await supabase.from("orders").select("order_date").eq("user_id", profile.id).not("order_date", "is", null).order("order_date", { ascending: false }).limit(1).maybeSingle();
  const end = last?.order_date ? new Date(last.order_date) : new Date();
  const from = range === "all" ? null : new Date(end.getTime() - Number(range) * 86400000).toISOString().slice(0, 10);
  const { data } = await supabase.rpc("profit_report", { p_from: from, p_to: null });
  const r = data as Report | null;

  if (!r || !r.has_sales) {
    return (
      <>
        <PageHeader eyebrow="Overview" title="Profit" description="What you sell, what it costs you, and what is left after returns." />
        <Flash params={params} />
        <Empty title="No sales yet" body="Add products with their costs, then record sales by hand or upload an orders file. Or load a demo store to see how the numbers come together." href="/app/products/new" cta="Add a product" />
        <form action={loadDemoStore} className="text-center"><button className="btn-quiet">Load the demo store</button></form>
      </>
    );
  }

  const t = r.totals;
  const net = t.gross_profit - (r.fixed_costs ?? 0);
  const leak = t.refunds + t.return_cost + t.refused_shipping;
  const margin = t.revenue > 0 ? (t.gross_profit / t.revenue) * 100 : 0;
  const losers = r.products.filter((p) => p.profit < 0);
  const waterfall = [
    { label: "Revenue", value: t.revenue, sign: 1 },
    { label: "Product cost", value: t.cogs, sign: -1 },
    { label: "Delivery", value: t.shipping - t.refused_shipping, sign: -1 },
    { label: "Refused parcels", value: t.refused_shipping, sign: -1 },
    { label: "Packaging", value: t.packaging, sign: -1 },
    { label: "Platform and COD fees", value: t.fees, sign: -1 },
    { label: "Refunds", value: t.refunds, sign: -1 },
    { label: "Return handling and write-offs", value: t.return_cost, sign: -1 },
  ];

  return (
    <>
      <PageHeader eyebrow="Overview" title="Profit" description="Every sale with its product cost, delivery, fees and returns taken off, so you see what each product really earns.">
        <div className="inline-flex flex-wrap gap-1 rounded-[14px] border border-line bg-surface p-1">
          {RANGES.map((x) => <Link key={x.key} href={`/app/profit?range=${x.key}`} className={x.key === range ? "tab-active" : "tab"}>{x.label}</Link>)}
        </div>
      </PageHeader>
      <Flash params={params} />
      {!r.has_costs && <Notice tone="warn">No product costs yet, so profit equals revenue minus delivery and returns. <Link href="/app/products" className="underline">Add unit costs</Link> for real margins.</Notice>}

      <Stats items={[
        { label: "Revenue", value: money(t.revenue), note: `${num(t.orders)} orders · ${num(t.units)} units delivered`, tone: "accent" },
        { label: "Gross profit", value: money(t.gross_profit), note: `${margin.toFixed(1)}% margin after returns`, tone: "ok" },
        { label: "Net after fixed costs", value: money(net), note: `${money(r.fixed_costs)} rent, staff and ads`, tone: net >= 0 ? "ok" : "danger" },
        { label: "Lost to returns and refusals", tone: "danger", value: money(leak), note: `${num(t.returns)} returns · ${num(t.refused)} refused${t.unlinked_returns ? ` · ${num(t.unlinked_returns)} returns have no product code` : ""}`, href: "/app/findings" },
      ]} />

      <div className="bento grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Panel title="Where the money goes" note="From sales down to what you keep" className="mb-0 lg:col-span-6"><MoneyWaterfall t={t} /></Panel>
        <Panel title="Contribution by month" note="Revenue minus product, delivery and fees. Hover a month." className="mb-0 lg:col-span-6">
          <Trend name="Contribution" unit="money" height={280} data={r.months.map((m) => ({ label: monthLabel(m.month).replace(/ 20(\d\d)/, " ’$1"), value: Math.round(m.contribution), extra: `${money(m.revenue)} revenue` }))} />
        </Panel>
      </div>

      {losers.length > 0 && (
        <div className="mt-5"><Notice tone="danger">
          <b className="font-semibold">{losers.map((l) => l.name ?? l.sku).join(", ")}</b> {losers.length === 1 ? "loses" : "lose"} money once delivery, fees and returns are counted. Raise the price, cut the cost, or stop selling {losers.length === 1 ? "it" : "them"}.
        </Notice></div>
      )}

      <Panel title="Profit by product" note="Best earner first; red rows lose money" flush className={losers.length ? "" : "mt-5"} action={<Link href="/app/costs" className="link">Cost assumptions</Link>}>
        <Table head={["Product", "Units", "Revenue", "Costs", "Returns cost", "Profit", "Margin"]} align={["left", "right", "right", "right", "right", "right", "right"]}>
          {[...r.products].sort((a, b) => b.profit - a.profit).map((p, i) => {
            const costs = p.cogs + p.shipping + p.packaging + p.fees;
            const maxProfit = Math.max(...r.products.map((x) => x.profit));
            return (
              <tr key={p.sku}>
                <td className="td pl-6"><Link href={`/app/products/${encodeURIComponent(p.sku)}`} className="flex items-center gap-3 hover:text-accent"><Initials text={p.name ?? p.sku} /><span><span className="font-medium">{p.name ?? p.sku}</span><span className="block font-mono text-xs text-muted">{p.sku}</span></span></Link></td>
                <td className="td tnum text-right">{num(p.units)}</td>
                <td className="td tnum text-right">{money(p.revenue)}</td>
                <td className="td tnum text-right text-muted">{money(costs)}</td>
                <td className="td tnum text-right">{money(p.refunds + p.return_cost)}<div className="text-xs text-muted">{p.returns} returns · {p.refused} refused</div></td>
                <td className={`td tnum text-right font-semibold ${p.profit < 0 ? "text-danger" : "text-ok"}`}>{money(p.profit)}<div className="ml-auto mt-1.5 w-24">{p.profit > 0 && <Meter value={p.profit} max={maxProfit} tone="ok" i={i} />}</div></td>
                <td className="td pr-6 text-right">{p.margin_pct == null ? "–" : <Pill tone={p.margin_pct < 0 ? "danger" : p.margin_pct < 15 ? "warn" : "ok"}>{p.margin_pct}%</Pill>}</td>
              </tr>
            );
          })}
        </Table>
      </Panel>
    </>
  );
}
