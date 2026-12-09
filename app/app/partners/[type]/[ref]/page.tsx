import Link from "next/link";
import { notFound } from "next/navigation";
import { Columns } from "@/components/charts";
import { Empty, PageHeader, Panel, Stats, Table } from "@/components/ui";
import { CATEGORIES, causeColor, money, monthLabel, num } from "@/lib/format";
import { requireUser } from "@/lib/session";

type Hub = {
  totals: { orders: number; units: number; revenue: number; costs: number; refused: number; pending: number };
  returns: { count: number; refunds: number; cost: number };
  causes: { category: string; n: number }[];
  months: { month: string; units: number; revenue: number }[];
  related: { ref: string; orders: number; refused_pct: number }[];
  products: { sku: string; name: string }[];
};

export default async function Partner({ params }: { params: Promise<{ type: string; ref: string }> }) {
  const { type, ref: raw } = await params;
  if (type !== "vendor" && type !== "rider") notFound();
  const ref = decodeURIComponent(raw);
  const { supabase, profile } = await requireUser();
  const [{ data }, { data: findings }] = await Promise.all([
    supabase.rpc("hub", { p_type: type, p_ref: ref }),
    supabase.from("findings").select("id, title, severity").eq("user_id", profile.id).eq("party_type", type).eq("party_ref", ref).in("status", ["open", "investigating"]).limit(5),
  ]);
  const h = data as Hub | null;
  if (!h) notFound();
  const isVendor = type === "vendor";
  const done = h.totals.orders - h.totals.pending;

  return (
    <>
      <PageHeader eyebrow={isVendor ? "Vendor" : "Courier"} title={ref} description={isVendor ? "Products you buy from this vendor, how they sell and why they come back." : "Parcels this courier carried, how many arrived, and what went wrong."}>
        <Link href="/app/partners" className="btn-quiet">All partners</Link>
      </PageHeader>
      {h.totals.orders === 0 && h.returns.count === 0 ? (
        <Empty title="Nothing recorded yet" body="Sales and returns that name this partner will show here." />
      ) : (
        <>
          <Stats items={isVendor ? [
            { label: "Revenue", value: money(h.totals.revenue), note: `${num(h.totals.units)} units delivered` },
            { label: "Products", value: num(h.products.length) },
            { label: "Returns", value: num(h.returns.count), note: h.totals.orders ? `${((h.returns.count / h.totals.orders) * 100).toFixed(1)}% of orders` : undefined },
            { label: "Refunds and handling", value: money(h.returns.refunds + h.returns.cost) },
          ] : [
            { label: "Parcels", value: num(h.totals.orders), note: `${num(h.totals.pending)} still on the way` },
            { label: "Refused", value: num(h.totals.refused), note: done ? `${((h.totals.refused / done) * 100).toFixed(1)}% of completed` : undefined },
            { label: "Damage and delay returns", value: num(h.causes.filter((c) => ["damaged_delivery", "delivery_delay"].includes(c.category)).reduce((s, c) => s + c.n, 0)) },
            { label: "Cash collected for you", value: money(h.totals.revenue) },
          ]} />
          {findings && findings.length > 0 && (
            <Panel title="Open findings">
              <ul className="space-y-1.5 text-sm">{findings.map((f) => <li key={f.id}><Link href={`/app/findings/${f.id}`} className="link">{f.title}</Link></li>)}</ul>
            </Panel>
          )}
          <div className="grid gap-5 lg:grid-cols-5">
            <div className="lg:col-span-3">
              <Panel title={isVendor ? "Units sold by month" : "Parcels by month"}>
                <Columns name="Units" data={h.months.map((m) => ({ label: monthLabel(m.month).replace(/ 20(\d\d)/, " ’$1"), value: m.units }))} />
              </Panel>
            </div>
            <div className="lg:col-span-2">
              <Panel title="Return causes">
                {h.causes.length ? (
                  <ul className="space-y-2 text-sm">{h.causes.map((c) => (
                    <li key={c.category} className="flex items-center justify-between gap-3"><span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: causeColor(c.category) }} />{CATEGORIES[c.category] ?? c.category}</span><span className="tnum text-muted">{c.n}</span></li>
                  ))}</ul>
                ) : <p className="text-sm text-muted">No returns linked.</p>}
              </Panel>
            </div>
          </div>
          <Panel title="Products" flush>
            <Table head={["Product", "Orders", "Refused"]} align={["left", "right", "right"]}>
              {h.related.map((r) => (
                <tr key={r.ref}><td className="td"><Link href={`/app/products/${encodeURIComponent(r.ref)}`} className="link">{h.products.find((p) => p.sku === r.ref)?.name ?? r.ref}</Link></td><td className="td tnum text-right">{num(r.orders)}</td><td className="td tnum text-right">{r.refused_pct}%</td></tr>
              ))}
            </Table>
          </Panel>
        </>
      )}
    </>
  );
}
