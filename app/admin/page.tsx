import Link from "next/link";
import { decideProRequest, markInvoiced, toggleDrill } from "@/app/admin/actions";
import { Columns } from "@/components/charts";
import { SubmitButton } from "@/components/submit-button";
import { Badge, Flash, Notice, PageHeader, Panel, Stats, Table } from "@/components/ui";
import { dateTime, day, num } from "@/lib/format";
import { requireOwner } from "@/lib/session";

type Customer = {
  id: string; email: string; company: string | null; plan: string; plan_label: string; price_usd: number; monthly_records: number; role: string;
  created_at: string; last_active: string; records_month: number; uploads: number; returns: number; sales: number; demo_sales: number;
  sales_value: number; products: number; findings: number; drafts: number; ai_runs: number; tokens: number; ai_cost: number;
  ai_cost_month: number; failures: number;
};
type Dashboard = {
  usd_pkr: number;
  customers: Customer[];
  ai: { runs: number; errors: number; tokens: number; cost: number; cost_month: number; reference_cost: number };
  by_workflow: { workflow: string; runs: number; errors: number; tokens: number; cost: number; per_run: number; records: number }[];
  daily: { day: string; signups: number; runs: number; cost: number; sales: number }[];
  jobs: { failed: number; running: number; done: number };
  payments: { count: number; total: number; month: number };
  plan_events: { id: string; created_at: string; email: string; from_plan: string | null; to_plan: string; amount_usd: number; method: string; invoiced_at: string | null }[];
  pro_requests: { id: string; created_at: string; note: string | null; email: string; company: string | null; plan: string; records_month: number }[];
  errors: { created_at: string; source: string; node: string | null; message: string; execution_id: string | null; email: string | null }[];
};

const LABEL: Record<string, string> = { trial: "Trial", starter: "Starter", growth: "Growth", enterprise: "Pro" };
const WORKFLOW: Record<string, string> = { mapping: "Column matching", classify: "Classification", explain: "Finding explanations", investigate: "Investigation and draft", digest: "Weekly summary" };

