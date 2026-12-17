import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { courierOf } from "./catalogue";

// Shopify sign-in (OAuth authorization code grant) and order sync through the GraphQL Admin API.
// Needs SHOPIFY_API_KEY and SHOPIFY_API_SECRET from the app in the Shopify Partner / Dev Dashboard, whose allowed
// redirect URL must be <site>/api/connect/shopify/callback.

export const SHOPIFY_SCOPES = "read_orders,read_products,read_returns";
const API_VERSION = "2026-10";

export const shopifyConfigured = () => !!process.env.SHOPIFY_API_KEY && !!process.env.SHOPIFY_API_SECRET;

/** "my-shop", "my-shop.myshopify.com" or "https://my-shop.myshopify.com/admin" → "my-shop.myshopify.com", else null. */
export function normalizeShop(input: string): string | null {
  let s = input.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (/^[a-z0-9][a-z0-9-]{0,60}$/.test(s)) s = `${s}.myshopify.com`;
  return /^[a-z0-9][a-z0-9-]{0,60}\.myshopify\.com$/.test(s) ? s : null;
}

export function authorizeUrl(shop: string, state: string, redirectUri: string) {
  const q = new URLSearchParams({ client_id: process.env.SHOPIFY_API_KEY ?? "", scope: SHOPIFY_SCOPES, redirect_uri: redirectUri, state });
  return `https://${shop}/admin/oauth/authorize?${q}`;
}

/** Shopify signs the callback's query string with the app secret; anything else is refused. */
export function verifyCallback(params: URLSearchParams): boolean {
  const hmac = params.get("hmac") ?? "";
  const message = [...params.entries()].filter(([k]) => k !== "hmac" && k !== "signature")
    .sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("&");
  const digest = createHmac("sha256", process.env.SHOPIFY_API_SECRET ?? "").update(message).digest("hex");
  const a = Buffer.from(digest, "utf8"), b = Buffer.from(hmac, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function exchangeCode(shop: string, code: string): Promise<{ access_token: string; scope: string }> {
  const res = await fetch(`https://${shop}/admin/oauth/access_token`, {
    method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ client_id: process.env.SHOPIFY_API_KEY, client_secret: process.env.SHOPIFY_API_SECRET, code }),
    cache: "no-store", signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Shopify refused the sign-in (code ${res.status}).`);
  const body = await res.json();
  if (!body.access_token) throw new Error("Shopify did not return an access token.");
  return body;
}

async function gql<T>(shop: string, token: string, query: string, variables: Record<string, unknown>): Promise<T> {
  const res = await fetch(`https://${shop}/admin/api/${API_VERSION}/graphql.json`, {
    method: "POST", headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token },
    body: JSON.stringify({ query, variables }), cache: "no-store", signal: AbortSignal.timeout(25000),
  });
  if (res.status === 401 || res.status === 403) throw new Error("Shopify no longer accepts this connection. Connect the store again.");
  if (!res.ok) throw new Error(`Shopify did not respond (code ${res.status}). Try again in a minute.`);
  const body = await res.json();
  if (body.errors?.length) throw new Error(`Shopify: ${String(body.errors[0]?.message ?? "query failed").slice(0, 200)}`);
  return body.data as T;
}

/** Quick check used right after connecting. */
export async function shopName(shop: string, token: string) {
  const d = await gql<{ shop: { name: string } }>(shop, token, "{ shop { name } }", {});
  return d.shop.name;
}

type Money = { shopMoney: { amount: string } } | null;
type Order = {
  name: string; createdAt: string; paymentGatewayNames: string[];
  shippingAddress: { city: string | null } | null;
  lineItems: { nodes: { sku: string | null; name: string; quantity: number; originalUnitPriceSet: Money }[] };
  refunds: { createdAt: string; note: string | null; totalRefundedSet: Money;
    refundLineItems: { nodes: { quantity: number; subtotalSet: Money; lineItem: { sku: string | null; name: string } }[] } }[];
  fulfillments: { createdAt: string; trackingInfo: { company: string | null; number: string | null }[] }[];
};

const ORDERS = `query Orders($cursor: String, $q: String) {
  orders(first: 50, after: $cursor, query: $q, sortKey: UPDATED_AT) {
    pageInfo { hasNextPage endCursor }
    nodes {
      name createdAt paymentGatewayNames
      shippingAddress { city }
      lineItems(first: 50) { nodes { sku name quantity originalUnitPriceSet { shopMoney { amount } } } }
      refunds { createdAt note totalRefundedSet { shopMoney { amount } }
        refundLineItems(first: 50) { nodes { quantity subtotalSet { shopMoney { amount } } lineItem { sku name } } } }
      fulfillments(first: 10) { createdAt trackingInfo(first: 5) { company number } }
    }
  }
}`;

// Return reasons need the read_returns scope; if Shopify refuses this query the sync still works with refund notes.
const RETURNS = `query Returns($cursor: String, $q: String) {
  orders(first: 50, after: $cursor, query: $q, sortKey: UPDATED_AT) {
    pageInfo { hasNextPage endCursor }
    nodes { name returns(first: 10) { nodes { returnLineItems(first: 50) { nodes {
      ... on ReturnLineItem { returnReasonNote customerNote fulfillmentLineItem { lineItem { sku } } } } } } } }
  }
}`;

