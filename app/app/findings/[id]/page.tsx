import Link from "next/link";
import { notFound } from "next/navigation";
import { investigate, updateFinding } from "@/app/app/actions";
import { AutoRefresh } from "@/components/auto-refresh";
import { Progress } from "@/components/progress";
import { Columns } from "@/components/charts";
import { SubmitButton } from "@/components/submit-button";
import { Badge, Flash, Notice, PageHeader, Panel, Severity, Table } from "@/components/ui";
import { CATEGORIES, causeColor, dateTime, day, monthLabel, money, num, PARTY_NAMES } from "@/lib/format";
import { allows, featurePlanName } from "@/lib/plans";
import { requireUser } from "@/lib/session";

export const maxDuration = 60;

const PARTY: Record<string, string> = { sku: "sku", vendor: "vendor_ref", rider: "rider_ref", customer: "customer_ref", category: "category" };

function measured(f: { rule: string; party_type: string; metrics: { matching: number; total: number; avg_price?: number } }) {
  const { matching, total } = f.metrics;
  if (f.rule === "sudden_change") return `${matching} records in the latest 30 days of data, against ${total} in the 30 days before.`;
  if (f.rule === "vendor_price_band") return `${matching} of this vendor's ${total} orders were returned (${Math.round((100 * matching) / total)}%), at an average item price of ${num(f.metrics.avg_price ?? 0)}. Both are above the limits in Plan and settings.`;
  if (f.rule === "data_mismatch") return `${matching} of ${total} returns with an order ID could not be matched to your orders file. Check that the file covers the same period.`;
  return `${matching} matching records out of ${total} for this ${PARTY_NAMES[f.party_type] ?? f.party_type}.`;
}

function List({ title, items }: { title: string; items?: string[] }) {
  if (!Array.isArray(items) || !items.length) return null;
  return (
    <div className="mt-4">
      <h3 className="eyebrow">{title}</h3>
      <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm marker:text-muted">{items.map((item, i) => <li key={i}>{String(item)}</li>)}</ul>
    </div>
  );
}

