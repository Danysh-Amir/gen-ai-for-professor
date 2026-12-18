import Link from "next/link";
import { decideDraft } from "@/app/app/actions";
import { CopyButton } from "@/components/copy-button";
import { SubmitButton } from "@/components/submit-button";
import { Badge, Empty, Flash, Initials, PageHeader, Panel, Stats } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { requireUser } from "@/lib/session";

export default async function Approvals({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, profile } = await requireUser();
  const { data, error } = await supabase.from("drafts").select("*, findings(id, title)").eq("user_id", profile.id).order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error("drafts");
  const pending = data.filter((d) => d.status === "pending");
  const decided = data.filter((d) => d.status !== "pending");
  return (
    <>
      <PageHeader title="Approvals" description="Drafted messages wait here. Nothing is ever sent by ReturnSignal; approving marks the text as ready for you to send." />
      <Flash params={await searchParams} />
      <Stats items={[
        { label: "Waiting for you", value: String(pending.length), tone: pending.length ? "warn" : "ok", note: pending.length ? "drafts to approve or reject" : "All caught up" },
        { label: "Approved", value: String(decided.filter((d) => d.status === "approved").length), tone: "ok", note: `${decided.filter((d) => d.edited_message).length} edited before approving` },
        { label: "Rejected", value: String(decided.filter((d) => d.status === "rejected").length), tone: "danger", note: "kept for the record" },
      ]} />
      {!pending.length && <Empty title="Nothing waiting for you" body="Investigate a finding to get a draft." href="/app/findings" cta="Open findings" />}
      {pending.map((d) => (
        <Panel key={d.id} className="glow" title={`To: ${d.recipient ?? "Internal team"}`} action={<Badge tone="warn">pending</Badge>}>
          <p className="mb-4 flex items-center gap-3 text-sm text-muted"><Initials text={d.recipient ?? "Internal team"} /><span>About <Link className="link" href={`/app/findings/${d.findings?.id}`}>{d.findings?.title}</Link> · drafted {dateTime(d.created_at)}</span></p>
          <form action={decideDraft} className="grid gap-3">
            <input type="hidden" name="draft_id" value={d.id} />
            <label><span className="label">Message (edit as needed)</span><textarea name="message" rows={8} spellCheck maxLength={4000} required className="field" defaultValue={d.message} /></label>
            <label><span className="label">Your note (optional)</span><input name="note" maxLength={500} className="field" /></label>
            <div className="flex flex-wrap gap-2"><SubmitButton name="decision" value="approved">Approve</SubmitButton><SubmitButton quiet name="decision" value="rejected">Reject</SubmitButton></div>
            <p className="text-xs text-muted">After you approve, the final text appears below with a copy button, ready to paste into email or WhatsApp.</p>
          </form>
        </Panel>
      ))}
      {decided.length > 0 && <h2 className="display mt-10 mb-4 text-lg font-semibold">Decided</h2>}
      {decided.map((d) => (
        <Panel key={d.id}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="flex items-center gap-3"><span className={`h-2 w-2 rounded-full ${d.status === "approved" ? "bg-ok shadow-[0_0_10px_var(--color-ok)]" : "bg-line-strong"}`} />{d.findings?.title}</span><Badge tone={d.status === "approved" ? "ok" : "neutral"}>{d.status}{d.edited_message ? ", edited" : ""}</Badge></div>
          <p className="mt-1 text-xs text-muted">{dateTime(d.decided_at)}{d.decision_note ? ` · ${d.decision_note}` : ""}</p>
          <details className="mt-2 text-sm"><summary className="cursor-pointer text-accent">Show message</summary><p className="mt-2 whitespace-pre-wrap select-all">{d.edited_message ?? d.message}</p><div className="mt-3"><CopyButton text={d.edited_message ?? d.message} /></div></details>
        </Panel>
      ))}
    </>
  );
}
