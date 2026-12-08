import { changePlan, saveSettings } from "@/app/app/actions";
import { SubmitButton } from "@/components/submit-button";
import { Badge, Flash, Notice, PageHeader, Panel } from "@/components/ui";
import { day, num } from "@/lib/format";
import { PLANS } from "@/lib/plans";
import { requireUser, type Usage } from "@/lib/session";

export default async function Settings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, profile } = await requireUser();
  const { data, error } = await supabase.rpc("usage_summary");
  if (error) throw new Error("usage");
  const usage = data as Usage;
  return (
    <>
      <PageHeader title="Plan and settings" description={profile.email} />
      <Flash params={await searchParams} />
      <Panel title="This month">
        <p className="text-sm">{num(usage.used)} of {num(usage.limit)} records used on {usage.label}. Resets {day(usage.resets)}.</p>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line-strong"><div className={`h-full rounded-full ${usage.used >= usage.limit ? "bg-danger" : "bg-accent"}`} style={{ width: `${Math.min(100, (usage.used / usage.limit) * 100)}%` }} /></div>
        {usage.used >= usage.limit && <div className="mt-3"><Notice tone="danger">You have reached your limit. New returns files are blocked until you upgrade or the month resets.</Notice></div>}
      </Panel>
      <div className="mb-4 grid gap-4 sm:grid-cols-2">
        {PLANS.map((plan) => (
          <div key={plan.id} className={`panel p-5 ${profile.plan === plan.id ? "ring-1 ring-accent/40" : ""}`}>
            <div className="flex items-center justify-between"><h2 className="text-sm font-semibold">{plan.name}</h2>{profile.plan === plan.id && <Badge tone="info">current</Badge>}</div>
            <p className="mt-1 text-sm text-muted">${plan.price} a month · {num(plan.records)} records{plan.price > 0 && " · test checkout, no money taken"}</p>
            {profile.plan !== plan.id && (
              <form action={changePlan} className="mt-3"><input type="hidden" name="plan" value={plan.id} />
                <SubmitButton quiet={plan.id === "starter"} pending="Changing…">{plan.id === "growth" ? "Upgrade (test checkout)" : "Switch to Starter"}</SubmitButton>
              </form>
            )}
          </div>
        ))}
      </div>
      <Panel title="Account">
        <form action={saveSettings} className="grid max-w-md gap-4">
          <label><span className="label">Shop or company name</span><input name="company" className="field" defaultValue={profile.company ?? ""} maxLength={80} /></label>
          <label className="flex gap-2 text-sm"><input type="checkbox" name="monitoring" defaultChecked={profile.monitoring_enabled} className="mt-0.5" />Write me a summary every Monday</label>
          <div><SubmitButton pending="Saving…">Save</SubmitButton></div>
        </form>
      </Panel>
    </>
  );
}
