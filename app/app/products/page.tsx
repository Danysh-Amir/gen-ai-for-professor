import Link from "next/link";
import { Empty, Flash, Initials, PageHeader, Panel, Pill, Stats, Table } from "@/components/ui";
import { money, num } from "@/lib/format";
import { requireUser } from "@/lib/session";

type Item = { sku: string; on_hand: number; daily: number; days_cover: number | null; status: string };
type Row = { sku: string; profit: number; margin_pct: number | null; units: number; returns: number; orders: number };

export default async function Products({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const { supabase, profile } = await requireUser();
  const [{ data: products }, { data: plan }, { data: report }] = await Promise.all([
    supabase.from("products").select("*").eq("user_id", profile.id).order("name"),
    supabase.rpc("stock_plan"),
    supabase.rpc("profit_report", { p_from: null, p_to: null }),
  ]);
  const stock = new Map(((plan as { items: Item[] } | null)?.items ?? []).map((i) => [i.sku, i]));
  const perf = new Map(((report as { products: Row[] } | null)?.products ?? []).map((p) => [p.sku, p]));

  return (
    <>
      <PageHeader eyebrow="Products" title="Products" description="Your catalogue with prices, costs and the margin each product actually makes after delivery, fees and returns.">
        <Link href="/app/products/new" className="btn">Add a product</Link>
      </PageHeader>
      <Flash params={params} />
      {!products?.length ? (
        <Empty title="No products yet" body="Add each product with its price and what it costs you. Profit, stock and restock suggestions all start here." href="/app/products/new" cta="Add a product" />
      ) : (
        <>
        <Stats items={(() => {
          const rows = products.map((p) => perf.get(p.sku)).filter(Boolean) as Row[];
          const withMargin = rows.filter((r) => r.margin_pct != null);
          const best = [...withMargin].sort((a, b) => (b.margin_pct ?? 0) - (a.margin_pct ?? 0))[0];
          const worst = [...withMargin].sort((a, b) => (a.margin_pct ?? 0) - (b.margin_pct ?? 0))[0];
          const name = (sku?: string) => products.find((p) => p.sku === sku)?.name ?? sku ?? "";
          const losing = withMargin.filter((r) => (r.margin_pct ?? 0) < 0).length;
          return [
            { label: "Products", value: num(products.length), note: `${num(rows.reduce((s, r) => s + r.units, 0))} units sold`, tone: "accent" as const },
            { label: "Best real margin", value: best ? `${best.margin_pct}%` : "–", note: name(best?.sku), tone: "ok" as const },
            { label: "Weakest real margin", value: worst ? `${worst.margin_pct}%` : "–", note: name(worst?.sku), tone: (worst?.margin_pct ?? 0) < 0 ? "danger" as const : "warn" as const },
            { label: "Losing money", value: num(losing), note: losing ? "after delivery, fees and returns" : "Every product earns something", tone: losing ? "danger" as const : "ok" as const },
          ];
        })()} />
        <Panel title="Catalogue" note="The grey bar is the margin on paper; the coloured bar is what's really left" flush>
          <Table head={["Product", "Vendor", "Price", "Unit cost", "Margin on paper", "Real margin", "In stock", "Return rate"]} align={["left", "left", "right", "right", "right", "right", "right", "right"]}>
            {products.map((p) => {
              const s = stock.get(p.sku);
              const f = perf.get(p.sku);
              const paper = p.price > 0 ? ((p.price - p.unit_cost) / p.price) * 100 : null;
              const rate = f && f.orders > 0 ? (f.returns / f.orders) * 100 : null;
              return (
                <tr key={p.sku}>
                  <td className="td pl-6"><Link href={`/app/products/${encodeURIComponent(p.sku)}`} className="flex items-center gap-3 hover:text-accent"><Initials text={p.name} /><span><span className="font-medium">{p.name}</span><span className="block text-xs text-muted">{p.sku}{p.category ? ` · ${p.category}` : ""}{p.is_demo ? " · demo" : ""}</span></span></Link></td>
                  <td className="td text-sm">{p.vendor_ref ? <Link href={`/app/partners/vendor/${encodeURIComponent(p.vendor_ref)}`} className="link">{p.vendor_ref}</Link> : "–"}</td>
                  <td className="td tnum text-right">{money(p.price)}</td>
                  <td className="td tnum text-right text-muted">{money(p.unit_cost)}</td>
                  <td className="td tnum text-right text-muted">{paper == null ? "–" : `${paper.toFixed(0)}%`}</td>
                  <td className="td text-right">
                    {f?.margin_pct == null ? "–" : <Pill tone={f.margin_pct < 0 ? "danger" : f.margin_pct < 15 ? "warn" : "ok"}>{f.margin_pct}%</Pill>}
                    {paper != null && f?.margin_pct != null && (
                      <span className="mt-2 ml-auto block w-28 space-y-1" aria-hidden>
                        <span className="block h-1 overflow-hidden rounded-full bg-well"><span className="block h-full rounded-full bg-line-strong" style={{ width: `${Math.max(0, Math.min(100, paper))}%` }} /></span>
                        <span className="block h-1 overflow-hidden rounded-full bg-well"><span className={`grow-x block h-full rounded-full ${f.margin_pct < 0 ? "bg-danger" : f.margin_pct < 15 ? "bg-warn" : "bg-ok"}`} style={{ width: `${Math.max(3, Math.min(100, Math.abs(f.margin_pct)))}%` }} /></span>
                      </span>
                    )}
                  </td>
                  <td className={`td tnum text-right ${s?.status === "order now" ? "text-danger" : s?.status === "order soon" ? "text-warn" : ""}`}>{s ? num(s.on_hand) : "–"}{s?.days_cover != null && <div className="text-xs text-muted">{s.days_cover} days</div>}</td>
                  <td className="td tnum text-right">{rate == null ? "–" : `${rate.toFixed(1)}%`}</td>
                </tr>
              );
            })}
          </Table>
        </Panel>
        </>
      )}
      <p className="text-xs text-muted">Margin on paper is price minus unit cost. Real margin also takes off delivery, packaging, fees, refunds, refused parcels and return handling. Return rate here is units returned divided by units sold for that product code, so it works even when returns and orders use different order numbers; the dashboard's store-wide rate counts orders and needs the two files to match.</p>
    </>
  );
}
