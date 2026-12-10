import Link from "next/link";
import { redirect } from "next/navigation";
import { changePlan } from "@/app/app/actions";
import { SubmitButton } from "@/components/submit-button";
import { Flash, PageHeader, Panel } from "@/components/ui";
import { num } from "@/lib/format";
import { CALENDLY_URL, planById } from "@/lib/plans";
import { requireUser } from "@/lib/session";

// Test-mode checkout. No payment gateway is connected: confirming switches the plan and records a test payment.
export default async function Checkout({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const { profile } = await requireUser();
  const plan = planById(params.plan ?? "");
  if (!plan || !plan.price) redirect("/app/settings");
  const current = planById(profile.plan);

  return (
    <>
      <PageHeader eyebrow="Plan" title={plan.byRequest ? `Activate your ${plan.name} quote` : `Upgrade to ${plan.name}`} description={plan.byRequest ? "Pro is priced for each shop. Use this page once we have met and agreed your quote." : plan.summary} />
      <Flash params={params} />
      {profile.plan === plan.id ? (
        <Panel><p className="text-sm">You are already on {plan.name}. <Link href="/app/settings" className="link">Back to plan and settings</Link></p></Panel>
      ) : (
        <div className="grid gap-5 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <Panel title="Order summary">
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between gap-3"><dt className="text-muted">Plan</dt><dd className="font-medium">{plan.name}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-muted">Records a month</dt><dd>{plan.records == null ? "No practical limit" : num(plan.records)}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-muted">Changing from</dt><dd>{current?.name ?? profile.plan}</dd></div>
                <div className="flex justify-between gap-3 border-t border-line pt-3 text-base font-semibold"><dt>Due today</dt><dd className="tnum">{plan.byRequest ? "As agreed in your quote" : `$${plan.price}.00 / month`}</dd></div>
              </dl>
              {plan.byRequest && (
                <p className="mt-4 text-sm text-muted">No quote yet? <a href={CALENDLY_URL} target="_blank" rel="noopener noreferrer" className="link">Book a meeting</a> and we will look at your catalogue, stores and data, then send a price.</p>
              )}
              <ul className="mt-5 space-y-1.5 text-sm text-muted">{plan.includes.map((line) => <li key={line}>· {line}</li>)}</ul>
            </Panel>
          </div>
          <div className="lg:col-span-2">
            <Panel title="Payment">
              <p className="mb-4 rounded-lg border border-warn/30 bg-warn-soft px-3 py-2.5 text-sm text-warn">
                Test mode. No payment gateway is connected and no card is needed. Pressing Payment confirmed switches your account to {plan.name} straight away. Nothing is charged.
              </p>
              <form action={changePlan} className="grid gap-2">
                <input type="hidden" name="plan" value={plan.id} />
                <input type="hidden" name="confirmed" value="yes" />
                <SubmitButton pending="Confirming…">Payment confirmed</SubmitButton>
                <Link href="/app/settings" className="btn-quiet">Cancel</Link>
              </form>
              <p className="mt-3 text-xs text-muted">You can switch back to Trial any time from Plan and settings.</p>
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}
