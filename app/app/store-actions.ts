"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { flash } from "@/lib/flash";
import { requireUser } from "@/lib/session";

// Store operations: sales, catalogue, stock, costs, COD. Row level security backs every write.

/** Goes to a page and shows a message there, with an Undo button when the change can be undone. */
async function go(to: string, message: string, kind: "error" | "notice" = "notice", undo?: string | null): Promise<never> {
  return flash(to, message, kind, undo);
}

type Client = Awaited<ReturnType<typeof requireUser>>["supabase"];

/** The newest activity entry of a kind, so a notice can offer to undo it. */
async function lastChange(supabase: Client, userId: string, action: string) {
  const { data } = await supabase.from("activity_log").select("id").eq("user_id", userId).eq("action", action).is("undone_at", null)
    .gte("at", new Date(Date.now() - 60_000).toISOString()).order("at", { ascending: false }).limit(1).maybeSingle();
  return (data?.id as string | undefined) ?? null;
}

/** The page the person came from, without old notices, for actions shared across pages. */
async function cameFrom(fallback: string) {
  const ref = (await headers()).get("referer");
  if (!ref) return fallback;
  try {
    const url = new URL(ref);
    if (!url.pathname.startsWith("/app")) return fallback;
    for (const k of ["notice", "error", "undo", "flash"]) url.searchParams.delete(k);
    return `${url.pathname}${url.search}`;
  } catch {
    return fallback;
  }
}

const text = (f: FormData, k: string, max = 120) => String(f.get(k) ?? "").trim().slice(0, max);

/** Reads a number and sends the person back with a clear message when it is missing or out of range. Never changes the value. */
async function checked(f: FormData, k: string, label: string, back: string, o: { min?: number; max?: number; fallback?: number; integer?: boolean } = {}) {
  const raw = text(f, k, 20);
  if (raw === "") {
    if (o.fallback !== undefined) return o.fallback;
    return go(back, `${label} is required.`, "error");
  }
  const n = Number(raw);
  const min = o.min ?? 0;
  if (!Number.isFinite(n)) return go(back, `${label} must be a number.`, "error");
  if (o.integer && !Number.isInteger(n)) return go(back, `${label} must be a whole number.`, "error");
  if (n < min) return go(back, min === 0 ? `${label} cannot be negative.` : `${label} must be at least ${min}.`, "error");
  if (o.max !== undefined && n > o.max) return go(back, `${label} cannot be more than ${o.max}.`, "error");
  return Math.round(n * 100) / 100;
}

/** Today as YYYY-MM-DD, with a day of slack for time zones ahead of the server. */
const latestAllowedDate = () => new Date(Date.now() + 36 * 3600 * 1000).toISOString().slice(0, 10);

async function checkedDate(f: FormData, k: string, label: string, back: string) {
  const v = text(f, k, 10);
  if (!v) return "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) return go(back, `${label} is not a valid date.`, "error");
  if (v > latestAllowedDate()) return go(back, `${label} cannot be in the future.`, "error");
  if (v < "2000-01-01") return go(back, `${label} looks too far in the past.`, "error");
  return v;
}

function refresh() {
  for (const p of ["/app", "/app/profit", "/app/sales", "/app/products", "/app/stock", "/app/cod", "/app/couriers", "/app/partners", "/app/findings"]) revalidatePath(p);
}