const amount = (m: Money) => (m?.shopMoney?.amount ? Number(m.shopMoney.amount) : null);
const day = (iso: string) => iso.slice(0, 10);

export const ORDER_HEADERS = ["Order", "SKU", "Product", "Price", "Quantity", "Payment method", "City", "Date", "Courier", "Tracking number"];
export const ORDER_MAPPING = { order_id: "Order", sku: "SKU", product: "Product", price: "Price", quantity: "Quantity", payment_method: "Payment method", city: "City", date: "Date", rider_ref: "Courier" };
export const RETURN_HEADERS = ["Order", "SKU", "Product", "Reason", "Customer note", "Refund", "Price", "Date", "Courier"];
export const RETURN_MAPPING = { order_id: "Order", sku: "SKU", product: "Product", reason: "Reason", notes: "Customer note", refund_amount: "Refund", price: "Price", date: "Date", rider_ref: "Courier" };

/** Orders updated since `since` (ISO), as rows ready to stage, plus tracking numbers for the couriers. */
export async function pullShopify(shop: string, token: string, since: string, maxOrders = 5000) {
  const q = `updated_at:>='${since}'`;
  const orders: Order[] = [];
  let cursor: string | null = null;
  do {
    const d: { orders: { pageInfo: { hasNextPage: boolean; endCursor: string }; nodes: Order[] } } = await gql(shop, token, ORDERS, { cursor, q });
    orders.push(...d.orders.nodes);
    cursor = d.orders.pageInfo.hasNextPage ? d.orders.pageInfo.endCursor : null;
  } while (cursor && orders.length < maxOrders);

  // Return reasons by order and SKU, when the store uses Shopify returns.
  const reasons = new Map<string, { reason: string; note: string }>();
  try {
    let c: string | null = null, pages = 0;
    do {
      const d: { orders: { pageInfo: { hasNextPage: boolean; endCursor: string }; nodes: { name: string; returns: { nodes: { returnLineItems: { nodes: { returnReasonNote?: string; customerNote?: string; fulfillmentLineItem?: { lineItem?: { sku?: string } } }[] } }[] } }[] } }
        = await gql(shop, token, RETURNS, { cursor: c, q });
      for (const o of d.orders.nodes) for (const r of o.returns.nodes) for (const li of r.returnLineItems.nodes) {
        const sku = li.fulfillmentLineItem?.lineItem?.sku ?? "";
        reasons.set(`${o.name}|${sku}`, { reason: li.returnReasonNote ?? "", note: li.customerNote ?? "" });
      }
      c = d.orders.pageInfo.hasNextPage ? d.orders.pageInfo.endCursor : null;
    } while (c && ++pages < 100);
  } catch { /* no read_returns scope or no returns: refund notes are used */ }

  const orderRows: Record<string, string>[] = [], returnRows: Record<string, string>[] = [];
  const shipments: { courier: string; order_id: string; tracking: string; booked_at: string }[] = [];
  for (const o of orders) {
    const track = o.fulfillments.flatMap((f) => f.trackingInfo.map((t) => ({ ...t, at: f.createdAt }))).find((t) => t.number);
    const courier = track?.company ?? "";
    if (track?.number) shipments.push({ courier: courierOf(track.company), order_id: o.name, tracking: track.number, booked_at: day(track.at) });
    const cod = o.paymentGatewayNames.some((g) => /cash on delivery|cod/i.test(g));
    for (const li of o.lineItems.nodes) orderRows.push({
      Order: o.name, SKU: li.sku ?? "", Product: li.name, Price: String(amount(li.originalUnitPriceSet) ?? ""), Quantity: String(li.quantity),
      "Payment method": cod ? "COD" : "Prepaid", City: o.shippingAddress?.city ?? "", Date: day(o.createdAt), Courier: courier, "Tracking number": track?.number ?? "",
    });
    for (const r of o.refunds) {
      const lines = r.refundLineItems.nodes;
      if (!lines.length) {
        returnRows.push({ Order: o.name, SKU: "", Product: "", Reason: r.note ?? "", "Customer note": "", Refund: String(amount(r.totalRefundedSet) ?? ""), Price: "", Date: day(r.createdAt), Courier: courier });
        continue;
      }
      for (const l of lines) {
        const why = reasons.get(`${o.name}|${l.lineItem.sku ?? ""}`);
        const unit = o.lineItems.nodes.find((x) => x.sku === l.lineItem.sku);
        returnRows.push({
          Order: o.name, SKU: l.lineItem.sku ?? "", Product: l.lineItem.name, Reason: why?.reason || r.note || "", "Customer note": why?.note ?? "",
          Refund: String(amount(l.subtotalSet) ?? ""), Price: String(amount(unit?.originalUnitPriceSet ?? null) ?? ""), Date: day(r.createdAt), Courier: courier,
        });
      }
    }
  }
  return { orders: orders.length, orderRows, returnRows, shipments };
}
