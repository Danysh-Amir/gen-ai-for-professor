import Link from "next/link";
import { SubTabs } from "@/components/nav";
import { TABS as SECTION_TABS } from "@/components/tabs";
import { changePlan, deleteAccount, saveRules, saveSettings } from "@/app/app/actions";
import { RulePresets } from "@/components/rule-presets";
import { SubmitButton } from "@/components/submit-button";
import { Badge, Flash, Notice, PageHeader, Panel } from "@/components/ui";
import { CURRENCIES, day, MARKETS, num, REPORT_LANGUAGES } from "@/lib/format";
import { allows, CALENDLY_URL, checkoutHref, featurePlanName, PLANS, priceLabel } from "@/lib/plans";
import { requireUser, type Usage } from "@/lib/session";
import { redirect } from "next/navigation";
import { reconcile } from "@/lib/safepay";

type Rules = { min_records: number; sku_share_pct: number; vendor_rate_pct: number; vendor_min_price: number };
const DEFAULT_RULES: Rules = { min_records: 4, sku_share_pct: 40, vendor_rate_pct: 20, vendor_min_price: 50 };

export default async function Settings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, profile } = await requireUser();
  const confirmedNow = await reconcile(supabase, profile.id);
  if (confirmedNow.length) redirect(`/app/settings?paid=${confirmedNow[0]}`);
  const { data: pendingPay } = await supabase.from("payments").select("plan, amount_minor, currency, created_at").eq("user_id", profile.id).eq("status", "created").gte("created_at", new Date(Date.now() - 2 * 864e5).toISOString()).order("created_at", { ascending: false }).limit(1);
  const [{ data, error }, { data: saved }] = await Promise.all([
    supabase.rpc("usage_summary"),
    supabase.from("rule_settings").select("min_records, sku_share_pct, vendor_rate_pct, vendor_min_price").eq("user_id", profile.id).maybeSingle(),
  ]);
  if (error) throw new Error("usage");
  const usage = data as Usage;
  // With nothing saved, the price limit follows the shop's currency, as the rules engine does.
  const rules: Rules = saved ? { ...saved, vendor_min_price: Number(saved.vendor_min_price) }
    : { ...DEFAULT_RULES, vendor_min_price: profile.currency === "PKR" ? 5000 : 50 };
  return (
    <>
      <PageHeader title="Plan and settings" description={profile.email} />
      <SubTabs tabs={SECTION_TABS.settings} />
      <Flash params={await searchParams} />
      {(await searchParams).paid && <Notice tone="ok">Payment received through Safepay. You are now on {PLANS.find((p) => p.id === (profile.plan))?.name ?? "your new plan"} for the next month.</Notice>}
      {!(await searchParams).paid && pendingPay?.[0] && <Notice tone="info">A Safepay payment for {PLANS.find((p) => p.id === pendingPay[0].plan)?.name ?? pendingPay[0].plan} ({pendingPay[0].currency} {num(Number(pendingPay[0].amount_minor) / 100)}) hasn&apos;t been confirmed by Safepay yet. If you paid, <Link href="/app/settings" className="underline">check again</Link> in a moment; if you left the payment page, nothing was charged.</Notice>}
      <Panel title="This month" note={`Resets ${day(usage.resets)}. Your first sample file does not count.`}>
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1"><span className="num-display text-4xl font-semibold">{num(usage.used)}</span><span className="text-sm text-muted">of {num(usage.limit)} records used on {usage.label}</span><span className="num ml-auto text-sm text-accent-strong">{Math.min(100, Math.round((usage.used / usage.limit) * 100))}%</span></p>
        <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-well"><div className={`grow-x h-full rounded-full ${usage.used >= usage.limit ? "bg-danger" : "bg-[linear-gradient(90deg,#6c5cff,#c2bbff)] shadow-[0_0_16px_-4px_#8f82ff]"}`} style={{ width: `${Math.min(100, (usage.used / usage.limit) * 100)}%` }} /></div>
        {usage.used >= usage.limit && <div className="mt-3"><Notice tone="danger">You have reached your limit. New returns files are blocked until you upgrade or the month resets.</Notice></div>}
      </Panel>

      <div id="plans" className="mb-5 grid scroll-mt-6 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {PLANS.map((plan) => {
          const current = profile.plan === plan.id;
          return (
            <div key={plan.id} className={`panel lift glow flex flex-col p-5 ${current ? "ring-1 ring-accent/60 shadow-[0_0_40px_-12px_#6c5cff]" : ""}`}>
              <div className="flex items-center justify-between gap-2"><h2 className="display text-lg font-semibold">{plan.name}</h2>{current && <Badge tone="info">current</Badge>}</div>
              <p className="mt-1 flex-1 text-sm text-muted">
                {`${priceLabel(plan)}${plan.byRequest ? "" : " a month"} · ${plan.records == null ? "no monthly limit" : `${num(plan.records)} records`}`}
                {!!plan.price && <span className="block text-xs">{plan.byRequest ? "Book a call, we assess your needs and send a price" : "Upgrade or cancel any time"}</span>}
              </p>
              {!current && (plan.price === 0 ? (
                <form action={changePlan} className="mt-3"><input type="hidden" name="plan" value={plan.id} />
                  <SubmitButton quiet pending="Changing…">Switch to Trial</SubmitButton>
                </form>
              ) : plan.byRequest ? (
                <div className="mt-3 grid gap-1.5">
                  <a href={CALENDLY_URL} target="_blank" rel="noopener noreferrer" className="btn-quiet">Book a meeting</a>
                  <Link href={checkoutHref(plan.id)} className="text-center text-xs text-muted underline underline-offset-4 hover:text-ink">Already have a quote? Activate {plan.name}</Link>
                </div>
              ) : <Link href={checkoutHref(plan.id)} className="btn mt-3">Choose {plan.name}</Link>)}
            </div>
          );
        })}
      </div>

      <section id="rules" className="scroll-mt-6">
        <Panel title="Flag rules">
          <p className="mb-4 max-w-2xl text-sm text-muted">
            The limits that decide when a pattern becomes a finding. Saving recalculates your findings and scorecards straight away.
            Prices are in {profile.currency ?? "USD"}, your shop's currency.
          </p>
          {!allows(profile, "rules") && <Notice tone="info">Adjustable rules are part of {featurePlanName("rules")} and above; your findings use the default limits shown here. <Link href="#plans" className="link">See plans</Link></Notice>}
          <form action={saveRules} className="grid gap-5" key={JSON.stringify(rules)}>
            <fieldset disabled={!allows(profile, "rules")} className="contents">
            <RulePresets currency={profile.currency ?? "USD"} />
            <div className="grid gap-4 sm:grid-cols-2">
              <label><span className="label">Fewest records for a finding</span>
                <input type="number" name="min_records" min={2} max={50} defaultValue={rules.min_records} className="field" required />
                <span className="mt-1 block text-xs text-muted">2 to 50. Lower finds more, with less certainty.</span></label>
              <label><span className="label">Share of a product&apos;s returns with one cause (%)</span>
                <input type="number" name="sku_share_pct" min={10} max={90} defaultValue={rules.sku_share_pct} className="field" required />
                <span className="mt-1 block text-xs text-muted">10 to 90. A product is flagged when one cause reaches this share.</span></label>
              <label><span className="label">Vendor return rate that is too high (%)</span>
                <input type="number" name="vendor_rate_pct" min={1} max={90} defaultValue={rules.vendor_rate_pct} className="field" required />
                <span className="mt-1 block text-xs text-muted">Returned orders as a share of all the vendor&apos;s orders. Needs an orders file.</span></label>
              <label><span className="label">…for items priced at or above</span>
                <input type="number" name="vendor_min_price" min={0} step="any" defaultValue={rules.vendor_min_price} className="field" required />
                <span className="mt-1 block text-xs text-muted">Average item price, from the price column (or the refund amount when there is none).</span></label>
            </div>
            <div><SubmitButton pending="Saving and recalculating…">Save rules</SubmitButton></div>
            </fieldset>
          </form>
        </Panel>
      </section>

      <Panel title="Account">
        <form action={saveSettings} className="grid max-w-xl gap-4">
          <label><span className="label">Shop or company name</span><input name="company" className="field" defaultValue={profile.company ?? ""} maxLength={80} /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label><span className="label">Where you sell</span>
              <select name="market" className="field" defaultValue={profile.market ?? "US"}>
                {Object.entries(MARKETS).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
              </select>
              <span className="mt-1 block text-xs text-muted">Sets your sales calendar (Black Friday and Christmas, or Eid and 11.11) and how unclear dates are read.</span></label>
            <label><span className="label">Currency</span>
              <select name="currency" className="field" defaultValue={profile.currency ?? "USD"}>
                {Object.entries(CURRENCIES).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
              </select>
              <span className="mt-1 block text-xs text-muted">How amounts are shown. Use the currency your files are in; nothing is converted.</span></label>
          </div>
          <label><span className="label">Language for AI reports</span>
            <select name="report_language" className="field" defaultValue={profile.report_language ?? "English"}>
              {REPORT_LANGUAGES.map((l) => <option key={l}>{l}</option>)}
            </select>
            <span className="mt-1 block text-xs text-muted">Findings, investigation reports, draft messages and the weekly summary are written in this language. Returns are read in any language either way.</span></label>
          {allows(profile, "weekly")
            ? <label className="flex gap-2 text-sm"><input type="checkbox" name="monitoring" defaultChecked={profile.monitoring_enabled} className="mt-0.5" />Write me a summary every Monday</label>
            : <p className="text-sm text-muted">A weekly summary every Monday is part of {featurePlanName("weekly")} and above.</p>}
          <div><SubmitButton pending="Saving…">Save</SubmitButton></div>
        </form>
      </Panel>

      {profile.role !== "owner" && (
        <Panel title="Delete account">
          <form action={deleteAccount} className="grid max-w-xl gap-3">
            <p className="text-sm text-muted">Deletes every file you uploaded, every record, finding and draft, and your sign-in. This cannot be undone. To keep a copy, export your data first.</p>
            <label><span className="label">Type DELETE to confirm</span><input name="confirm" className="field" autoComplete="off" placeholder="DELETE" /></label>
            <div><SubmitButton quiet pending="Deleting…">Delete my account</SubmitButton></div>
          </form>
        </Panel>
      )}
    </>
  );
}
