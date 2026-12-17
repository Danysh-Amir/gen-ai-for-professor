import { type NextRequest } from "next/server";
import { flash } from "@/lib/flash";
import { confirm, isPaid, safepayConfigured, TRACKER } from "@/lib/safepay";
import { db } from "@/lib/supabase";

// Safepay sends the customer back here with ?tracker=. We confirm with Safepay ourselves before changing the plan.
export async function GET(request: NextRequest) {
  const tracker = request.nextUrl.searchParams.get("tracker") ?? "";
  if (!safepayConfigured() || !TRACKER.test(tracker)) return flash("/app/settings", "That payment link isn't valid.", "error");
  const supabase = await db();
  const { data: mine } = await supabase.from("payments").select("plan, status").eq("tracker", tracker).maybeSingle();
  if (!mine) return flash("/app/settings", "We couldn't find that payment on your account.", "error");
  let result;
  try {
    result = await confirm(tracker, await isPaid(tracker));
  } catch (e) {
    console.error("safepay return", e);
    return flash(`/app/checkout?plan=${mine.plan}`, "We couldn't confirm the payment with Safepay yet. If you were charged, your plan switches as soon as Safepay confirms it.", "error");
  }
  if (!result.ok) return flash(`/app/checkout?plan=${mine.plan}`, "Safepay hasn't confirmed this payment, so your plan hasn't changed. Nothing is charged for an unfinished payment.", "error");
  return flash("/app/settings", `Payment received. You are now on ${mine.plan === "growth" ? "Growth" : "Starter"} for the next month.`);
}
