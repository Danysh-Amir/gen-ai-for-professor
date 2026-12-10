"use server";

import { flash } from "@/lib/flash";
import { requireOwner } from "@/lib/session";

export async function toggleDrill(form: FormData) {
  const { supabase } = await requireOwner();
  const on = form.get("on") === "true";
  const { error } = await supabase.rpc("set_setting", { p_key: "failure_drill", p_value: on });
  if (error) return flash("/admin", "Could not change the drill.", "error");
  return flash("/admin", on ? "Failure drill is ON. The next analysis or investigation will fail on purpose." : "Failure drill is off.");
}

export async function saveEconomics(form: FormData) {
  const { supabase } = await requireOwner();
  const values: [string, unknown][] = [
    ["usd_pkr", Number(form.get("usd_pkr"))],
    ["fixed_costs_usd", Number(form.get("fixed_costs_usd"))],
    ["reference_price", { input_per_m: Number(form.get("input_per_m")), output_per_m: Number(form.get("output_per_m")) }],
    ["manual_minutes_per_record", Number(form.get("manual_minutes_per_record"))],
    ["hourly_cost_usd", Number(form.get("hourly_cost_usd"))],
  ];
  const fields = ["usd_pkr", "fixed_costs_usd", "input_per_m", "output_per_m", "manual_minutes_per_record", "hourly_cost_usd"];
  if (fields.some((name) => !(Number(form.get(name)) >= 0))) {
    return flash("/admin/economics", "Enter numbers of zero or more.", "error");
  }
  for (const [key, value] of values) {
    const { error } = await supabase.rpc("set_setting", { p_key: key, p_value: value });
    if (error) return flash("/admin/economics", "Could not save.", "error");
  }
  return flash("/admin/economics", "Saved.");
}

export async function decideProRequest(form: FormData) {
  const { supabase } = await requireOwner();
  const approve = form.get("approve") === "yes";
  const price = approve ? Number(form.get("price")) : null;
  if (approve && (!Number.isFinite(price) || (price ?? -1) < 0)) return flash("/admin", "Enter the agreed monthly price.", "error");
  const { error } = await supabase.rpc("decide_pro_request", { p_id: String(form.get("id")), p_approve: approve, p_price: price });
  if (error) return flash("/admin", error.message, "error");
  return flash("/admin", approve ? `Pro approved at $${price} a month. Send the first invoice and mark it below.` : "Request declined.");
}

export async function markInvoiced(form: FormData) {
  const { supabase } = await requireOwner();
  const { error } = await supabase.rpc("mark_invoiced", { p_id: String(form.get("id")) });
  if (error) return flash("/admin", "Could not mark the invoice.", "error");
  return flash("/admin", "Marked as invoiced.");
}
