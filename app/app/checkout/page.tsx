import Link from "next/link";
import { redirect } from "next/navigation";
import { changePlan, requestPro, withdrawProRequest } from "@/app/app/actions";
import { SubmitButton } from "@/components/submit-button";
import { Flash, PageHeader, Panel } from "@/components/ui";
import { num } from "@/lib/format";
import { CALENDLY_URL, planById } from "@/lib/plans";
import { requireUser } from "@/lib/session";
import { chargeFor, safepayConfigured, safepayEnv } from "@/lib/safepay";
import { payWithCard } from "./actions";

// Checkout. Starter and Growth are paid by card through Safepay (when set up) or by invoice; Pro is requested and approved by us.
export default async function Checkout({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const { supabase, profile } = await requireUser();
  const plan = planById(params.plan ?? "");
  if (!plan || !plan.price) redirect("/app/settings");
  const { data: request } = plan.byRequest
    ? await supabase.from("plan_requests").select("note, created_at").eq("user_id", profile.id).eq("status", "pending").maybeSingle()
    : { data: null };
  const current = planById(profile.plan);
  const card = !plan.byRequest && safepayConfigured();
  const charge = chargeFor(plan.price);

  return (
    <>
      <PageHeader eyebrow="Plan" title={plan.byRequest ? `Request ${plan.name}` : `Upgrade to ${plan.name}`} description={plan.byRequest ? "Pro is priced for each shop. Send a request and we will agree a quote with you, then switch your account." : plan.summary} />
      <Flash params={params} />
      {profile.plan === plan.id ? (
        <Panel><p className="text-sm">You are already on {plan.name}. <Link href="/app/settings" className="link">Back to plan and settings</Link></p></Panel>
      ) : (
        <div className="grid gap-5 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <Panel title="Order summary">
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between gap-3"><dt className="text-muted">Plan</dt><dd className="font-medium">{plan.name}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-muted">Records a month</dt><dd>{plan.records == null ? "No monthly limit" : num(plan.records)}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-muted">Changing from</dt><dd>{current?.name ?? profile.plan}</dd></div>
                <div className="flex justify-between gap-3 border-t border-line pt-3 text-base font-semibold"><dt>Price</dt><dd className="tnum">{plan.byRequest ? "As agreed in your quote" : `$${plan.price}.00 a month, invoiced`}</dd></div>
              </dl>
              {plan.byRequest && (
                <p className="mt-4 text-sm text-muted">Prefer to talk first? <a href={CALENDLY_URL} target="_blank" rel="noopener noreferrer" className="link">Book a meeting</a> and we will look at your catalogue, stores and data, then send a price.</p>
              )}
              <ul className="mt-5 space-y-1.5 text-sm text-muted">{plan.includes.map((line) => <li key={line}>· {line}</li>)}</ul>
            </Panel>
          </div>
          <div className="lg:col-span-2">
            {plan.byRequest ? (
              <Panel title={request ? "Request sent" : "Send a request"}>
                {request ? (
                  <>
                    <p className="text-sm">We have your request and will reply within one working day to agree your quote. Your account switches to Pro once you accept it.</p>
                    {request.note && <p className="mt-3 rounded-lg border border-line px-3 py-2 text-sm text-muted">{request.note}</p>}
                    <form action={withdrawProRequest} className="mt-4"><SubmitButton quiet pending="Withdrawing…">Withdraw request</SubmitButton></form>
                  </>
                ) : (
                  <form action={requestPro} className="grid gap-3">
                    <label><span className="label">What should we know?</span>
                      <textarea name="note" rows={4} maxLength={1000} className="field resize-y" placeholder="For example: three Shopify stores, about 8,000 orders a month, and we want courier data connected." /></label>
                    <SubmitButton pending="Sending…">Request Pro</SubmitButton>
                    <Link href="/app/settings" className="btn-quiet">Cancel</Link>
                  </form>
                )}
              </Panel>
            ) : (
              <>
              {card && (
                <Panel title="Pay by card">
                  {params.cancelled && <p className="mb-3 rounded-lg border border-line px-3 py-2 text-sm">You left the payment page. Nothing was charged and your plan hasn&apos;t changed.</p>}
                  <p className="mb-3 text-sm text-muted">
                    Pay {charge.currency === "USD" ? `$${charge.units}` : `${charge.currency} ${num(charge.units)}`} for one month on Safepay&apos;s secure page (card, or bank account and wallets where Safepay offers them).
                    Your plan switches as soon as Safepay confirms the payment. We never see your card details.
                  </p>
                  {safepayEnv === "sandbox" && <p className="mb-3 rounded-lg border border-warn/40 px-3 py-2 text-xs text-muted">Test mode: Safepay&apos;s sandbox is connected, so use a Safepay test card. No real money moves.</p>}
                  <form action={payWithCard} className="grid gap-3">
                    <input type="hidden" name="plan" value={plan.id} />
                    <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="agree" value="yes" required className="mt-1" />I agree to the <Link href="/terms" className="link" target="_blank">terms</Link>. This pays for one month; nothing renews by itself.</label>
                    <SubmitButton pending="Opening Safepay…">Pay with Safepay</SubmitButton>
                  </form>
                </Panel>
              )}
              <div className={card ? "mt-5" : ""}>
              <Panel title={card ? "Or pay by invoice" : "How you pay"}>
                <p className="mb-3 text-sm text-muted">
                  Your account moves to {plan.name} straight away. We email an invoice for ${plan.price} to {profile.email} within one working day; pay it by card or bank transfer within 14 days.
                </p>
                <form action={changePlan} className="grid gap-3">
                  <input type="hidden" name="plan" value={plan.id} />
                  <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="agree" value="yes" required className="mt-1" />I agree to pay ${plan.price} a month by invoice, under the <Link href="/terms" className="link" target="_blank">terms</Link>.</label>
                  <SubmitButton pending="Starting…">Start {plan.name}</SubmitButton>
                  <Link href="/app/settings" className="btn-quiet">Cancel</Link>
                </form>
                <p className="mt-3 text-xs text-muted">Cancel before paying and you are not charged. You can move down or back to Trial any time from Plan and settings.</p>
              </Panel>
              </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
