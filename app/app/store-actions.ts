"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";

// Store operations: sales, catalogue, stock, costs, COD. Row level security backs every write.

function go(to: string, message: string, kind: "error" | "notice" = "notice"): never {
  redirect(`${to}${to.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(message)}`);
}

const text = (f: FormData, k: string, max = 120) => String(f.get(k) ?? "").trim().slice(0, max);
const amount = (f: FormData, k: string) => {
  const v = text(f, k, 20);
  if (v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
};
const whole = (f: FormData, k: string, fallback: number, min = 0, max = 100000) => {
  const n = Math.round(Number(text(f, k, 12)));
  return Number.isFinite(n) && text(f, k) !== "" ? Math.min(max, Math.max(min, n)) : fallback;
};

function refresh() {
  for (const p of ["/app", "/app/profit", "/app/sales", "/app/products", "/app/stock", "/app/cod", "/app/couriers", "/app/partners", "/app/findings"]) revalidatePath(p);
}

export async function addSale(form: FormData) {
  const { supabase, profile } = await requireUser();
  const sale = {
    order_id: text(form, "order_id", 80) || `M-${Date.now().toString(36).toUpperCase()}`,
    sku: text(form, "sku", 80),
    quantity: text(form, "quantity", 6),
    price: text(form, "price", 20),
    discount: text(form, "discount", 20),
    delivery_charge: text(form, "delivery_charge", 20),
    shipping_cost: text(form, "shipping_cost", 20),
    payment_method: text(form, "payment_method", 10),
    city: text(form, "city", 80),
    outcome: text(form, "outcome", 12),
    order_date: text(form, "order_date", 10),
    rider_ref: text(form, "rider_ref", 80),
    customer_ref: text(form, "customer_ref", 80),
  };
  if (!sale.sku) go("/app/sales/new", "Choose a product.", "error");
  const { data: product } = await supabase.from("products").select("price, vendor_ref").eq("user_id", profile.id).eq("sku", sale.sku).maybeSingle();
  const { error } = await supabase.rpc("add_sale", { p: { ...sale, price: sale.price || product?.price || "", vendor_ref: product?.vendor_ref ?? "" } });
  if (error) go("/app/sales/new", error.message, "error");
  refresh();
  go(form.get("again") ? "/app/sales/new" : "/app/sales", `Sale ${sale.order_id} recorded.`);
}

export async function setOutcome(form: FormData) {
  const { supabase } = await requireUser();
  const back = text(form, "back", 200) || "/app/sales";
  const { error } = await supabase.rpc("set_order_outcome", { p_order: text(form, "order_id", 80), p_outcome: text(form, "outcome", 12) });
  if (error) go(back, error.message, "error");
  refresh();
  go(back, "Order updated.");
}

export async function markRemitted(form: FormData) {
  const { supabase } = await requireUser();
  const courier = text(form, "courier", 80);
  const { data, error } = await supabase.rpc("mark_remitted", { p_courier: courier });
  if (error) go("/app/cod", error.message, "error");
  refresh();
  go("/app/cod", `Marked ${data ?? 0} orders from ${courier} as paid.`);
}

export async function saveProduct(form: FormData) {
  const { supabase, profile } = await requireUser();
  const sku = text(form, "sku", 80);
  const name = text(form, "name", 120);
  if (!sku || !name) go("/app/products/new", "SKU and name are required.", "error");
  const row = {
    user_id: profile.id, sku, name,
    category: text(form, "category", 60) || null,
    vendor_ref: text(form, "vendor_ref", 80) || null,
    unit_cost: amount(form, "unit_cost") ?? 0,
    price: amount(form, "price") ?? 0,
    packaging_cost: amount(form, "packaging_cost") ?? 0,
    lead_time_days: whole(form, "lead_time_days", 14, 0, 365),
    safety_days: whole(form, "safety_days", 7, 0, 365),
    is_demo: false,
    updated_at: new Date().toISOString(),
  };
  const { error } = await supabase.from("products").upsert(row, { onConflict: "user_id,sku" });
  if (error) go(`/app/products/${encodeURIComponent(sku)}`, error.message, "error");
  const opening = whole(form, "opening_stock", 0, 0, 1000000);
  if (opening > 0) await supabase.from("stock_movements").insert({ user_id: profile.id, sku, quantity: opening, kind: "opening", note: "Opening stock" });
  refresh();
  go(`/app/products/${encodeURIComponent(sku)}`, "Product saved.");
}

export async function deleteProduct(form: FormData) {
  const { supabase, profile } = await requireUser();
  const sku = text(form, "sku", 80);
  const { error } = await supabase.from("products").delete().eq("user_id", profile.id).eq("sku", sku);
  if (error) go(`/app/products/${encodeURIComponent(sku)}`, error.message, "error");
  refresh();
  go("/app/products", `${sku} removed from the catalogue. Its sales history stays.`);
}

export async function recordStock(form: FormData) {
  const { supabase, profile } = await requireUser();
  const back = text(form, "back", 200) || "/app/stock";
  const sku = text(form, "sku", 80);
  const kind = text(form, "kind", 12) === "adjustment" ? "adjustment" : "received";
  const quantity = Math.round(Number(text(form, "quantity", 10)));
  if (!sku || !Number.isFinite(quantity) || quantity === 0) go(back, "Enter a product and a quantity.", "error");
  if (kind === "received" && quantity < 0) go(back, "Received stock must be a positive number. Use an adjustment to remove units.", "error");
  const { error } = await supabase.from("stock_movements").insert({
    user_id: profile.id, sku, quantity, kind, note: text(form, "note", 200) || null, moved_at: text(form, "moved_at", 10) || undefined,
  });
  if (error) go(back, error.message, "error");
  refresh();
  go(back, `${kind === "received" ? "Received" : "Adjusted"} ${Math.abs(quantity)} units of ${sku}.`);
}

export async function saveCosts(form: FormData) {
  const { supabase, profile } = await requireUser();
  const pct = (k: string, d: number) => Math.min(100, amount(form, k) ?? d);
  const { error } = await supabase.from("cost_settings").upsert({
    user_id: profile.id,
    platform_fee_pct: pct("platform_fee_pct", 0),
    cod_fee_pct: pct("cod_fee_pct", 0),
    default_shipping_cost: amount(form, "default_shipping_cost") ?? 0,
    reverse_shipping_cost: amount(form, "reverse_shipping_cost") ?? 0,
    return_handling_cost: amount(form, "return_handling_cost") ?? 0,
    writeoff_pct: pct("writeoff_pct", 100),
    updated_at: new Date().toISOString(),
  });
  if (error) go("/app/costs", error.message, "error");
  refresh();
  go("/app/costs", "Cost assumptions saved. Profit figures now use them.");
}

export async function addFixedCost(form: FormData) {
  const { supabase, profile } = await requireUser();
  const label = text(form, "label", 80);
  const value = amount(form, "amount");
  const month = text(form, "month", 7);
  if (!label || value == null || !/^\d{4}-\d{2}$/.test(month)) go("/app/costs", "Enter a month, a label and an amount.", "error");
  const { error } = await supabase.from("fixed_costs").insert({ user_id: profile.id, label, amount: value, month: `${month}-01` });
  if (error) go("/app/costs", error.message, "error");
  refresh();
  go("/app/costs", `${label} added.`);
}

export async function deleteFixedCost(form: FormData) {
  const { supabase, profile } = await requireUser();
  await supabase.from("fixed_costs").delete().eq("user_id", profile.id).eq("id", text(form, "id", 40));
  refresh();
  go("/app/costs", "Cost removed.");
}

export async function loadDemoStore() {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("load_demo_store");
  if (error) go("/app/profit", error.message, "error");
  refresh();
  go("/app/profit", `Demo store loaded: ${(data as { orders: number } | null)?.orders ?? 0} orders across 15 months. Remove it any time from Costs.`);
}

export async function clearDemoStore() {
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("clear_demo_store");
  if (error) go("/app/costs", error.message, "error");
  refresh();
  go("/app/costs", "Demo store removed. Your own data is untouched.");
}
