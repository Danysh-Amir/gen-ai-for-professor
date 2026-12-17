import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase";

// Safepay hosted checkout (https://getsafepay.com), the Pakistani card gateway.
// Flow: create a payment session (tracker) -> get a short-lived checkout token -> send the customer to Safepay's page
// -> Safepay sends them back with ?tracker= -> we ask Safepay ourselves whether it was paid before changing anything.
// Environment: SAFEPAY_ENV (sandbox | production), SAFEPAY_API_KEY, SAFEPAY_SECRET_KEY, SAFEPAY_CONFIRM_KEY.
// Optional: SAFEPAY_CURRENCY (default PKR) and SAFEPAY_USD_RATE (rupees per dollar, default 280).

const ENV = process.env.SAFEPAY_ENV === "production" ? "production" : "sandbox";
const API = ENV === "production" ? "https://api.getsafepay.com" : "https://sandbox.api.getsafepay.com";
const CHECKOUT = ENV === "production" ? "https://getsafepay.com/embedded/" : "https://sandbox.api.getsafepay.com/embedded/";

export const safepayEnv = ENV;
export const safepayConfigured = () =>
  !!(process.env.SAFEPAY_API_KEY && process.env.SAFEPAY_SECRET_KEY && process.env.SAFEPAY_CONFIRM_KEY);

export const currency = () => (process.env.SAFEPAY_CURRENCY || "PKR").toUpperCase();
const rate = () => {
  const r = Number(process.env.SAFEPAY_USD_RATE);
  return Number.isFinite(r) && r > 0 ? r : 280;
};
/** The plan's dollar price in the charging currency, in whole units (rupees rounded up to the next 10). */
export function chargeFor(priceUsd: number) {
  const cur = currency();
  const units = cur === "USD" ? priceUsd : Math.ceil((priceUsd * rate()) / 10) * 10;
  return { currency: cur, units, minor: Math.round(units * 100) };
}

async function call(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", "x-sfpy-merchant-secret": process.env.SAFEPAY_SECRET_KEY ?? "", ...(init.headers ?? {}) },
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = body?.status?.errors?.join?.(", ") || body?.message || `HTTP ${res.status}`;
    throw new Error(`Safepay: ${msg}`);
  }
  return body;
}

/** Starts a payment and returns the tracker plus the URL of Safepay's checkout page. */
export async function startCheckout(opts: { minor: number; currency: string; orderId: string; redirectUrl: string; cancelUrl: string }) {
  const session = await call("/order/payments/v3/", {
    method: "POST",
    body: JSON.stringify({
      merchant_api_key: process.env.SAFEPAY_API_KEY,
      intent: "CYBERSOURCE",
      mode: "payment",
      currency: opts.currency,
      amount: opts.minor,
      metadata: { source: "hosted", order_id: opts.orderId },
    }),
  });
  const tracker: string | undefined = session?.data?.tracker?.token;
  if (!tracker) throw new Error("Safepay did not return a payment reference.");
  const passport = await call("/client/passport/v1/token", { method: "POST" });
  const tbt: string | undefined = typeof passport?.data === "string" ? passport.data : passport?.data?.token;
  if (!tbt) throw new Error("Safepay did not return a checkout token.");
  const q = new URLSearchParams({
    environment: ENV, tracker, tbt, source: "hosted", order_id: opts.orderId,
    redirect_url: opts.redirectUrl, cancel_url: opts.cancelUrl,
  });
  return { tracker, url: `${CHECKOUT}?${q.toString()}` };
}

/** Asks Safepay directly whether a payment finished. We never trust the browser or a webhook body for this. */
export async function isPaid(tracker: string) {
  const r = await call(`/reporter/api/v1/payments/${encodeURIComponent(tracker)}`);
  const t = r?.data?.tracker ?? r?.data;
  const paid = t?.state === "TRACKER_ENDED";
  if (!paid) console.log("safepay state", tracker, t?.state ?? JSON.stringify(r).slice(0, 300));
  return paid;
}

export const TRACKER = /^track_[0-9a-f-]{36}$/;

/** Marks the payment paid (or failed) and switches the plan, using the server-only confirmation key. */
export async function confirm(tracker: string, paid: boolean) {
  const anon = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
  const { data, error } = await anon.rpc("payment_confirm", { p_tracker: tracker, p_key: process.env.SAFEPAY_CONFIRM_KEY ?? "", p_paid: paid });
  if (error) throw new Error(error.message);
  return data as { ok: boolean; plan?: string; already?: boolean; reason?: string };
}

/**
 * Safepay doesn't always send the customer back (they may close the tab on its success page), and the webhook is
 * optional. So the plan page asks Safepay about this customer's unconfirmed payments from the last two days.
 * Returns the plans that were confirmed now.
 */
export async function reconcile(supabase: { from: (t: string) => any }, userId: string): Promise<string[]> {
  if (!safepayConfigured()) return [];
  const since = new Date(Date.now() - 2 * 864e5).toISOString();
  const { data } = await supabase.from("payments").select("tracker, plan").eq("user_id", userId).eq("status", "created").gte("created_at", since).order("created_at", { ascending: false }).limit(5);
  const confirmed: string[] = [];
  for (const p of (data ?? []) as { tracker: string; plan: string }[]) {
    try {
      if (await isPaid(p.tracker)) {
        const r = await confirm(p.tracker, true);
        if (r.ok && !r.already) confirmed.push(p.plan);
      }
    } catch (e) {
      console.error("safepay reconcile", p.tracker, e);
    }
  }
  return confirmed;
}
