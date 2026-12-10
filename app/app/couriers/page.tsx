import Link from "next/link";
import { SubTabs } from "@/components/nav";
import { TABS as SECTION_TABS } from "@/components/tabs";
import { Badge, Empty, PageHeader, Panel, Table } from "@/components/ui";
import { money, num } from "@/lib/format";
import { requireUser } from "@/lib/session";

type Cell = { city: string | null; courier: string; orders: number; delivered_pct: number; refused_pct: number; damage_pct: number; avg_cost: number };
type Best = { city: string; courier: string; delivered_pct: number; damage_pct: number; runner_up: string | null; gain: number | null };

export default async function Couriers() {
  const { supabase } = await requireUser();
  const { data } = await supabase.rpc("courier_report");
  const r = data as { cells: Cell[]; best: Best[] } | null;
  if (!r?.cells.length) {
    return (
      <>
        <PageHeader title="Couriers by city" description="Which courier delivers best in each city." />
        <SubTabs tabs={SECTION_TABS.partners} />
        <Empty title="No deliveries with a city yet" body="Record the city and courier on each sale, or include them in your orders file, to compare couriers city by city." href="/app/sales/new" cta="Record a sale" />
      </>
    );
  }
  const cities = [...new Set(r.cells.map((c) => c.city ?? "Unknown"))];
  const couriers = [...new Set(r.cells.map((c) => c.courier))].sort();
  const best = new Map(r.best.map((b) => [b.city, b.courier]));
  const cell = (city: string, courier: string) => r.cells.find((c) => (c.city ?? "Unknown") === city && c.courier === courier);

  return (
    <>
      <PageHeader title="Couriers by city" description="Delivered share, refusals and damage claims for every courier in every city. The best pick needs at least 10 orders to count." />
      <SubTabs tabs={SECTION_TABS.partners} />
      {r.best.length > 0 && (
        <Panel title="Best courier per city">
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {r.best.map((b) => (
              <li key={b.city} className="rounded-lg border border-line bg-raised/40 p-3">
                <p className="text-xs text-muted">{b.city}</p>
                <p className="mt-1 font-semibold">{b.courier}</p>
                <p className="mt-1 text-xs text-muted">{b.delivered_pct}% delivered{b.runner_up && b.gain != null ? `, ${b.gain} points ahead of ${b.runner_up}` : ""}</p>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <Panel title="Delivered share by city" flush>
        <Table head={["City", ...couriers]} align={["left", ...couriers.map(() => "right" as const)]}>
          {cities.map((city) => (
            <tr key={city}>
              <td className="td font-medium">{city}</td>
              {couriers.map((c) => {
                const x = cell(city, c);
                return (
                  <td key={c} className="td text-right">
                    {x ? (
                      <>
                        <span className={`tnum ${best.get(city) === c ? "font-semibold text-ok" : ""}`}>{x.delivered_pct}%</span>
                        {best.get(city) === c && <span className="ml-1"><Badge tone="ok">best</Badge></span>}
                        <div className="text-xs text-muted">{num(x.orders)} orders · {x.refused_pct}% refused · {money(x.avg_cost)}</div>
                      </>
                    ) : <span className="text-muted">–</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </Table>
      </Panel>
      <p className="text-xs text-muted">Ranking favours delivered share and penalises damage and delay claims twice as heavily; cost breaks ties. <Link href="/app/partners" className="link">Courier profiles →</Link></p>
    </>
  );
}
