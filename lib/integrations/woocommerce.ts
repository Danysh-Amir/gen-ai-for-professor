import "server-only";
import { courierOf } from "./catalogue";

// WooCommerce sign-in uses its built-in authorisation screen (/wc-auth/v1/authorize): the store owner approves
// read-only access in their own WordPress admin and WooCommerce sends the keys to our callback, server to server.

/** "shop.example.pk" or "https://shop.example.pk/" → "https://shop.example.pk"; only https stores. */
export function normalizeStore(input: string): string | null {
  let s = input.trim();
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" || !u.hostname.includes(".") || /^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(u.hostname)) return null;
    return `https://${u.hostname}${u.pathname.replace(/\/+$/, "")}`;
  } catch { return null; }
}

export function authorizeUrl(store: string, state: string, origin: string) {
  const q = new URLSearchParams({
    app_name: "ReturnSignal", scope: "read", user_id: state,
    return_url: `${origin}/app/connections?connected=woocommerce`,
    callback_url: `${origin}/api/connect/woocommerce/callback`,
  });
  return `${store}/wc-auth/v1/authorize?${q}`;
}

type Creds = { consumer_key: string; consumer_secret: string };

async function get<T>(store: string, creds: Creds, path: string, params: Record<string, string>): Promise<{ data: T; pages: number }> {
  const q = new URLSearchParams(params);
  const auth = Buffer.from(`${creds.consumer_key}:${creds.consumer_secret}`).toString("base64");
  const res = await fetch(`${store}/wp-json/wc/v3/${path}?${q}`, {
    headers: { Authorization: `Basic ${auth}`, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(25000),
  });
  if (res.status === 401 || res.status === 403) throw new Error("WooCommerce no longer accepts this connection. Connect the store again.");
  if (!res.ok) throw new Error(`WooCommerce did not respond (code ${res.status}). Try again in a minute.`);
  return { data: (await res.json()) as T, pages: Number(res.headers.get("x-wp-totalpages") ?? "1") };
}

export async function storeCheck(store: string, creds: Creds) {
  await get<unknown[]>(store, creds, "orders", { per_page: "1" });
}

type Line = { sku: string; name: string; quantity: number; price: number | string; total?: string };
type WooOrder = {
  id: number; number: string; date_created: string; payment_method: string; payment_method_title: string;
  shipping: { city: string }; billing: { city: string }; line_items: Line[]; refunds: { id: number }[];
  meta_data: { key: string; value: unknown }[];
};
type WooRefund = { date_created: string; reason: string; amount: string; line_items: Line[] };

export async function pullWoo(store: string, creds: Creds, since: string, maxPages = 50) {
  const orders: WooOrder[] = [];
  let page = 1, pages = 1;
  do {
    const r = await get<WooOrder[]>(store, creds, "orders", { per_page: "100", page: String(page), modified_after: since, orderby: "modified", order: "asc" });
    orders.push(...r.data); pages = r.pages; page++;
  } while (page <= pages && page <= maxPages);

  const orderRows: Record<string, string>[] = [], returnRows: Record<string, string>[] = [];
  const shipments: { courier: string; order_id: string; tracking: string; booked_at: string }[] = [];
  for (const o of orders) {
    const name = `#${o.number}`;
    // The common "Shipment Tracking" plugin stores tracking under this key.
    const items = (o.meta_data.find((m) => m.key === "_wc_shipment_tracking_items")?.value ?? []) as { tracking_provider?: string; custom_tracking_provider?: string; tracking_number?: string; date_shipped?: string }[];
    const t = Array.isArray(items) ? items.find((i) => i.tracking_number) : undefined;
    const courier = t?.tracking_provider || t?.custom_tracking_provider || "";
    if (t?.tracking_number) shipments.push({ courier: courierOf(courier), order_id: name, tracking: t.tracking_number, booked_at: o.date_created.slice(0, 10) });
    const cod = o.payment_method === "cod" || /cash on delivery/i.test(o.payment_method_title);
    for (const li of o.line_items) orderRows.push({
      Order: name, SKU: li.sku ?? "", Product: li.name, Price: String(li.price ?? ""), Quantity: String(li.quantity),
      "Payment method": cod ? "COD" : "Prepaid", City: o.shipping?.city || o.billing?.city || "", Date: o.date_created.slice(0, 10), Courier: courier, "Tracking number": t?.tracking_number ?? "",
    });
    if (!o.refunds?.length) continue;
    const { data: refunds } = await get<WooRefund[]>(store, creds, `orders/${o.id}/refunds`, { per_page: "100" });
    for (const r of refunds) {
      if (!r.line_items?.length) {
        returnRows.push({ Order: name, SKU: "", Product: "", Reason: r.reason ?? "", "Customer note": "", Refund: r.amount, Price: "", Date: r.date_created.slice(0, 10), Courier: courier });
        continue;
      }
      for (const l of r.line_items) {
        const unit = o.line_items.find((x) => x.sku === l.sku);
        returnRows.push({
          Order: name, SKU: l.sku ?? "", Product: l.name, Reason: r.reason ?? "", "Customer note": "",
          Refund: String(Math.abs(Number(l.total ?? 0))), Price: String(unit?.price ?? ""), Date: r.date_created.slice(0, 10), Courier: courier,
        });
      }
    }
  }
  return { orders: orders.length, orderRows, returnRows, shipments };
}