export default async function Admin({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase } = await requireOwner();
  const [{ data, error }, drill, contactsRes] = await Promise.all([
    supabase.rpc("admin_dashboard"),
    supabase.from("app_settings").select("value").eq("key", "failure_drill").single(),
    supabase.rpc("admin_contacts"),
  ]);
  type Contact = { id: string; name: string; email: string; company: string | null; website: string | null; country: string | null; orders: string | null; platform: string | null; topic: string | null; reply_by: string; message: string; created_at: string };
  const contacts = (contactsRes.data ?? []) as Contact[];
  if (error) throw new Error("admin");
  const d = data as Dashboard;
  const drillOn = drill.data?.value === true;
  const fx = Number(d.usd_pkr) || 280;
  const usd = (n: number, digits = 4) => `$${Number(n).toFixed(digits)}`;
  const both = (n: number, digits = 4) => <>{usd(n, digits)}<span className="block text-xs text-muted">Rs {(Number(n) * fx).toFixed(2)}</span></>;

  const customers = d.customers.filter((c) => c.role !== "owner");
  const paying = customers.filter((c) => Number(c.price_usd) > 0);
  const mrr = paying.reduce((s, c) => s + Number(c.price_usd), 0);
  const thirty = Date.now() - 30 * 86400000;
  const newCustomers = customers.filter((c) => new Date(c.created_at).getTime() >= thirty).length;
  const active = customers.filter((c) => new Date(c.last_active).getTime() >= thirty).length;
  const failRate = d.ai.runs ? (d.ai.errors / d.ai.runs) * 100 : 0;
  const perRun = d.ai.runs ? d.ai.cost / d.ai.runs : 0;
  const byPlan = Object.keys(LABEL).map((p) => ({ plan: p, n: customers.filter((c) => c.plan === p).length }));
  const short = (s: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${s}T00:00:00Z`));

  return (
    <>
      <PageHeader eyebrow="Owner" title="Business overview" description="Every account, what each one uses, what each costs you in AI calls, plan changes and failures. Visible only to the owner account.">
        <Link href="/admin/economics" className="btn-quiet">The numbers</Link>
      </PageHeader>
      <Flash params={await searchParams} />
      {drillOn && <Notice tone="danger">Failure drill is on. Every analysis and investigation fails until you turn it off.</Notice>}

      <Stats items={[
        { label: "Customer accounts", value: num(customers.length), note: `${newCustomers} new · ${active} active in 30 days` },
        // No payment gateway yet: these are accounts on a paid plan and invoices recorded, not money collected.
        { label: "Accounts on paid plans", value: num(paying.length), note: `$${mrr.toFixed(0)} a month at list price · ${d.payments.count} invoices recorded, $${Number(d.payments.total).toFixed(0)}; no payments collected yet` },
        { label: "AI cost this month", value: usd(d.ai.cost_month, 4), note: `Rs ${(d.ai.cost_month * fx).toFixed(2)} · ${usd(d.ai.cost, 4)} all time` },
        { label: "Failed AI runs", value: `${failRate.toFixed(1)}%`, note: `${d.ai.errors} of ${num(d.ai.runs)} runs · ${d.jobs.failed} failed jobs` },
      ]} />
      <Stats items={[
        { label: "Returns analysed", value: num(customers.reduce((s, c) => s + Number(c.returns), 0)), note: `${num(customers.reduce((s, c) => s + Number(c.uploads), 0))} uploads` },
        { label: "Sales recorded", value: num(customers.reduce((s, c) => s + Number(c.sales), 0)), note: `$${num(customers.reduce((s, c) => s + Number(c.sales_value), 0), 0)} delivered value, demo data excluded` },
        { label: "Average AI cost per run", value: usd(perRun, 5), note: `Rs ${(perRun * fx).toFixed(3)} · ${num(d.ai.tokens)} tokens in total` },
        { label: "Findings and drafts", value: num(customers.reduce((s, c) => s + Number(c.findings), 0)), note: `${num(customers.reduce((s, c) => s + Number(c.drafts), 0))} drafts written for approval (customer accounts only)` },
      ]} />

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Sign-ups, last 30 days"><Columns name="Sign-ups" highlightMax={false} data={d.daily.map((x) => ({ label: short(x.day), value: Number(x.signups) }))} /></Panel>
        <Panel title="AI runs, last 30 days"><Columns name="AI runs" highlightMax={false} data={d.daily.map((x) => ({ label: short(x.day), value: Number(x.runs) }))} /></Panel>
      </div>

      <Panel title="Customers" flush action={<span className="text-xs text-muted">margin = plan price minus this month&apos;s AI cost</span>}>
        <Table head={["Account", "Plan", "Joined · last active", "Records this month", "Returns · uploads", "Sales recorded", "AI runs", "AI cost", "Margin this month", "Failures"]}
          align={["left", "left", "left", "right", "right", "right", "right", "right", "right", "right"]}>
          {d.customers.map((c) => {
            const margin = Number(c.price_usd) - Number(c.ai_cost_month);
            const share = c.monthly_records ? (c.records_month / c.monthly_records) * 100 : 0;
            return (
              <tr key={c.id}>
                <td className="td"><span className="break-all">{c.email}</span>{c.company && <span className="block text-xs text-muted">{c.company}</span>}{c.role === "owner" && <Badge tone="info">owner</Badge>}</td>
                <td className="td">{LABEL[c.plan] ?? c.plan}<span className="block text-xs text-muted">{c.plan === "enterprise" ? `custom quote ($${Number(c.price_usd).toFixed(0)} placeholder)` : `$${Number(c.price_usd).toFixed(0)}/mo`}</span></td>
                <td className="td whitespace-nowrap text-sm">{day(c.created_at)}<span className="block text-xs text-muted">{dateTime(c.last_active)}</span></td>
                <td className={`td tnum text-right ${share >= 100 ? "text-danger" : share >= 80 ? "text-warn" : ""}`}>{num(c.records_month)}<span className="block text-xs text-muted">of {c.monthly_records >= 1000000 ? "no limit" : num(c.monthly_records)}</span></td>
                <td className="td tnum text-right">{num(c.returns)}<span className="block text-xs text-muted">{num(c.uploads)} uploads</span></td>
                <td className="td tnum text-right">{num(c.sales)}<span className="block text-xs text-muted">{c.demo_sales ? `+${num(c.demo_sales)} demo` : `${num(c.products)} products`}</span></td>
                <td className="td tnum text-right">{num(c.ai_runs)}<span className="block text-xs text-muted">{num(c.tokens)} tokens</span></td>
                <td className="td tnum text-right">{both(c.ai_cost)}</td>
                <td className={`td tnum text-right ${margin < 0 ? "text-danger" : ""}`}>{Number(c.price_usd) > 0 ? usd(margin, 2) : <span className="text-muted">free plan</span>}</td>
                <td className={`td tnum text-right ${c.failures ? "text-danger" : "text-muted"}`}>{num(c.failures)}</td>
              </tr>
            );
          })}
        </Table>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <Panel title="AI cost by step" flush>
            {d.by_workflow.length ? (
              <Table head={["Step", "Runs", "Records", "Tokens", "Cost", "Per run"]} align={["left", "right", "right", "right", "right", "right"]}>
                {d.by_workflow.map((w) => (
                  <tr key={w.workflow}>
                    <td className="td">{WORKFLOW[w.workflow] ?? w.workflow}{w.errors > 0 && <span className="block text-xs text-danger">{w.errors} failed</span>}</td>
                    <td className="td tnum text-right">{num(w.runs)}</td><td className="td tnum text-right">{num(w.records)}</td>
                    <td className="td tnum text-right">{num(w.tokens)}</td><td className="td tnum text-right">{both(w.cost)}</td><td className="td tnum text-right">{usd(w.per_run, 5)}</td>
                  </tr>
                ))}
              </Table>
            ) : <p className="p-5 text-sm text-muted">No AI runs recorded yet.</p>}
          </Panel>
        </div>
        <div className="lg:col-span-2">
          <Panel title="Customers by plan">
            <ul className="space-y-2 text-sm">{byPlan.map((p) => <li key={p.plan} className="flex justify-between gap-3"><span>{LABEL[p.plan]}</span><span className="tnum text-muted">{p.n}</span></li>)}</ul>
          </Panel>
          <Panel title="Plan changes" flush>
            {d.plan_events.length ? (
              <ul className="divide-y divide-line text-sm">
                {d.plan_events.slice(0, 8).map((e, i) => (
                  <li key={e.id ?? i} className="flex items-start justify-between gap-3 px-5 py-2.5">
                    <span><span className="break-all">{e.email}</span><span className="block text-xs text-muted">{LABEL[e.from_plan ?? ""] ?? e.from_plan} → {LABEL[e.to_plan] ?? e.to_plan} · {Number(e.amount_usd) > 0 ? `$${Number(e.amount_usd).toFixed(0)} a month` : "move down"} · {dateTime(e.created_at)}</span></span>
                    {e.method === "invoice" || (e.method === "owner" && Number(e.amount_usd) > 0) ? (
                      e.invoiced_at ? <Badge tone="neutral">Invoiced</Badge> : (
                        <form action={markInvoiced}><input type="hidden" name="id" value={e.id} /><button className="btn-quiet px-2 py-1 text-xs">Mark invoiced</button></form>
                      )
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : <p className="p-5 text-sm text-muted">No plan changes yet.</p>}
          </Panel>
        </div>
      </div>

      <Panel title="Pro requests" flush action={<span className="text-xs text-muted">Approve once the customer has accepted your quote</span>}>
        {d.pro_requests?.length ? (
          <ul className="divide-y divide-line">
            {d.pro_requests.map((r) => (
              <li key={r.id} className="grid gap-3 px-5 py-4 lg:grid-cols-[1fr_auto] lg:items-center">
                <div className="text-sm">
                  <span className="font-medium">{r.company ?? r.email}</span> <span className="text-muted">· {r.email} · on {LABEL[r.plan] ?? r.plan} · {num(r.records_month)} records this month · asked {dateTime(r.created_at)}</span>
                  {r.note && <p className="mt-1 text-muted">{r.note}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <form action={decideProRequest} className="flex items-center gap-2">
                    <input type="hidden" name="id" value={r.id} /><input type="hidden" name="approve" value="yes" />
                    <label className="text-xs text-muted">$ a month<input name="price" type="number" min={0} step="1" required className="field ml-1 w-24" /></label>
                    <SubmitButton pending="Approving…">Approve Pro</SubmitButton>
                  </form>
                  <form action={decideProRequest}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="approve" value="no" /><button className="btn-quiet">Decline</button></form>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="p-5 text-sm text-muted">No requests waiting.</p>}
      </Panel>

      <Panel title="Contact form messages" flush action={<span className="text-xs text-muted">{num(contacts.length)} most recent</span>}>
        {contacts.length ? (
          <Table head={["Received", "From", "Shop", "Need", "Message"]}>
            {contacts.map((c) => (
              <tr key={c.id}>
                <td className="td whitespace-nowrap">{dateTime(c.created_at)}</td>
                <td className="td"><a href={`mailto:${c.email}?subject=${encodeURIComponent("Re: your message to ReturnSignal")}`} className="link">{c.name}</a><span className="block text-xs text-muted">{c.email}</span></td>
                <td className="td text-sm">{c.company ?? "–"}<span className="block text-xs text-muted">{[c.country, c.platform, c.orders && `${c.orders} orders`].filter(Boolean).join(" · ")}</span></td>
                <td className="td text-sm">{c.topic ?? "–"}{c.reply_by === "call" && <span className="block"><Badge tone="info">wants a call</Badge></span>}</td>
                <td className="td max-w-md whitespace-pre-line text-sm text-muted">{c.message}</td>
              </tr>
            ))}
          </Table>
        ) : <p className="p-4 text-sm text-muted">No messages yet.</p>}
      </Panel>

      <Panel title="Recent failures" flush>
        {d.errors.length ? (
          <Table head={["When", "Where", "Account", "Technical message", "Execution"]}>
            {d.errors.map((e, i) => (
              <tr key={i}><td className="td whitespace-nowrap">{dateTime(e.created_at)}</td><td className="td">{e.source}<span className="block text-muted">{e.node}</span></td><td className="td">{e.email ?? "–"}</td><td className="td min-w-64 break-words">{e.message}</td><td className="td font-mono text-xs">{e.execution_id ?? "–"}</td></tr>
            ))}
          </Table>
        ) : <p className="p-4 text-sm text-muted">No failures recorded.</p>}
      </Panel>
      <Panel title="Failure drill">
        <p className="mb-3 max-w-xl text-sm text-muted">For the demo: makes the next runs fail inside n8n, so you can show the customer message, the retry, and the entry in the table above.</p>
        <form action={toggleDrill}><input type="hidden" name="on" value={String(!drillOn)} /><SubmitButton quiet={!drillOn}>{drillOn ? "Turn the drill off" : "Turn the drill on"}</SubmitButton></form>
      </Panel>
    </>
  );
}