/** Reads and checks the sale form. The database checks the same rules again. */
async function saleFrom(form: FormData, back: string, supabase: Client, userId: string) {
  const sku = text(form, "sku", 80);
  if (!sku) return go(back, "Choose a product.", "error");
  const { data: product } = await supabase.from("products").select("price, vendor_ref").eq("user_id", userId).eq("sku", sku).maybeSingle();
  const quantity = await checked(form, "quantity", "Quantity", back, { min: 1, max: 10000, fallback: 1, integer: true });
  const price = await checked(form, "price", "Price", back, { max: 10_000_000, fallback: Number(product?.price ?? 0) });
  const discount = await checked(form, "discount", "Discount", back, { max: 10_000_000, fallback: 0 });
  const delivery = await checked(form, "delivery_charge", "Delivery charged to the customer", back, { max: 1_000_000, fallback: 0 });
  const shipping = text(form, "shipping_cost", 20) === "" ? "" : String(await checked(form, "shipping_cost", "What the courier charges you", back, { max: 1_000_000 }));
  if (discount > quantity * price + delivery) return go(back, "The discount is bigger than the order total.", "error");
  return {
    order_id: text(form, "order_id", 80),
    sku,
    quantity: String(quantity),
    price: String(price),
    discount: String(discount),
    delivery_charge: String(delivery),
    shipping_cost: shipping,
    payment_method: text(form, "payment_method", 10),
    city: text(form, "city", 80),
    outcome: text(form, "outcome", 12),
    order_date: await checkedDate(form, "order_date", "Order date", back),
    rider_ref: text(form, "rider_ref", 80),
    customer_ref: text(form, "customer_ref", 80),
    vendor_ref: (product?.vendor_ref as string | null) ?? "",
  };
}

export async function addSale(form: FormData) {
  const { supabase, profile } = await requireUser();
  const back = "/app/sales/new";
  const sale = await saleFrom(form, back, supabase, profile.id);
  if (!sale.order_id) sale.order_id = `M-${Date.now().toString(36).toUpperCase()}`;
  const { error } = await supabase.rpc("add_sale", { p: sale });
  if (error) return go(back, error.message, "error");
  refresh();
  return go(form.get("again") ? "/app/sales/new" : "/app/sales", `Sale ${sale.order_id} recorded.`, "notice", await lastChange(supabase, profile.id, "sale_added"));
}

export async function updateSale(form: FormData) {
  const { supabase, profile } = await requireUser();
  const orderId = text(form, "order_id", 80);
  const back = `/app/sales/edit?order=${encodeURIComponent(orderId)}&sku=${encodeURIComponent(text(form, "sku", 80))}`;
  const sale = await saleFrom(form, back, supabase, profile.id);
  const { error } = await supabase.rpc("update_sale", { p: sale });
  if (error) return go(back, error.message, "error");
  refresh();
  return go("/app/sales", `Sale ${orderId} updated.`, "notice", await lastChange(supabase, profile.id, "sale_edited"));
}

export async function deleteSale(form: FormData) {
  const { supabase } = await requireUser();
  const orderId = text(form, "order_id", 80);
  const { data, error } = await supabase.rpc("delete_sale", { p_order: orderId, p_sku: text(form, "sku", 80) });
  if (error) return go("/app/sales", error.message, "error");
  refresh();
  return go("/app/sales", `Sale ${orderId} deleted.`, "notice", data as string);
}

export async function undoChange(form: FormData) {
  const { supabase } = await requireUser();
  const back = await cameFrom("/app/activity");
  const id = text(form, "id", 40);
  const { data: entry } = await supabase.from("activity_log").select("action, summary").eq("id", id).maybeSingle();
  // Accepted review suggestions go back into the queue through their own function.
  const { data, error } = entry?.action === "review_accepted"
    ? await supabase.rpc("undo_review_accept", { p_id: id }).then((r) => ({ ...r, data: entry.summary }))
    : await supabase.rpc("undo_activity", { p_id: id });
  if (error) return go(back, error.message, "error");
  refresh();
  revalidatePath("/app/activity");
  return go(back, `Undone: ${String(data ?? "the change")}.`);
}

export async function setOutcome(form: FormData) {
  const { supabase, profile } = await requireUser();
  const back = text(form, "back", 200) || "/app/sales";
  const { error } = await supabase.rpc("set_order_outcome", { p_order: text(form, "order_id", 80), p_outcome: text(form, "outcome", 12) });
  if (error) return go(back, error.message, "error");
  refresh();
  return go(back, "Order updated.", "notice", await lastChange(supabase, profile.id, "outcome_changed"));
}

