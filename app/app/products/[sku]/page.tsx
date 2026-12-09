import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteProduct, recordStock } from "@/app/app/store-actions";
import { Columns } from "@/components/charts";
import { ProductForm } from "@/components/product-form";
import { Field } from "@/components/store";
import { Badge, Flash, PageHeader, Panel, Stats, Table } from "@/components/ui";
import { CATEGORIES, causeColor, money, monthLabel, num } from "@/lib/format";
import { requireUser } from "@/lib/session";

type Hub = {
  product: { sku: string; name: string; category: string | null; vendor_ref: string | null; unit_cost: number; price: number; packaging_cost: number; lead_time_days: number; safety_days: number } | null;
  stock: { on_hand: number; received: number; sold: number; back_in: number } | null;
  totals: { orders: number; units: number; revenue: number; costs: number; refused: number; pending: number };
  returns: { count: number; refunds: number; cost: number };
  causes: { category: string; n: number }[];
  months: { month: string; units: number; revenue: number }[];
  related: { ref: string; orders: number; refused_pct: number }[];
};

export default async function ProductHub({ params, searchParams }: { params: Promise<{ sku: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const sku = decodeURIComponent((await params).sku);
  const { supabase, profile } = await requireUser();
  const [{ data }, { data: vendorRows }, { data: moves }] = await Promise.all([
    supabase.rpc("hub", { p_type: "sku", p_ref: sku }),
    supabase.from("products").select("vendor_ref").eq("user_id", profile.id).not("vendor_ref", "is", null),
    supabase.from("stock_movements").select("id, quantity, kind, note, moved_at").eq("user_id", profile.id).eq("sku", sku).order("moved_at", { ascending: false }).limit(8),
  ]);
  const h = data as Hub | null;
  if (!h || (!h.product && h.totals.orders === 0 && h.returns.count === 0)) notFound();
  const p = h.product;
  const profit = h.totals.revenue - h.totals.costs - h.returns.refunds - h.returns.cost;
  const vendors = [...new Set((vendorRows ?? []).map((v) => v.vendor_ref as string))].sort();
  const back = `/app/products/${encodeURIComponent(sku)}`;

  return (
    <>
      <PageHeader eyebrow={p?.category ?? "Product"} title={p?.name ?? sku} description={`${sku}${p?.vendor_ref ? ` · supplied by ${p.vendor_ref}` : ""}`}>
        <Link href={`/app/sales/new?sku=${encodeURIComponent(sku)}`} className="btn-quiet">Record a sale</Link>
        {p?.vendor_ref && <Link href={`/app/partners/vendor/${encodeURIComponent(p.vendor_ref)}`} className="btn-quiet">Vendor</Link>}
      </PageHeader>
      <Flash params={await searchParams} />
      {!p && <p className="mb-4 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">This SKU has sales or returns but is not in your catalogue, so its costs are unknown. Add it below.</p>}
      <Stats items={[
        { label: "Revenue", value: money(h.totals.revenue), note: `${num(h.totals.units)} units delivered` },
        { label: "Profit after returns", value: money(profit), note: h.totals.revenue > 0 ? `${((profit / h.totals.revenue) * 100).toFixed(1)}% margin` : undefined },
        { label: "Returns", value: num(h.returns.count), note: `${money(h.returns.refunds + h.returns.cost)} refunds and handling` },
        { label: "In stock", value: h.stock ? num(h.stock.on_hand) : "–", note: h.stock ? `${num(h.stock.received)} received · ${num(h.stock.sold)} sent out` : undefined, href: "/app/stock" },
      ]} />
      <div className="grid gap-5 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <Panel title="Units sold by month">
            {h.months.length ? <Columns name="Units" data={h.months.map((m) => ({ label: monthLabel(m.month).replace(/ 20(\d\d)/, " ’$1"), value: m.units }))} /> : <p className="text-sm text-muted">No sales yet.</p>}
          </Panel>
        </div>
        <div className="lg:col-span-2">
          <Panel title="Why it comes back">
            {h.causes.length ? (
              <ul className="space-y-2 text-sm">
                {h.causes.map((c) => (
                  <li key={c.category} className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: causeColor(c.category) }} />{CATEGORIES[c.category] ?? c.category}</span>
                    <span className="tnum text-muted">{c.n}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">No returns recorded.</p>}
          </Panel>
          <Panel title="Couriers carrying it" flush>
            {h.related.length ? (
              <Table head={["Courier", "Orders", "Refused"]} align={["left", "right", "right"]}>
                {h.related.map((r) => (
                  <tr key={r.ref}><td className="td"><Link href={`/app/partners/rider/${encodeURIComponent(r.ref)}`} className="link">{r.ref}</Link></td><td className="td tnum text-right">{r.orders}</td><td className="td tnum text-right">{r.refused_pct}%</td></tr>
                ))}
              </Table>
            ) : <p className="p-5 text-sm text-muted">No deliveries yet.</p>}
          </Panel>
        </div>
      </div>
      {p && (
        <Panel title="Stock received and adjusted">
          <form action={recordStock} className="mb-4 grid gap-3 sm:grid-cols-4 sm:items-end">
            <input type="hidden" name="sku" value={sku} /><input type="hidden" name="back" value={back} />
            <Field label="Type"><select name="kind" className="field"><option value="received">Received from vendor</option><option value="adjustment">Adjustment (count, loss)</option></select></Field>
            <Field label="Units" hint="Negative to remove"><input name="quantity" type="number" required className="field" /></Field>
            <Field label="Note"><input name="note" maxLength={200} className="field" placeholder="PO-114, stock count…" /></Field>
            <button className="btn">Record</button>
          </form>
          {moves?.length ? (
            <ul className="divide-y divide-line text-sm">
              {moves.map((m) => <li key={m.id} className="flex justify-between gap-3 py-2"><span><Badge>{m.kind}</Badge> <span className="text-muted">{m.note}</span></span><span className="tnum">{m.quantity > 0 ? "+" : ""}{m.quantity} · {m.moved_at}</span></li>)}
            </ul>
          ) : <p className="text-sm text-muted">No stock recorded yet.</p>}
        </Panel>
      )}
      <Panel title={p ? "Details and costs" : "Add to catalogue"}>
        <ProductForm product={p ?? { sku, name: sku, category: null, vendor_ref: null, unit_cost: 0, price: 0, packaging_cost: 0, lead_time_days: 14, safety_days: 7 }} vendors={vendors} />
      </Panel>
      {p && (
        <form action={deleteProduct} className="text-right">
          <input type="hidden" name="sku" value={sku} />
          <button className="text-xs text-muted hover:text-danger">Remove from catalogue</button>
        </form>
      )}
    </>
  );
}
