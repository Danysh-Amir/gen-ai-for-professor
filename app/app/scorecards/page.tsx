import { Badge, Empty, PageHeader, Panel, Table, Tabs } from "@/components/ui";
import { SubTabs } from "@/components/nav";
import { TABS as SECTION_TABS } from "@/components/tabs";
import { CATEGORIES, money, num } from "@/lib/format";
import { requireUser } from "@/lib/session";

const TABS = [["sku", "Products"], ["vendor", "Vendors"], ["rider", "Riders and couriers"], ["customer", "Customers"]] as const;

export default async function Scorecards({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, profile } = await requireUser();
  const params = await searchParams;
  const type = TABS.find(([key]) => key === params.type)?.[0] ?? "sku";
  const { data, error } = await supabase.from("scorecards").select("*").eq("user_id", profile.id).eq("party_type", type)
    .order("score", { ascending: true, nullsFirst: false }).order("incidents", { ascending: false }).limit(100);
  if (error) throw new Error("scorecards");
  const scored = data.filter((s) => s.score != null);
  const unscored = data.filter((s) => s.score == null);
  return (
    <>
      <PageHeader title="Scorecards" description="Lower scores mean more of the records are in causes linked to that party. A score reflects reports, not proven fault." />
      <SubTabs tabs={SECTION_TABS.partners} />
      <div className="mb-5"><Tabs items={TABS.map(([key, label]) => ({ href: `?type=${key}`, label, active: key === type }))} /></div>
      {data.length ? (
        <>
        <Panel flush>
          <Table head={["Name", "Score", "Records", "Orders", "Refund value", "Main causes", "How it was worked out"]}>
            {scored.map((s) => (
              <tr key={s.id}>
                <td className="td font-mono text-xs whitespace-nowrap">{s.ref}</td>
                <td className="td whitespace-nowrap">{s.score == null ? <Badge>insufficient data</Badge> : <Badge tone={s.score < 40 ? "danger" : s.score < 70 ? "warn" : "ok"}>{s.score} / 100</Badge>}</td>
                <td className="td">{num(s.incidents)}</td>
                <td className="td">{num(s.orders)}</td>
                <td className="td whitespace-nowrap">{money(s.refund_total)}</td>
                <td className="td min-w-44">{Object.entries(s.category_mix as Record<string, number>).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c, n]) => <span key={c} className="block whitespace-nowrap">{CATEGORIES[c]}: {n}</span>)}</td>
                <td className="td min-w-64"><details><summary className="cursor-pointer text-accent transition-colors hover:text-accent-strong">Show factors</summary><ul className="mt-1 list-disc pl-4 text-muted">{(s.factors as string[]).map((f) => <li key={f}>{f}</li>)}<li>Period: {s.period_start ?? "unknown"} to {s.period_end ?? "unknown"}</li></ul></details></td>
              </tr>
            ))}
          </Table>
          {!scored.length && <p className="p-5 text-sm text-muted">No {TABS.find(([key]) => key === type)?.[1].toLowerCase()} have enough records for a score yet.</p>}
        </Panel>
        {unscored.length > 0 && (
          <details className="panel mb-5 px-5 py-3.5 text-sm">
            <summary className="cursor-pointer text-muted transition-colors hover:text-ink">{unscored.length} with too few records to score</summary>
            <ul className="mt-3 grid gap-x-6 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {unscored.map((s) => <li key={s.id} className="flex justify-between gap-3"><span className="font-mono text-xs">{s.ref}</span><span className="tnum text-muted">{num(s.incidents)} records · {money(s.refund_total)}</span></li>)}
            </ul>
          </details>
        )}
        </>
      ) : <Empty title="Nothing to score here" body="Either no records have been analysed, or your files do not include this column." href="/app/uploads" cta="Go to uploads" />}
    </>
  );
}
