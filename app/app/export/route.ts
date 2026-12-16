import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/supabase";

// CSV export of the Sales and Returns tables, with the same filters as the page.
// Runs as the signed-in user, so row level security keeps each shop to its own data.

const LIMIT = 20000;
const isDate = (v: string | null) => Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v);
const clean = (v: string | null) => (v ?? "").replace(/[%,()*\\]/g, " ").trim().slice(0, 60);

function csv(rows: Record<string, unknown>[], columns: [string, string][]) {
  const cell = (v: unknown) => {
    let s = v == null ? "" : String(v);
    // A cell starting with = + - @ (or a tab or carriage return) could run as a formula in a spreadsheet; prefix it so it stays text.
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = columns.map(([, label]) => cell(label)).join(",");
  const body = rows.map((r) => columns.map(([key]) => cell(r[key])).join(","));
  return "﻿" + [head, ...body].join("\r\n") + "\r\n";
}

export async function GET(request: NextRequest) {
  const supabase = await db();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const p = request.nextUrl.searchParams;
  const kind = p.get("kind") === "sales" ? "sales" : "returns";
  const today = new Date().toISOString().slice(0, 10);

  if (kind === "sales") {
    let query = supabase.from("orders")
      .select("order_id, order_date, sku, quantity, price, discount, delivery_charge, shipping_cost, payment_method, city, rider_ref, customer_ref, outcome, remitted_at, source")
      .eq("user_id", auth.user.id).order("order_date", { ascending: false, nullsFirst: false }).limit(LIMIT);
    const status = p.get("status");
    if (status && ["pending", "delivered", "refused", "returned"].includes(status)) query = query.eq("outcome", status);
    const q = clean(p.get("q"));
    if (q) query = query.or(`order_id.ilike.%${q}%,sku.ilike.%${q}%,city.ilike.%${q}%,customer_ref.ilike.%${q}%,rider_ref.ilike.%${q}%`);
    if (isDate(p.get("from"))) query = query.gte("order_date", p.get("from")!);
    if (isDate(p.get("to"))) query = query.lte("order_date", p.get("to")!);
    const { data, error } = await query;
    if (error) return NextResponse.json({ error: "Export failed" }, { status: 500 });
    const body = csv(data ?? [], [
      ["order_id", "Order"], ["order_date", "Date"], ["sku", "Product code"], ["quantity", "Quantity"], ["price", "Price"],
      ["discount", "Discount"], ["delivery_charge", "Delivery charged"], ["shipping_cost", "Courier charge"], ["payment_method", "Payment"],
      ["city", "City"], ["rider_ref", "Courier"], ["customer_ref", "Customer"], ["outcome", "Status"], ["remitted_at", "Courier paid on"], ["source", "Source"],
    ]);
    return new NextResponse(body, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="sales-${today}.csv"`, "cache-control": "no-store" } });
  }

  let query = supabase.from("incidents")
    .select("order_id, incident_date, sku, product, vendor_ref, rider_ref, customer_ref, refund_amount, reason_raw, notes_raw, category, confidence, review_status, review_note")
    .eq("user_id", auth.user.id).order("incident_date", { ascending: false, nullsFirst: false }).limit(LIMIT);
  const category = p.get("category");
  if (category) query = query.eq("category", category);
  if (p.get("sku")) query = query.eq("sku", p.get("sku")!.slice(0, 80));
  const q = clean(p.get("q"));
  if (q) query = query.or(`order_id.ilike.%${q}%,customer_ref.ilike.%${q}%,sku.ilike.%${q}%,reason_raw.ilike.%${q}%`);
  if (isDate(p.get("from"))) query = query.gte("incident_date", p.get("from")!);
  if (isDate(p.get("to"))) query = query.lte("incident_date", p.get("to")!);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: "Export failed" }, { status: 500 });
  const body = csv(data ?? [], [
    ["order_id", "Order"], ["incident_date", "Date"], ["sku", "Product code"], ["product", "Product"], ["vendor_ref", "Vendor"],
    ["rider_ref", "Courier"], ["customer_ref", "Customer"], ["refund_amount", "Refund"], ["reason_raw", "Reason"], ["notes_raw", "Notes"],
    ["category", "Cause"], ["confidence", "AI confidence"], ["review_status", "Review"], ["review_note", "Review note"],
  ]);
  return new NextResponse(body, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="returns-${today}.csv"`, "cache-control": "no-store" } });
}