export default async function Finding({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, profile } = await requireUser();
  const { id } = await params;
  const { data: finding } = await supabase.from("findings").select("*").eq("id", id).eq("user_id", profile.id).maybeSingle();
  if (!finding) notFound();
  const [evidence, drafts, jobs, history, money_] = await Promise.all([
    supabase.from("incidents").select("*").in("id", finding.evidence_ids.slice(0, 100)).order("incident_date", { ascending: false }),
    supabase.from("drafts").select("*").eq("finding_id", id).order("created_at", { ascending: false }).limit(1),
    supabase.from("jobs").select("*").eq("finding_id", id).order("started_at", { ascending: false }).limit(1),
    PARTY[finding.party_type]
      ? supabase.from("incidents").select("incident_date").eq("user_id", profile.id).eq(PARTY[finding.party_type], finding.party_ref).not("incident_date", "is", null).limit(2000)
      : Promise.resolve({ data: [] as { incident_date: string }[] }),
    supabase.rpc("finding_money"),
  ]);
  const cost = ((money_.data ?? []) as { finding_id: string; monthly_cost: number; total_cost: number }[]).find((c) => c.finding_id === id);
  const draft = drafts.data?.[0];
  const job = jobs.data?.[0];
  const running = finding.status === "investigating" && job?.status === "running";
  const months = new Map<string, number>();
  for (const row of history.data ?? []) months.set(row.incident_date.slice(0, 7), (months.get(row.incident_date.slice(0, 7)) ?? 0) + 1);
  const missing = (["order_id", "vendor_ref", "rider_ref", "refund_amount", "incident_date"] as const)
    .map((key) => [key, (evidence.data ?? []).filter((r) => r[key] == null).length] as const).filter(([, n]) => n > 0);
  const names: Record<string, string> = { order_id: "order ID", vendor_ref: "vendor", rider_ref: "rider", refund_amount: "refund amount", incident_date: "date" };

  // Before and after the first recorded action: returns in the 30 days before it, and since.
  const acted = finding.acted_at ? new Date(finding.acted_at) : null;
  const DAY = 86_400_000;
  const impact = acted ? (() => {
    const dates = (history.data ?? []).map((r) => new Date(`${r.incident_date}T00:00:00Z`).getTime());
    const t = acted.getTime();
    const before = dates.filter((d) => d >= t - 30 * DAY && d < t).length;
    const after = dates.filter((d) => d >= t).length;
    const days = Math.max(1, Math.floor((Date.now() - t) / DAY));
    return { before, after, days };
  })() : null;
  const today = new Date().toISOString().slice(0, 10);
  const overdue = finding.due_date && finding.due_date < today && (finding.status === "open" || finding.status === "investigating");

  return (
    <>
      <p className="mb-3 text-sm text-muted"><Link href="/app/findings" className="transition-colors hover:text-ink">Findings</Link> <span aria-hidden className="text-line-strong">/</span> <span className="text-ink">{finding.party_type === "category" ? CATEGORIES[finding.party_ref] ?? finding.party_ref : finding.party_ref}</span></p>
      <PageHeader title={finding.title}>
        <span className="inline-flex rounded-full border border-line-strong bg-raised px-2 py-0.5"><Severity level={finding.severity} /></span>
        <Badge>{finding.confidence} confidence</Badge>
        <Badge>{finding.status}</Badge>
      </PageHeader>
      <Flash params={await searchParams} />

      <Panel title="What the records show">
        <p className="text-sm">{measured(finding)}</p>
        <dl className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-line px-3 py-2"><dt className="text-xs text-muted">Refunds on these returns</dt><dd className="tnum text-lg font-semibold">{money(finding.metrics.refunds ?? 0)}</dd></div>
          {cost && <div className="rounded-lg border border-line px-3 py-2"><dt className="text-xs text-muted">Full cost: refunds, delivery back, handling and written-off stock</dt><dd className="tnum text-lg font-semibold">{money(cost.total_cost)}</dd></div>}
          {cost && <div className="rounded-lg border border-line px-3 py-2"><dt className="text-xs text-muted">Full cost, averaged per month</dt><dd className="tnum text-lg font-semibold">{money(cost.monthly_cost)}</dd></div>}
        </dl>
        {finding.explanation && <p className="mt-3 text-sm"><span className="mr-2"><Badge tone="info">AI explanation, not verified</Badge></span>{finding.explanation}</p>}
        {missing.length > 0 && <p className="mt-3 text-sm text-muted">Gaps in the evidence: {missing.map(([k, n]) => `${n} without ${names[k]}`).join(", ")}.</p>}
      </Panel>

      <Panel title="Investigation report" action={!running && (
        <form action={investigate}><input type="hidden" name="finding_id" value={finding.id} /><SubmitButton quiet={!!draft} pending="Starting…">{draft ? "Write a new report" : "Investigate"}</SubmitButton></form>
      )}>
        {running && <><AutoRefresh /><Progress startedAt={job.started_at} typicalSeconds={40} steps={["Gathering the matching returns", "Reading the evidence", "Writing the report", "Drafting the message"]} /></>}
        {job?.status === "failed" && !running && <Notice tone="danger">{job.error ?? "The last attempt failed."} Use the button above to try again.</Notice>}
        {draft ? (
          <>
            <p className="text-xs text-muted">Written {dateTime(draft.created_at)} · AI confidence: {String(draft.report.confidence ?? "not stated")}</p>
            <p className="mt-2 text-sm">{String(draft.report.summary ?? "")}</p>
            <List title="Confirmed by the records" items={draft.report.confirmed_facts} />
            <List title="Possible explanations (hypotheses)" items={draft.report.possible_explanations} />
            <List title="Missing information" items={draft.report.missing_information} />
            <List title="Recommended next steps" items={draft.report.recommended_actions} />
            <p className="mt-4 border-t border-line pt-3 text-sm">The drafted message is <strong>{draft.status}</strong>. <Link href="/app/approvals" className="link">Open approvals</Link></p>
          </>
        ) : !running && <p className="text-sm text-muted">No report yet. Investigating produces a report and a draft message that waits for your approval.</p>}
      </Panel>

      <Panel title="Owner and follow-up" action={overdue ? <Badge tone="danger">Overdue since {day(finding.due_date)}</Badge> : finding.due_date ? <Badge>Due {day(finding.due_date)}</Badge> : undefined}>
        <form action={updateFinding} className="grid gap-4">
          <input type="hidden" name="finding_id" value={finding.id} />
          {allows(profile, "owners") ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <label><span className="label">Owner</span><input name="owner" maxLength={80} className="field" defaultValue={finding.owner ?? ""} placeholder="Who is handling this" /></label>
              <label><span className="label">Due date</span><input type="date" name="due_date" className="field" min={String(finding.created_at).slice(0, 10)} defaultValue={finding.due_date ?? ""} /></label>
            </div>
          ) : (
            <p className="text-sm text-muted">Owners and due dates are part of {featurePlanName("owners")} and above. <Link href="/app/settings#plans" className="link">See plans</Link></p>
          )}
          <label><span className="label">Action taken or note</span><textarea name="action_note" rows={2} maxLength={600} className="field" defaultValue={finding.action_note ?? ""} placeholder="Example: updated the size chart on 3 December" /></label>
          <div className="flex flex-wrap gap-2">
            <SubmitButton quiet name="status" value="open">Keep open</SubmitButton>
            <SubmitButton name="status" value="resolved">Mark resolved</SubmitButton>
            <SubmitButton quiet name="status" value="dismissed">Dismiss</SubmitButton>
          </div>
        </form>
      </Panel>

      {!allows(profile, "beforeAfter") && (impact || months.size > 1) && (
        <Panel title="Before and after tracking">
          <p className="text-sm text-muted">Comparing returns before and after the action you took is part of {featurePlanName("beforeAfter")} and Pro. <Link href="/app/settings#plans" className="link">See plans</Link></p>
        </Panel>
      )}

      {allows(profile, "beforeAfter") && impact && (
        <Panel title="Since you acted">
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line">
            <div className="bg-surface px-4 py-3"><p className="text-xs text-muted">30 days before {day(finding.acted_at)}</p><p className="tnum mt-1 text-2xl font-semibold">{impact.before}</p></div>
            <div className="bg-surface px-4 py-3"><p className="text-xs text-muted">In the {impact.days} {impact.days === 1 ? "day" : "days"} since</p><p className="tnum mt-1 text-2xl font-semibold">{impact.after}</p></div>
          </div>
          <p className="mt-3 text-xs text-muted">
            All returns for {finding.party_ref}, counted by return date. Upload newer files to fill in the days since; a change on its own does not prove the action caused it.
          </p>
        </Panel>
      )}

      {allows(profile, "beforeAfter") && months.size > 1 && (
        <Panel title={`All returns for ${finding.party_type === "category" ? CATEGORIES[finding.party_ref] : finding.party_ref} by month`}>
          <Columns name="Returns" highlightMax={false} data={[...months].sort().slice(-12).map(([label, value]) => ({ label: monthLabel(label), value }))} />
          <p className="mt-2 text-xs text-muted">Compare the months before and after an action. A change on its own does not prove the action caused it.</p>
        </Panel>
      )}

      <Panel title={`Evidence (${finding.evidence_ids.length} records)`} flush>
        <Table head={["Order", "SKU", "What was said", "Cause", "Refund", "Date"]}>
          {(evidence.data ?? []).map((r) => (
            <tr key={r.id}>
              <td className="td font-mono text-xs whitespace-nowrap">{r.order_id ?? "–"}</td>
              <td className="td font-mono text-xs">{r.sku ?? "–"}</td>
              <td className="td min-w-56">{r.reason_raw}{r.notes_raw && <span className="block text-muted">{r.notes_raw}</span>}</td>
              <td className="td"><span className="inline-flex items-center gap-2"><span aria-hidden className="h-2 w-2 shrink-0 rounded-[3px]" style={{ background: causeColor(r.category) }} />{CATEGORIES[r.category] ?? "–"}</span>{r.review_status === "pending" && r.needs_review && <span className="mt-1 block"><Badge tone="warn">unverified</Badge></span>}</td>
              <td className="td whitespace-nowrap">{money(r.refund_amount)}</td>
              <td className="td whitespace-nowrap">{day(r.incident_date)}</td>
            </tr>
          ))}
        </Table>
      </Panel>
    </>
  );
}
