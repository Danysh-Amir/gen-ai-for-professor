import Link from "next/link";
import { SubTabs } from "@/components/nav";
import { TABS as SECTION_TABS } from "@/components/tabs";
import { Badge, Empty, Flash, Meter, PageHeader, Panel, Severity, Stats, Table } from "@/components/ui";
import { day, money } from "@/lib/format";
import { requireUser } from "@/lib/session";

const RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };

export default async function Findings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, profile } = await requireUser();
  const [{ data, error }, { data: costs }] = await Promise.all([
    supabase.from("findings").select("*").eq("user_id", profile.id).limit(200),
    supabase.rpc("finding_money"),
  ]);
  if (error) throw new Error("findings");
  const cost = new Map(((costs ?? []) as { finding_id: string; monthly_cost: number; total_cost: number }[]).map((c) => [c.finding_id, c]));
  const live = (s: string) => s === "open" || s === "investigating";
  const today = new Date().toISOString().slice(0, 10);
  // Open work first, then the most severe, then what it costs.
  const rows = [...data].sort((a, b) => Number(!live(a.status)) - Number(!live(b.status))
    || (RANK[a.severity] ?? 3) - (RANK[b.severity] ?? 3) || Number(cost.get(b.id)?.monthly_cost ?? 0) - Number(cost.get(a.id)?.monthly_cost ?? 0));
  return (
    <>
      <PageHeader title="Findings" description="Repeating patterns found by fixed rules over your records, most severe first. Cost a month is the full cost of the matching returns (refunds, delivery back, handling and written-off stock) averaged over the months they span." />
      <SubTabs tabs={SECTION_TABS.findings} />
      <Flash params={await searchParams} />
      {rows.length > 0 && (() => {
        const open = rows.filter((f) => live(f.status));
        const monthly = open.reduce((s, f) => s + Number(cost.get(f.id)?.monthly_cost ?? 0), 0);
        const overdue = open.filter((f) => f.due_date && f.due_date < today).length;
        return <Stats items={[
          { label: "Open patterns", value: String(open.length), tone: "accent", note: `${rows.length - open.length} resolved or dismissed` },
          { label: "High severity", value: String(open.filter((f) => f.severity === "high").length), tone: "danger", note: "open and marked high" },
          { label: "Open cost a month", value: money(monthly), tone: "warn", note: "what the open patterns cost you" },
          { label: "Overdue", value: String(overdue), tone: overdue ? "danger" : "ok", note: overdue ? "past their due date" : "Nothing overdue" },
        ]} />;
      })()}
      {rows.length ? (
        <Panel title="Patterns" note="Open work first, then by severity and cost" flush>
          <Table head={["Severity", "Pattern", "Cost a month", "Status", "Owner"]} align={["left", "left", "right", "left", "left"]}>
            {rows.map((f) => (
              <tr key={f.id}>
                <td className="td pl-6"><Severity level={f.severity} /></td>
                <td className="td min-w-64"><Link href={`/app/findings/${f.id}`} className="transition-colors hover:text-accent">{f.title}</Link>{f.confidence !== f.severity && <span className="mt-0.5 block text-xs text-muted">{f.confidence} confidence</span>}</td>
                <td className="td text-right whitespace-nowrap"><span className={`tnum font-semibold ${live(f.status) ? "text-warn" : "text-muted"}`}>{money(cost.get(f.id)?.monthly_cost ?? 0)}</span><span className="ml-auto mt-1.5 block w-24"><Meter value={Number(cost.get(f.id)?.monthly_cost ?? 0)} max={Math.max(1, ...rows.map((x) => Number(cost.get(x.id)?.monthly_cost ?? 0)))} tone={live(f.status) ? "warn" : "accent"} /></span><span className="block text-xs text-muted">{money(cost.get(f.id)?.total_cost ?? f.metrics?.refunds)} full cost to date</span></td>
                <td className="td"><Badge tone={f.status === "open" ? "neutral" : f.status === "investigating" ? "info" : f.status === "resolved" ? "ok" : "neutral"}>{f.status}</Badge></td>
                <td className="td whitespace-nowrap">
                  {f.owner ? <span>{f.owner}</span> : <span className="text-muted">Unassigned</span>}
                  {f.due_date && <span className={`mt-0.5 block text-xs ${f.due_date < today && live(f.status) ? "text-danger" : "text-muted"}`}>{f.due_date < today && live(f.status) ? "Overdue · " : "Due "}{day(f.due_date)}</span>}
                </td>
              </tr>
            ))}
          </Table>
        </Panel>
      ) : <Empty title="No findings yet" body="A pattern is reported only when at least four records support it." href="/app/uploads" cta="Upload returns" />}
    </>
  );
}
