import Link from "next/link";
import { SubTabs } from "@/components/nav";
import { TABS as SECTION_TABS } from "@/components/tabs";
import { Empty, Initials, Meter, PageHeader, Panel, Pill, Stats, Table } from "@/components/ui";
import { money, num } from "@/lib/format";
import { requireUser } from "@/lib/session";

type Vendor = { ref: string; orders: number; revenue: number; returns: number; faults: number; products: number };
type Courier = { ref: string; orders: number; refused: number; pending_cash: number | null; damage: number };

export default async function Partners() {
  const { supabase } = await requireUser();
  const { data } = await supabase.rpc("partners");
  const r = data as { vendors: Vendor[]; couriers: Courier[] } | null;
  if (!r || (!r.vendors.length && !r.couriers.length)) {
    return (
      <>
        <PageHeader title="Vendors and couriers" description="Everyone you buy from and ship with, and how they perform." />
        <SubTabs tabs={SECTION_TABS.partners} />
        <Empty title="No partners yet" body="Vendors come from your products; couriers come from your sales and returns." href="/app/products/new" cta="Add a product" />
      </>
    );
  }
  return (
    <>
      <PageHeader title="Vendors and couriers" description="Everyone you buy from and ship with, with the sales, faults and cash that run through them." />
      <SubTabs tabs={SECTION_TABS.partners} />
      {(() => {
        const vo = r.vendors.reduce((s, v) => s + v.orders, 0), vf = r.vendors.reduce((s, v) => s + v.faults, 0);
        const co = r.couriers.reduce((s, c) => s + c.orders, 0), cr = r.couriers.reduce((s, c) => s + c.refused, 0);
        return <Stats items={[
          { label: "Vendors", value: num(r.vendors.length), tone: "accent", note: `${money(r.vendors.reduce((s, v) => s + Number(v.revenue), 0))} of sales` },
          { label: "Vendor fault rate", value: vo ? `${((vf / vo) * 100).toFixed(1)}%` : "–", tone: vo && vf / vo > 0.03 ? "danger" : "ok", note: `${num(vf)} returns the vendor caused` },
          { label: "Couriers", value: num(r.couriers.length), tone: "accent", note: `${num(co)} deliveries` },
          { label: "Refused at the door", value: co ? `${((cr / co) * 100).toFixed(1)}%` : "–", tone: co && cr / co > 0.1 ? "danger" : "warn", note: `${num(cr)} parcels across couriers` },
        ]} />;
      })()}
      <div className="grid gap-5 lg:grid-cols-2">
      <Panel title="Vendors" note="Fault share of their orders" flush>
        <Table head={["Vendor", "Orders", "Revenue", "Faults"]} align={["left", "right", "right", "right"]}>
          {r.vendors.map((v) => (
            <tr key={v.ref}>
              <td className="td pl-6"><Link href={`/app/partners/vendor/${encodeURIComponent(v.ref)}`} className="flex items-center gap-3 hover:text-accent"><Initials text={v.ref} /><span><span className="font-medium">{v.ref}</span><span className="block text-xs text-muted">{num(v.products)} products · {num(v.returns)} returns</span></span></Link></td>
              <td className="td tnum text-right">{num(v.orders)}</td>
              <td className="td tnum text-right font-medium">{money(v.revenue)}</td>
              <td className="td text-right">{v.orders > 0 ? <Pill tone={v.faults / v.orders > 0.03 ? "danger" : v.faults / v.orders > 0.015 ? "warn" : "ok"}>{((v.faults / v.orders) * 100).toFixed(1)}%</Pill> : "–"}<span className="block text-xs text-muted mt-1">{num(v.faults)} faults</span></td>
            </tr>
          ))}
        </Table>
      </Panel>
      <Panel title="Couriers" note="Refusal share of their deliveries" flush>
        <Table head={["Courier", "Refused", "Claims", "Cash owed"]} align={["left", "left", "right", "right"]}>
          {r.couriers.map((c) => (
            <tr key={c.ref}>
              <td className="td pl-6"><Link href={`/app/partners/rider/${encodeURIComponent(c.ref)}`} className="flex items-center gap-3 hover:text-accent"><Initials text={c.ref} /><span><span className="font-medium">{c.ref}</span><span className="block text-xs text-muted">{num(c.orders)} deliveries</span></span></Link></td>
              <td className="td w-36"><span className="flex items-center gap-2"><span className="num w-11 text-sm">{c.orders > 0 ? `${((c.refused / c.orders) * 100).toFixed(1)}%` : "–"}</span><Meter value={c.refused} max={Math.max(1, c.orders)} tone={c.orders && c.refused / c.orders > 0.1 ? "danger" : "warn"} /></span></td>
              <td className="td tnum text-right">{num(c.damage)}</td>
              <td className={`td tnum text-right ${c.pending_cash ? "text-warn font-semibold" : "text-muted"}`}>{c.pending_cash ? money(c.pending_cash) : "–"}</td>
            </tr>
          ))}
        </Table>
      </Panel>
      </div>
      <p className="text-xs text-muted">Vendor faults are returns caused by defects, wrong or missing items, or products not matching their description.</p>
    </>
  );
}
