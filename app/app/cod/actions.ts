"use server";

import { revalidatePath } from "next/cache";
import { flash } from "@/lib/flash";
import { money } from "@/lib/format";
import { sendConfirmation, waNumber, type WaSecret } from "@/lib/integrations/whatsapp";
import { requireUser } from "@/lib/session";

type Queue = { order_id: string; customer: string | null; value: number | null; score: number };

/** Messages buyers of pending COD orders on WhatsApp: one order, or every order scoring 30 or more. Max 50 a click. */
export async function askOnWhatsapp(form: FormData) {
  const { supabase, profile } = await requireUser();
  const one = form.get("order_id") ? String(form.get("order_id")) : null;
  const { data: secret } = await supabase.rpc("connection_secret", { p_provider: "whatsapp" });
  if (!secret) return flash("/app/cod", "Connect WhatsApp on the Connections page first.", "error");
  const { data: report } = await supabase.rpc("cod_report");
  const queue = ((report?.queue ?? []) as Queue[]).filter((q) => (one ? q.order_id === one : q.score >= 30));
  const { data: done } = await supabase.from("wa_messages").select("order_id").eq("user_id", profile.id);
  const already = new Set((done ?? []).map((d) => d.order_id));
  const todo = queue.filter((q) => one || !already.has(q.order_id)).slice(0, 50);
  let sent = 0, noNumber = 0;
  let lastError = "";
  for (const q of todo) {
    const to = waNumber(q.customer);
    if (!to) { noNumber++; continue; }
    try {
      const id = await sendConfirmation(secret as WaSecret, to, { shop: profile.company || "Our shop", order: q.order_id, amount: money(q.value) });
      await supabase.rpc("wa_record_sent", { p_order: q.order_id, p_phone: to, p_wa_id: id || null });
      sent++;
    } catch (e) {
      lastError = e instanceof Error ? e.message : "WhatsApp refused the message";
    }
  }
  revalidatePath("/app/cod");
  if (!todo.length) return flash("/app/cod", one ? "That order is no longer waiting for delivery." : "Every risky order has already been asked.");
  const parts = [`${sent} message${sent === 1 ? "" : "s"} sent`];
  if (noNumber) parts.push(`${noNumber} without a mobile number`);
  if (lastError) parts.push(`WhatsApp said: ${lastError}`);
  return flash("/app/cod", `${parts.join(". ")}. Replies show here as buyers answer.`, sent ? "notice" : "error");
}