export async function markRemitted(form: FormData) {
  const { supabase, profile } = await requireUser();
  const courier = text(form, "courier", 80);
  const { data, error } = await supabase.rpc("mark_remitted", { p_courier: courier });
  if (error) return go("/app/cod", error.message, "error");
  refresh();
  return go("/app/cod", `Marked ${data ?? 0} orders from ${courier} as paid.`, "notice", await lastChange(supabase, profile.id, "cod_paid"));
}

export async function saveProduct(form: FormData) {
  const { supabase, profile } = await requireUser();
  const sku = text(form, "sku", 80);
  const name = text(form, "name", 120);
  const creating = text(form, "mode", 10) === "create";
  const back = creating ? "/app/products/new" : `/app/products/${encodeURIComponent(sku)}`;
  if (!sku || !name) return go(back, "SKU and name are required.", "error");
  if (creating) {
    const { data: existing } = await supabase.from("products").select("name").eq("user_id", profile.id).eq("sku", sku).maybeSingle();
    if (existing) return go(back, `SKU ${sku} is already in your catalogue as "${existing.name}". Open it from Products to change it, or use a different SKU.`, "error");
  }
  const row = {
    user_id: profile.id, sku, name,
    category: text(form, "category", 60) || null,
    vendor_ref: text(form, "vendor_ref", 80) || null,
    unit_cost: await checked(form, "unit_cost", "Unit cost", back, { max: 10_000_000 }),
    price: await checked(form, "price", "Selling price", back, { max: 10_000_000 }),
    packaging_cost: await checked(form, "packaging_cost", "Packaging per order", back, { max: 1_000_000, fallback: 0 }),
    lead_time_days: await checked(form, "lead_time_days", "Vendor lead time", back, { max: 365, fallback: 14, integer: true }),
    safety_days: await checked(form, "safety_days", "Safety stock", back, { max: 365, fallback: 7, integer: true }),
    is_demo: false,
    updated_at: new Date().toISOString(),
  };
  const opening = await checked(form, "opening_stock", "Units in stock now", back, { max: 1_000_000, fallback: 0, integer: true });
  const { error } = creating
    ? await supabase.from("products").insert(row)
    : await supabase.from("products").upsert(row, { onConflict: "user_id,sku" });
  if (error) return go(back, error.code === "23505" ? `SKU ${sku} is already in your catalogue.` : error.message, "error");
  let backdated = 0;
  if (!creating && form.get("backdate")) {
    const { data: n } = await supabase.rpc("apply_cost_to_past", { p_sku: sku });
    backdated = Number(n ?? 0);
  }
  if (opening > 0) await supabase.from("stock_movements").insert({ user_id: profile.id, sku, quantity: opening, kind: "opening", note: "Opening stock" });
  refresh();
  const saved = creating ? "Product added." : backdated ? `Product saved. The new unit cost now applies to ${backdated} past orders too.` : "Product saved. Past sales keep the cost they were sold at.";
  return go(`/app/products/${encodeURIComponent(sku)}`, saved, "notice", creating ? null : await lastChange(supabase, profile.id, backdated ? "cost_backdated" : "product_changed"));
}

export async function deleteProduct(form: FormData) {
  const { supabase, profile } = await requireUser();
  const sku = text(form, "sku", 80);
  const { error } = await supabase.from("products").delete().eq("user_id", profile.id).eq("sku", sku);
  if (error) return go(`/app/products/${encodeURIComponent(sku)}`, error.message, "error");
  refresh();
  return go("/app/products", `${sku} removed from the catalogue. Its sales history stays.`, "notice", await lastChange(supabase, profile.id, "product_removed"));
}

