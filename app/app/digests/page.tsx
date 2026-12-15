import Link from "next/link";
import { SubTabs } from "@/components/nav";
import { TABS as SECTION_TABS } from "@/components/tabs";
import { digestNow } from "@/app/app/actions";
import { SubmitButton } from "@/components/submit-button";
import { Badge, Empty, Flash, Notice, PageHeader, Panel } from "@/components/ui";
import { dateTime, day, money } from "@/lib/format";
import { allows, featurePlanName } from "@/lib/plans";
import { requireUser } from "@/lib/session";

export const maxDuration = 60;

export default async function Digests({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, profile } = await requireUser();
  const { data, error } = await supabase.from("digests").select("*").eq("user_id", profile.id).order("created_at", { ascending: false }).limit(30);
  if (error) throw new Error("digests");
  const included = allows(profile, "weekly");
  return (
    <>
      <PageHeader title="Weekly summaries" description="One summary per week, Monday to Sunday, counted by the date each item came back. Written every Monday morning in your report language; writing one again for the same week replaces it.">
        {included && <form action={digestNow}><SubmitButton quiet pending="Requesting…">Write one now</SubmitButton></form>}
      </PageHeader>
      <SubTabs tabs={SECTION_TABS.findings} />
      <Flash params={await searchParams} />
      {!included && <Notice tone="info">Weekly summaries are part of {featurePlanName("weekly")} and above. <Link href="/app/settings#plans" className="underline">See plans</Link></Notice>}
      {included && !profile.monitoring_enabled && <Notice tone="warn">Monday summaries are off. <Link href="/app/settings" className="underline">Turn them on in settings.</Link></Notice>}
      {data.length ? data.map((d) => (
        <Panel key={d.id} title={`${day(d.period_start)} to ${day(d.period_end)}`} action={<Badge tone={d.trigger === "schedule" ? "info" : "neutral"}>{d.trigger === "schedule" ? "Monday summary" : "Written on request"}</Badge>}>
          <p className="text-sm leading-relaxed">{d.summary}</p>
          <p className="mt-3 text-xs text-muted">Returns dated this week: {d.metrics.this_week?.records} (week before: {d.metrics.previous_week?.records}) · Refunds {money(d.metrics.this_week?.refunds)} · written {dateTime(d.created_at)}</p>
        </Panel>
      )) : included && <Empty title="No summaries yet" body={profile.monitoring_enabled ? "The first one arrives next Monday at 09:00, or write one now." : "Monday summaries are off, so none will arrive on their own. Write one now, or turn them on in settings."} />}
    </>
  );
}
