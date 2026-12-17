"use server";

import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { flash } from "@/lib/flash";
import { planById } from "@/lib/plans";
import { chargeFor, safepayConfigured, safepayEnv, startCheckout } from "@/lib/safepay";
import { requireUser } from "@/lib/session";

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  return `${host.startsWith("localhost") ? "http" : "https"}://${host}`;
}

/** Pay for one month of Starter or Growth on Safepay's card page. The plan changes only after Safepay confirms. */
export async function payWithCard(form: FormData) {
  const { supabase, profile } = await requireUser();
  const plan = planById(String(form.get("plan")));
  if (!plan || plan.byRequest || !plan.price) return flash("/app/settings", "This plan can't be paid by card.", "error");
  const back = `/app/checkout?plan=${plan.id}`;
  if (!safepayConfigured()) return flash(back, "Card payments are being set up. Choose invoice for now.", "error");
  if (form.get("agree") !== "yes") return flash(back, "Tick the box to agree to the terms.", "error");
  if (profile.plan === plan.id) return flash(back, `You are already on ${plan.name}.`);

  const site = await origin();
  const charge = chargeFor(plan.price);
  let url: string;
  try {
    const order = `rs-${randomUUID()}`;
    const started = await startCheckout({
      minor: charge.minor, currency: charge.currency, orderId: order,
      redirectUrl: `${site}/api/safepay/return`, cancelUrl: `${site}${back}&cancelled=1`,
    });
    const { error } = await supabase.rpc("payment_start", {
      p_plan: plan.id, p_tracker: started.tracker, p_amount: charge.minor, p_currency: charge.currency, p_env: safepayEnv,
    });
    if (error) throw new Error(error.message);
    url = started.url;
  } catch (e) {
    console.error("safepay start", e);
    return flash(back, "Safepay could not start the payment. Nothing was charged. Please try again, or pay by invoice.", "error");
  }
  redirect(url);
}