export async function recordStock(form: FormData) {
  const { supabase, profile } = await requireUser();
  const back = text(form, "back", 200) || "/app/stock";
  const sku = text(form, "sku", 80);
  const kind = text(form, "kind", 12) === "adjustment" ? "adjustment" : "received";
  const quantity = Number(text(form, "quantity", 10));
  if (!sku || !Number.isInteger(quantity) || quantity === 0) return go(back, "Enter a product and a whole number of units.", "error");
  if (kind === "received" && quantity < 0) return go(back, "Received stock must be a positive number. Use an adjustment to remove units.", "error");
  const movedAt = await checkedDate(form, "moved_at", "Date", back);
  const { error } = await supabase.rpc("record_stock", {
    p_sku: sku, p_quantity: quantity, p_kind: kind, p_note: text(form, "note", 200), p_date: movedAt || null,
  });
  if (error) return go(back, error.message, "error");
  refresh();
  return go(back, `${kind === "received" ? "Received" : "Adjusted"} ${Math.abs(quantity)} units of ${sku}.`, "notice", await lastChange(supabase, profile.id, "stock_moved"));
}

export async function removeStockMove(form: FormData) {
  const { supabase, profile } = await requireUser();
  const back = text(form, "back", 200) || "/app/stock";
  const { error } = await supabase.rpc("remove_stock_move", { p_id: text(form, "id", 40) });
  if (error) return go(back, error.message, "error");
  refresh();
  return go(back, "Stock move removed.", "notice", await lastChange(supabase, profile.id, "stock_move_removed"));
}

export async function saveCosts(form: FormData) {
  const { supabase, profile } = await requireUser();
  const back = "/app/costs";
  const pct = async (k: string, label: string, d: number) => await checked(form, k, label, back, { max: 100, fallback: d });
  const cost = async (k: string, label: string) => await checked(form, k, label, back, { max: 1_000_000, fallback: 0 });
  const { error } = await supabase.from("cost_settings").upsert({
    user_id: profile.id,
    platform_fee_pct: await pct("platform_fee_pct", "Marketplace or platform fee", 0),
    cod_fee_pct: await pct("cod_fee_pct", "Courier COD fee", 0),
    default_shipping_cost: await cost("default_shipping_cost", "Delivery cost per parcel"),
    reverse_shipping_cost: await cost("reverse_shipping_cost", "Return delivery cost"),
    return_handling_cost: await cost("return_handling_cost", "Handling per return"),
    writeoff_pct: await pct("writeoff_pct", "Damaged or defective stock written off", 100),
    updated_at: new Date().toISOString(),
  });
  if (error) return go("/app/costs", error.message, "error");
  refresh();
  return go("/app/costs", "Cost assumptions saved. Profit figures now use them.");
}

export async function addFixedCost(form: FormData) {
  const { supabase, profile } = await requireUser();
  const label = text(form, "label", 80);
  const month = text(form, "month", 7);
  if (!label || !/^\d{4}-\d{2}$/.test(month)) return go("/app/costs", "Enter a month, a label and an amount.", "error");
  const value = await checked(form, "amount", "Amount", "/app/costs", { max: 100_000_000 });
  const { error } = await supabase.from("fixed_costs").insert({ user_id: profile.id, label, amount: value, month: `${month}-01` });
  if (error) return go("/app/costs", error.message, "error");
  refresh();
  return go("/app/costs", `${label} added.`);
}

export async function deleteFixedCost(form: FormData) {
  const { supabase, profile } = await requireUser();
  await supabase.from("fixed_costs").delete().eq("user_id", profile.id).eq("id", text(form, "id", 40));
  refresh();
  return go("/app/costs", "Cost removed.", "notice", await lastChange(supabase, profile.id, "fixed_cost_removed"));
}

export async function loadDemoStore() {
  const { supabase, profile } = await requireUser();
  const { data, error } = await supabase.rpc("load_demo_store");
  if (error) return go("/app/profit", error.message, "error");
  await supabase.from("profiles").update({ onboarded_at: new Date().toISOString() }).eq("id", profile.id).is("onboarded_at", null);
  refresh();
  return go("/app/profit", `Demo store loaded: ${(data as { orders: number } | null)?.orders ?? 0} orders across 15 months. Remove it any time from Plan and settings, under Costs.`);
}

export async function clearDemoStore() {
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("clear_demo_store");
  if (error) return go("/app/costs", error.message, "error");
  refresh();
  return go("/app/costs", "Demo store removed. Your own data is untouched.");
}
