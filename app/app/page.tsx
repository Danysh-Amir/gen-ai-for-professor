import Link from "next/link";
import { CauseBreakdown } from "@/components/causes";
import { Columns } from "@/components/charts";
import { Empty, Flash, Notice, Panel, Severity, Stats, Table } from "@/components/ui";
import { CATEGORIES, monthLabel, money, num } from "@/lib/format";
import { requireUser } from "@/lib/session";

type Dashboard = {
  totals: { incidents: number; refunds: number; review: number; unclassified: number; suspicious: number };
  orders: number; returned_orders: number; findings_open: number; drafts_pending: number;
  categories: { category: string; count: number; refunds: number }[];
  months: { month: string; count: number; refunds: number }[];
  skus: { sku: string; product: string | null; count: number; refunds: number }[];
};

const RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };
const TILE = ["#22234a:#a5a7fb", "#3b2a14:#f59e5b", "#17384a:#4fb8e8", "#3f1c26:#f0607e", "#2e2a10:#f2c14e", "#2a1f45:#c4a5fa"];

function Initials({ text, i }: { text: string; i: number }) {
  const [bg, fg] = TILE[i % TILE.length].split(":");
  return <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-[10px] font-bold" style={{ background: bg, color: fg }}>{text.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase()}</span>;
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, profile } = await requireUser();
  const { data, error } = await supabase.rpc("dashboard_data");
  if (error) throw new Error("dashboard");
  const d = data as Dashboard;
  const { data: findingRows } = await supabase.from("findings").select("id, title, severity, status, metrics").eq("user_id", profile.id)
    .in("status", ["open", "investigating"]).limit(100);
  const findings = [...(findingRows ?? [])].sort((a, b) => (RANK[a.severity] ?? 3) - (RANK[b.severity] ?? 3)).slice(0, 5);

  if (!d.totals.incidents) {
    return (
      <>
        <h1 className="mb-8 text-2xl font-semibold tracking-[-0.02em]">Dashboard</h1>
        <Flash params={await searchParams} />
        <Empty title="No returns analysed yet" body="Upload a returns export, or try the labelled sample file, and your figures appear here."
          href={profile.onboarded_at ? "/app/uploads" : "/app/onboarding"} cta={profile.onboarded_at ? "Upload returns" : "Start set-up"} />
      </>
    );
  }

  const rate = d.orders ? (d.returned_orders / d.orders) * 100 : null;
  const causes = [...d.categories].sort((a, b) => b.count - a.count);
  const [first, second] = causes;
  const topShare = d.totals.incidents ? (((first?.count ?? 0) + (second?.count ?? 0)) / d.totals.incidents) * 100 : 0;
  const maxRefund = Math.max(...d.skus.map((s) => Number(s.refunds)));

  return (
    <>
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <h1 className="max-w-2xl text-[28px] leading-[1.3] font-semibold tracking-[-0.022em]">
          {num(d.totals.incidents)} returns, {money(d.totals.refunds)} refunded.{" "}
          {first && second && (
            <span className="text-muted">
              {CATEGORIES[first.category] ?? first.category} and {(CATEGORIES[second.category] ?? second.category).toLowerCase()} account for {num(topShare)}% of them.
            </span>
          )}
        </h1>
        <Link href="/app/uploads" className="btn">Upload returns</Link>
      </header>
      <Flash params={await searchParams} />
      {d.totals.unclassified > 0 && <Notice tone="warn">{d.totals.unclassified} records have no category yet. Open the upload and run the analysis again.</Notice>}
      <Stats items={[
        { label: "Return records", value: num(d.totals.incidents), href: "/app/incidents" },
        { label: "Refund value", value: money(d.totals.refunds), note: "Exposure, not proven loss" },
        { label: "Return rate", value: rate == null ? "–" : `${num(rate, 1)}%`, note: rate == null ? "Upload an orders file to get this" : `${num(d.returned_orders)} of ${num(d.orders)} orders` },
        { label: "Needs you", value: num(d.totals.review + d.drafts_pending), href: "/app/incidents?view=review", note: `${num(d.totals.review)} to review · ${num(d.drafts_pending)} ${d.drafts_pending === 1 ? "draft" : "drafts"} to approve` },
      ]} />

      <div className="grid grid-cols-1 gap-x-5 lg:grid-cols-5">
        <div className="lg:col-span-3"><Panel title="Why orders came back"><CauseBreakdown causes={causes} total={d.totals.incidents} /></Panel></div>
        <div className="lg:col-span-2">
          <Panel title="Returns by month">
            <Columns name="Returns" data={d.months.map((m) => ({ label: monthLabel(m.month), value: m.count }))} />
            {!d.orders && <p className="mt-3 text-xs text-muted">Counts, not rates. <Link href="/app/uploads" className="link">Add an orders file</Link> to see the return rate.</p>}
          </Panel>
        </div>
      </div>

      <Panel title="Check these first" flush action={<Link href="/app/findings" className="link text-sm">All findings ({d.findings_open})</Link>}>
        {findings.length ? (
          <ul>
            {findings.map((f) => (
              <li key={f.id} className="border-b border-line/70 last:border-0">
                <Link href={`/app/findings/${f.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm transition-colors hover:bg-raised/60">
                  <span className="w-20 shrink-0"><Severity level={f.severity} /></span>
                  <span className="min-w-0 flex-1">{f.title}{f.status === "investigating" && <span className="text-accent"> · investigating</span>}</span>
                  {f.metrics?.refunds != null && <span className="tnum text-muted">{money(f.metrics.refunds)}</span>}
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="p-5 text-sm text-muted">No repeating pattern has enough records behind it yet.</p>}
      </Panel>

      <Panel title="Most returned products" flush action={<Link href="/app/scorecards" className="link text-sm">Scorecards</Link>}>
        {d.skus.length ? (
          <Table head={["Product", "Returns", "Refunds (USD)"]} align={["left", "right", "right"]}>
            {d.skus.map((s, i) => (
              <tr key={s.sku}>
                <td className="td">
                  <Link href={`/app/incidents?sku=${encodeURIComponent(s.sku)}`} className="flex items-center gap-3 transition-colors hover:text-accent">
                    <Initials text={s.product ?? s.sku} i={i} />
                    <span className="min-w-0">{s.product ?? s.sku}<span className="ml-2 font-mono text-xs text-muted">{s.sku}</span></span>
                  </Link>
                </td>
                <td className="td text-right">{num(s.count)}</td>
                <td className={`td text-right ${Number(s.refunds) === maxRefund ? "font-semibold text-ink" : ""}`}>{money(s.refunds)}</td>
              </tr>
            ))}
          </Table>
        ) : <p className="p-5 text-sm text-muted">Your files have no SKU column.</p>}
      </Panel>
    </>
  );
}
