import Link from "next/link";
import { loadDemoStore } from "@/app/app/store-actions";
import { Columns } from "@/components/charts";
import { Empty, Flash, PageHeader, Panel, Stats, Table } from "@/components/ui";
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
        <div className="flex flex-wrap gap-1">
          {RANGES.map((x) => <Link key={x.key} href={`/app/profit?range=${x.key}`} className={x.key === range ? "tab-active" : "tab"}>{x.label}</Link>)}
        </div>
      </PageHeader>
      <Flash params={params} />
      {!r.has_costs && <p className="mb-4 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">No product costs yet, so profit equals revenue minus delivery and returns. <Link href="/app/products" className="underline">Add unit costs</Link> for real margins.</p>}

      <Stats items={[
        { label: "Revenue", value: money(t.revenue), note: `${num(t.orders)} orders · ${num(t.units)} units delivered` },
        { label: "Gross profit", value: money(t.gross_profit), note: `${margin.toFixed(1)}% margin after returns` },
        { label: "Net after fixed costs", value: money(net), note: `${money(r.fixed_costs)} rent, staff and ads` },
        { label: "Lost to returns and refusals", value: money(leak), note: `${num(t.returns)} returns · ${num(t.refused)} refused${t.unlinked_returns ? ` · ${num(t.unlinked_returns)} returns have no product code` : ""}`, href: "/app/findings" },
      ]} />

      <div className="grid gap-5 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <Panel title="Where the money goes">
            <ul className="space-y-2.5 text-sm">
              {waterfall.map((w) => {
                const share = t.revenue > 0 ? Math.min(100, (w.value / t.revenue) * 100) : 0;
                return (
                  <li key={w.label}>
                    <div className="flex justify-between gap-3">
                      <span className={w.sign > 0 ? "font-medium" : "text-muted"}>{w.label}</span>
                      <span className="tnum">{w.sign < 0 ? "−" : ""}{money(w.value)}</span>
                    </div>
                    <div className="mt-1 h-1 rounded-full bg-line-strong"><div className={`h-full rounded-full ${w.sign > 0 ? "bg-accent" : w.label.match(/Refund|Return|Refused/) ? "bg-danger" : "bg-muted/60"}`} style={{ width: `${share}%` }} /></div>
                  </li>
                );
              })}
              <li className="flex justify-between border-t border-line pt-2.5 font-semibold"><span>Gross profit</span><span className="tnum">{money(t.gross_profit)}</span></li>
            </ul>
          </Panel>
        </div>
        <div className="lg:col-span-3">
          <Panel title="Contribution by month" action={<span className="text-xs text-muted">revenue minus product, delivery and fees</span>}>
            <Columns name="Contribution" highlightMax={false} data={r.months.map((m) => ({ label: monthLabel(m.month).replace(/ 20(\d\d)/, " ’$1"), value: Math.round(m.contribution) }))} />
          </Panel>
        </div>
      </div>

      {losers.length > 0 && (
        <p className="mb-5 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">
          {losers.map((l) => l.name ?? l.sku).join(", ")} {losers.length === 1 ? "loses" : "lose"} money once delivery, fees and returns are counted. Raise the price, cut the cost, or stop selling {losers.length === 1 ? "it" : "them"}.
        </p>
      )}

      <Panel title="Profit by product" flush action={<Link href="/app/costs" className="link text-xs">Cost assumptions →</Link>}>
        <Table head={["Product", "Units", "Revenue", "Costs", "Returns cost", "Profit", "Margin"]} align={["left", "right", "right", "right", "right", "right", "right"]}>
          {r.products.map((p) => {
            const costs = p.cogs + p.shipping + p.packaging + p.fees;
            return (
              <tr key={p.sku}>
                <td className="td"><Link href={`/app/products/${encodeURIComponent(p.sku)}`} className="link font-medium">{p.name ?? p.sku}</Link><div className="text-xs text-muted">{p.sku}</div></td>
                <td className="td tnum text-right">{num(p.units)}</td>
                <td className="td tnum text-right">{money(p.revenue)}</td>
                <td className="td tnum text-right text-muted">{money(costs)}</td>
                <td className="td tnum text-right">{money(p.refunds + p.return_cost)}<div className="text-xs text-muted">{p.returns} returns · {p.refused} refused</div></td>
                <td className={`td tnum text-right font-semibold ${p.profit < 0 ? "text-danger" : ""}`}>{money(p.profit)}</td>
                <td className={`td tnum text-right ${p.margin_pct != null && p.margin_pct < 15 ? "text-danger" : "text-muted"}`}>{p.margin_pct == null ? "–" : `${p.margin_pct}%`}</td>
              </tr>
            );
          })}
        </Table>
      </Panel>
    </>
  );
}
