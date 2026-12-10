import Link from "next/link";
import { SubTabs } from "@/components/nav";
import { TABS as SECTION_TABS } from "@/components/tabs";
import { Empty, PageHeader, Panel, Table } from "@/components/ui";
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
      <Panel title="Vendors" flush>
        <Table head={["Vendor", "Products", "Orders", "Revenue", "Returns", "Vendor faults"]} align={["left", "right", "right", "right", "right", "right"]}>
          {r.vendors.map((v) => (
            <tr key={v.ref}>
              <td className="td"><Link href={`/app/partners/vendor/${encodeURIComponent(v.ref)}`} className="link font-medium">{v.ref}</Link></td>
              <td className="td tnum text-right">{num(v.products)}</td>
              <td className="td tnum text-right">{num(v.orders)}</td>
              <td className="td tnum text-right">{money(v.revenue)}</td>
              <td className="td tnum text-right">{num(v.returns)}</td>
              <td className={`td tnum text-right ${v.orders && v.faults / v.orders > 0.03 ? "text-danger" : ""}`}>{num(v.faults)}{v.orders > 0 && <span className="text-xs text-muted"> · {((v.faults / v.orders) * 100).toFixed(1)}%</span>}</td>
            </tr>
          ))}
        </Table>
      </Panel>
      <Panel title="Couriers" flush>
        <Table head={["Courier", "Deliveries", "Refused", "Damage or delay claims", "Cash owed"]} align={["left", "right", "right", "right", "right"]}>
          {r.couriers.map((c) => (
            <tr key={c.ref}>
              <td className="td"><Link href={`/app/partners/rider/${encodeURIComponent(c.ref)}`} className="link font-medium">{c.ref}</Link></td>
              <td className="td tnum text-right">{num(c.orders)}</td>
              <td className="td tnum text-right">{num(c.refused)}{c.orders > 0 && <span className="text-xs text-muted"> · {((c.refused / c.orders) * 100).toFixed(1)}%</span>}</td>
              <td className="td tnum text-right">{num(c.damage)}</td>
              <td className="td tnum text-right">{c.pending_cash ? money(c.pending_cash) : "–"}</td>
            </tr>
          ))}
        </Table>
      </Panel>
      <p className="text-xs text-muted">Vendor faults are returns caused by defects, wrong or missing items, or products not matching their description.</p>
    </>
  );
}
